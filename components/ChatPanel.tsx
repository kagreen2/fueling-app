'use client'

import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  CHAT_MESSAGE_COLUMNS,
  CHAT_PAGE_SIZE,
  fetchChatMessagePage,
  fetchChatUnreadCount,
  isChatMessage,
  markChatThreadRead,
  mergeChatMessages,
  requestChatNotifications,
  singleFlight,
  type ChatCursor,
  type ChatMessage,
} from '@/lib/performance/chat-panel-performance'

interface ChatPanelProps {
  /** The athlete record ID (used to scope the conversation) */
  athleteId: string
  /** Current user's profile ID */
  currentUserId: string
  /** The other participant's profile ID */
  otherUserId: string
  otherUserName: string
  otherUserRole?: string
  compact?: boolean
  /** Retained for older callers; notification recipients are verified server-side. */
  senderName?: string
  senderRole?: string
  otherUserEmail?: string
  /** Preserve the coach detail page's intentional read policy. */
  skipMarkRead?: boolean
  /** Called once the viewer's whole thread has no unread messages after a successful read. */
  onMessagesRead?: () => void
  /** Athlete-only visual variant; existing coach/admin callers retain the dark default. */
  appearance?: 'dark' | 'light'
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr)
  const diffDays = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24))
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  if (diffDays === 0) return time
  if (diffDays === 1) return 'Yesterday ' + time
  if (diffDays < 7) return d.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + time
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + time
}

// Reset every local buffer and pending action on account/conversation changes. No global chat cache.
export default function ChatPanel(props: ChatPanelProps) {
  return <ChatConversation key={`${props.currentUserId}:${props.athleteId}:${props.otherUserId}`} {...props} />
}

function ChatConversation({
  athleteId, currentUserId, otherUserId, otherUserName, otherUserRole = 'Coach',
  compact = false, skipMarkRead = false, onMessagesRead, appearance = 'dark',
}: ChatPanelProps) {
  const light = appearance === 'light'
  const textColor = light ? '#0f172a' : '#f1f5f9'
  const mutedColor = light ? '#475569' : '#6b7280'
  const borderColor = light ? '#cbd5e1' : 'rgba(255,255,255,0.08)'
  const surfaceColor = light ? '#ffffff' : 'rgba(255,255,255,0.03)'
  const accentColor = light ? 'rgb(var(--org-primary-rgb,147 51 234))' : '#7c3aed'
  const focusClass = light ? 'focus-visible:!outline-2 focus-visible:!outline-offset-2 focus-visible:!outline-purple-600' : undefined
  const supabase = useMemo(() => createClient(), [])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [hasOlder, setHasOlder] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [isOpen, setIsOpen] = useState(!compact)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const followLatestRef = useRef(true)
  const historyScrollRef = useRef<{ height: number; top: number } | null>(null)
  const policyRef = useRef({ isOpen, skipMarkRead, onMessagesRead })
  const lifetimeRef = useRef({ active: false })
  const sendLockRef = useRef(false)
  const actionsRef = useRef<{
    open: () => void
    retry: () => void
    older: () => void
    accept: (message: ChatMessage) => void
  }>({
    open: () => {},
    retry: () => {},
    older: () => {},
    accept: () => {},
  })

  useLayoutEffect(() => {
    policyRef.current = { isOpen, skipMarkRead, onMessagesRead }
  }, [isOpen, skipMarkRead, onMessagesRead])

  useEffect(() => {
    if (isOpen) actionsRef.current.open()
  }, [isOpen, skipMarkRead])

  useEffect(() => {
    let disposed = false
    const lifetime = { active: true }
    lifetimeRef.current = lifetime
    let rows: ChatMessage[] = []
    let initialized = false
    let oldestCursor: ChatCursor | undefined
    // Only advance this from fetched pages, never from a realtime insert. That
    // avoids skipping a missed earlier event when the connection is interrupted.
    let syncedCursor: ChatCursor | undefined
    let olderAvailable = false
    let countKnown = false
    let countValue = 0
    let countDirty = false
    let notifyRead = false
    let readAgain = false
    let readPending = false
    let readBoundary: string | undefined
    let receiptOffset = 0
    let unreadTimer: ReturnType<typeof setTimeout> | undefined
    let catchUpTimer: ReturnType<typeof setTimeout> | undefined

    function publish(incoming: ChatMessage[]) {
      if (disposed) return
      const merged = mergeChatMessages(rows, incoming)
      if (merged !== rows) {
        rows = merged
        setMessages(rows)
      }
    }

    const refreshUnread = singleFlight(async () => {
      do {
        countDirty = false
        const count = await fetchChatUnreadCount(supabase, athleteId, currentUserId)
        if (disposed) return
        countKnown = true
        countValue = count
        setUnreadCount(count)
        if (!countDirty && count === 0 && notifyRead) {
          notifyRead = false
          policyRef.current.onMessagesRead?.()
        }
      } while (countDirty && !disposed)
    })

    function queueUnreadRefresh() {
      countDirty = true
      if (unreadTimer || disposed) return
      unreadTimer = setTimeout(() => {
        unreadTimer = undefined
        void refreshUnread().then(() => markRead()).catch(() => {
          // Keep the last confirmed count on a network error, not a false zero.
        })
      }, 150)
    }

    async function markRead() {
      if (disposed || !initialized || !policyRef.current.isOpen || policyRef.current.skipMarkRead) return
      if (document.visibilityState === 'hidden') return
      if (readPending) { readAgain = true; return }
      const through = rows.at(-1)
      if (!through) return
      const boundary = `${through.created_at}:${through.id}`
      const loadedUnread = rows.some(message => message.receiver_id === currentUserId && !message.read)
      if (!loadedUnread && countKnown && countValue === 0) return
      if (!loadedUnread && readBoundary === boundary && !countValue) return
      readPending = true
      try {
        await markChatThreadRead(supabase, athleteId, currentUserId, through)
        if (disposed) return
        readBoundary = boundary
        publish(rows.filter(message => message.receiver_id === currentUserId && !message.read &&
          (message.created_at < through.created_at ||
            (message.created_at === through.created_at && message.id <= through.id)))
          .map(message => ({ ...message, read: true })))
        notifyRead = true
        countDirty = true
        await refreshUnread()
      } catch {
        if (!disposed) setError('Unable to mark messages as read. Please retry.')
      } finally {
        readPending = false
        if (readAgain && !disposed) {
          readAgain = false
          void markRead()
        }
      }
    }

    const loadRecent = singleFlight(async () => {
      if (initialized || disposed) return
      setLoading(true)
      try {
        const page = await fetchChatMessagePage(supabase, athleteId)
        if (disposed) return
        publish(page.messages)
        oldestCursor = page.cursor
        syncedCursor = page.messages.at(-1)
        olderAvailable = page.hasMore
        setHasOlder(olderAvailable)
        initialized = true
        setError(null)
        void markRead()
      } finally {
        if (!disposed) setLoading(false)
      }
    })

    const catchUp = singleFlight(async () => {
      if (!policyRef.current.isOpen || disposed) return
      if (!initialized) { await loadRecent(); return }
      // Bound work in each pass; continue large reconnect gaps in the background.
      for (let pageNumber = 0; pageNumber < 4 && !disposed; pageNumber++) {
        const page = await fetchChatMessagePage(supabase, athleteId,
          syncedCursor ? 'newer' : 'recent', syncedCursor)
        if (disposed) return
        publish(page.messages)
        if (!syncedCursor) {
          oldestCursor = page.cursor
          olderAvailable = page.hasMore
          setHasOlder(olderAvailable)
          syncedCursor = page.messages.at(-1)
          break
        }
        if (page.cursor) syncedCursor = page.cursor
        if (!page.hasMore) break
        if (pageNumber === 3) {
          catchUpTimer = setTimeout(() => {
            catchUpTimer = undefined
            if (!disposed && document.visibilityState !== 'hidden') {
              void catchUp().catch(reportLoadFailure)
            }
          }, 50)
        }
      }
      void markRead()
    })

    const loadOlder = singleFlight(async () => {
      if (disposed || !olderAvailable || !oldestCursor) return
      setLoadingOlder(true)
      try {
        const page = await fetchChatMessagePage(supabase, athleteId, 'older', oldestCursor)
        if (disposed) return
        const container = messagesContainerRef.current
        if (container && page.messages.length) {
          historyScrollRef.current = { height: container.scrollHeight, top: container.scrollTop }
        }
        publish(page.messages)
        if (page.cursor) oldestCursor = page.cursor
        olderAvailable = page.hasMore
        setHasOlder(olderAvailable)
        setError(null)
      } catch {
        if (!disposed) setError('Unable to load older messages. Please retry; history is still available.')
      } finally {
        if (!disposed) setLoadingOlder(false)
      }
    })

    function accept(message: ChatMessage) {
      if (disposed || message.athlete_id !== athleteId) return
      if (initialized || policyRef.current.isOpen) publish([message])
      if (message.receiver_id === currentUserId) {
        queueUnreadRefresh()
        if (!message.read) void markRead()
      }
    }

    // Reconcile sent-message receipts if realtime is unavailable, with small,
    // ID-scoped requests rather than downloading message bodies again.
    async function refreshReceipts() {
      const pending = rows.filter(message => message.sender_id === currentUserId && !message.read)
      if (!pending.length) { receiptOffset = 0; return }
      receiptOffset %= pending.length
      // Even after the user explicitly loads years of history, do at most four
      // small receipt checks per tick and rotate through the remaining IDs.
      const checked = Math.min(pending.length, CHAT_PAGE_SIZE * 4)
      const candidates = [...pending.slice(receiptOffset), ...pending.slice(0, receiptOffset)].slice(0, checked)
      receiptOffset = (receiptOffset + checked) % pending.length
      for (let offset = 0; offset < candidates.length && !disposed; offset += CHAT_PAGE_SIZE) {
        const ids = candidates.slice(offset, offset + CHAT_PAGE_SIZE).map(message => message.id)
        const { data, error: receiptError } = await supabase.from('chat_messages')
          .select('id,read').eq('athlete_id', athleteId).eq('sender_id', currentUserId)
          .in('id', ids).eq('read', true).limit(CHAT_PAGE_SIZE)
        if (disposed || receiptError) return
        const confirmed = new Set((data || []).map(message => message.id))
        publish(rows.filter(message => confirmed.has(message.id)).map(message => ({ ...message, read: true })))
      }
    }

    const refresh = singleFlight(async () => {
      if (disposed || document.visibilityState === 'hidden') return
      await Promise.all([
        refreshUnread(),
        policyRef.current.isOpen ? catchUp() : Promise.resolve(),
        policyRef.current.isOpen ? refreshReceipts() : Promise.resolve(),
      ])
      void markRead()
    })

    function reportLoadFailure() {
      if (!disposed) setError('Unable to refresh messages. Please retry.')
    }
    actionsRef.current = {
      open: () => { void refresh().catch(reportLoadFailure) },
      retry: () => { setError(null); void refresh().catch(reportLoadFailure) },
      older: () => { void loadOlder() },
      accept,
    }
    void refresh().catch(reportLoadFailure)

    const subscription = supabase.channel(`chat-messages-${athleteId}-${currentUserId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'chat_messages', filter: `athlete_id=eq.${athleteId}`,
      }, payload => {
        if (disposed) return
        if (isChatMessage(payload.new)) {
          if (payload.eventType === 'UPDATE' && !rows.some(message => message.id === payload.new.id)) {
            // Reading the entire thread can update thousands of older rows.
            // Do not hydrate their bodies into the bounded recent window.
            if (payload.new.receiver_id === currentUserId) queueUnreadRefresh()
          } else {
            accept(payload.new)
          }
        } else if (payload.eventType === 'DELETE' && typeof payload.old.id === 'string' &&
          rows.some(message => message.id === payload.old.id)) {
          rows = rows.filter(message => message.id !== payload.old.id)
          setMessages(rows)
          queueUnreadRefresh()
        }
      })
      .subscribe(status => {
        // Query only new rows/counts after (re)joining, not the full conversation.
        if (!disposed && status === 'SUBSCRIBED') void refresh().catch(reportLoadFailure)
      })
    const fallbackInterval = window.setInterval(() => { void refresh().catch(reportLoadFailure) }, 30000)
    const handleResume = () => { void refresh().catch(reportLoadFailure) }
    document.addEventListener('visibilitychange', handleResume)
    window.addEventListener('online', handleResume)
    return () => {
      disposed = true
      lifetime.active = false
      window.clearInterval(fallbackInterval)
      clearTimeout(unreadTimer)
      clearTimeout(catchUpTimer)
      document.removeEventListener('visibilitychange', handleResume)
      window.removeEventListener('online', handleResume)
      void supabase.removeChannel(subscription)
    }
  }, [athleteId, currentUserId, supabase])

  // Prepending history must not pull the reader to the newest message.
  useLayoutEffect(() => {
    const anchor = historyScrollRef.current
    const container = messagesContainerRef.current
    if (anchor && container) {
      container.scrollTop = anchor.top + container.scrollHeight - anchor.height
      historyScrollRef.current = null
    }
  }, [messages])
  const lastMessageId = messages.at(-1)?.id
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [])
  useEffect(() => {
    if (!isOpen || !followLatestRef.current) return
    const timeout = setTimeout(scrollToBottom, 50)
    return () => clearTimeout(timeout)
  }, [lastMessageId, isOpen, scrollToBottom])

  async function handleSend() {
    const text = newMessage.trim()
    if (!text || sendLockRef.current) return
    const lifetime = lifetimeRef.current
    sendLockRef.current = true
    setSending(true)
    setError(null)
    try {
      const { data: insertedMessage, error: sendError } = await supabase.from('chat_messages')
        .insert({ sender_id: currentUserId, receiver_id: otherUserId, athlete_id: athleteId, message: text, read: false })
        .select(CHAT_MESSAGE_COLUMNS).single()
      if (sendError || !insertedMessage) throw sendError || new Error('Message was not saved')
      // Dispatch both existing, server-validated notification paths exactly once
      // per successful save, even if the viewer navigates away before it returns.
      requestChatNotifications(insertedMessage.id)
      if (!lifetime.active) return
      setNewMessage(current => current.trim() === text ? '' : current)
      followLatestRef.current = true
      actionsRef.current.accept(insertedMessage as ChatMessage)
      inputRef.current?.focus()
    } catch {
      if (lifetime.active) setError('Message could not be sent. Your draft is still here; please retry.')
    } finally {
      sendLockRef.current = false
      if (lifetime.active) setSending(false)
    }
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void handleSend()
    }
  }

  if (compact && !isOpen) {
    return (
      <button className={focusClass} onClick={() => { followLatestRef.current = true; setIsOpen(true) }} style={{
        width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: surfaceColor, border: `1px solid ${borderColor}`,
        borderRadius: '12px', padding: '14px 18px', cursor: 'pointer', color: textColor, textAlign: 'left',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '18px' }}>💬</span>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 600 }}>Messages</div>
            <div style={{ fontSize: light ? '13px' : '11px', color: mutedColor }}>Open conversation with {otherUserName}</div>
          </div>
        </div>
        {unreadCount > 0 && <span style={{
          background: accentColor, color: 'white', fontSize: '11px', fontWeight: 700,
          padding: '2px 8px', borderRadius: '20px', minWidth: '22px', textAlign: 'center',
        }}>{unreadCount}</span>}
      </button>
    )
  }

  return (
    <div style={{
      background: surfaceColor, border: `1px solid ${borderColor}`, color: light ? textColor : undefined,
      borderRadius: '12px', overflow: 'hidden', display: 'flex', flexDirection: 'column',
      maxHeight: compact ? '400px' : '500px',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px',
        borderBottom: light ? `1px solid ${borderColor}` : '1px solid rgba(255,255,255,0.06)', background: light ? '#f8fafc' : 'rgba(255,255,255,0.02)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '16px' }}>💬</span>
          <div>
            <div style={{ fontSize: light ? '16px' : '14px', fontWeight: light ? 800 : 600, color: textColor }}>{otherUserName}</div>
            <div style={{ fontSize: light ? '13px' : '11px', color: mutedColor }}>{otherUserRole}</div>
          </div>
        </div>
        {compact && <button className={focusClass} onClick={() => setIsOpen(false)} aria-label="Close messages" style={{
          background: 'none', border: 'none', color: mutedColor, cursor: 'pointer', fontSize: '18px', padding: '4px', minWidth: light ? '44px' : undefined, minHeight: light ? '44px' : undefined,
        }}>✕</button>}
      </div>
      {error && <div role="alert" style={{ padding: '8px 16px', color: light ? '#991b1b' : '#fca5a5', fontSize: light ? '14px' : '12px' }}>
        {error} <button className={focusClass} onClick={() => actionsRef.current.retry()} style={{ color: light ? accentColor : '#c4b5fd', textDecoration: 'underline', minHeight: light ? '44px' : undefined }}>Retry refresh</button>
      </div>}
      <div ref={messagesContainerRef} onScroll={() => {
        const container = messagesContainerRef.current
        if (container) followLatestRef.current = container.scrollHeight - container.scrollTop - container.clientHeight < 80
      }} style={{ flex: 1, overflowY: 'auto', padding: '12px 16px', minHeight: '120px', maxHeight: compact ? '260px' : '340px' }}>
        {hasOlder && <button className={focusClass} disabled={loadingOlder} onClick={() => actionsRef.current.older()} style={{
          width: '100%', padding: '8px', marginBottom: '10px', color: light ? accentColor : '#c4b5fd', fontSize: light ? '14px' : '12px', minHeight: light ? '44px' : undefined,
          background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.2)', borderRadius: '8px', cursor: 'pointer',
        }}>{loadingOlder ? 'Loading older messages...' : 'Load older messages'}</button>}
        {loading ? (
          <div role={light ? 'status' : undefined} style={{ textAlign: 'center', padding: '20px', color: mutedColor, fontSize: light ? '14px' : '13px' }}>Loading messages...</div>
        ) : messages.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '30px 10px', color: light ? mutedColor : '#4b5563' }}>
            <div style={{ fontSize: '28px', marginBottom: '8px' }}>💬</div>
            <p style={{ fontSize: light ? '15px' : '13px' }}>{error ? 'Messages unavailable' : 'No messages yet'}</p>
            <p style={{ fontSize: light ? '13px' : '11px', marginTop: '4px' }}>{error ? 'Retry to load your conversation.' : 'Send a message to start the conversation'}</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {messages.map(msg => {
              const isMine = msg.sender_id === currentUserId
              return <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', alignItems: isMine ? 'flex-end' : 'flex-start' }}>
                <div style={{
                  maxWidth: '80%', padding: '10px 14px', borderRadius: isMine ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                  background: isMine ? accentColor : light ? '#f1f5f9' : 'rgba(255,255,255,0.08)', color: isMine ? '#ffffff' : light ? textColor : '#e2e8f0',
                  fontSize: light ? '15px' : '13px', lineHeight: '1.5', wordBreak: 'break-word', whiteSpace: 'pre-wrap',
                }}>{msg.message}</div>
                <div style={{ fontSize: light ? '12px' : '10px', color: light ? mutedColor : '#4b5563', marginTop: '3px', paddingLeft: isMine ? '0' : '4px', paddingRight: isMine ? '4px' : '0' }}>
                  {formatTime(msg.created_at)}{isMine && msg.read && <span style={{ marginLeft: '4px', color: accentColor }}>✓</span>}
                </div>
              </div>
            })}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>
      <div style={{ borderTop: light ? `1px solid ${borderColor}` : '1px solid rgba(255,255,255,0.06)', padding: '10px 12px', display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
        <textarea className={focusClass} ref={inputRef} value={newMessage} onChange={event => setNewMessage(event.target.value)}
          onKeyDown={handleKeyDown} placeholder="Type a message..." rows={1} aria-label="Message" style={{
            flex: 1, minWidth: light ? 0 : undefined, minHeight: light ? '44px' : undefined, background: light ? '#ffffff' : 'rgba(255,255,255,0.06)', border: light ? `1px solid ${borderColor}` : '1px solid rgba(255,255,255,0.1)',
            borderRadius: '10px', padding: '10px 14px', color: textColor, fontSize: light ? '16px' : '13px', resize: 'none',
            outline: 'none', fontFamily: 'inherit', maxHeight: '80px', overflowY: 'auto',
          }} />
        <button className={focusClass} onClick={() => void handleSend()} disabled={!newMessage.trim() || sending} style={{
          background: light ? (newMessage.trim() ? '#AAFF00' : '#e2e8f0') : newMessage.trim() ? '#7c3aed' : 'rgba(255,255,255,0.06)', border: 'none', borderRadius: '10px', minHeight: light ? '44px' : undefined,
          padding: '10px 16px', color: light ? (newMessage.trim() ? '#0f172a' : '#475569') : newMessage.trim() ? '#ffffff' : '#4b5563', fontSize: light ? '15px' : '13px', fontWeight: light ? 800 : 600,
          cursor: newMessage.trim() ? 'pointer' : 'default', transition: 'all 0.15s', whiteSpace: 'nowrap',
        }}>{sending ? '...' : 'Send'}</button>
      </div>
    </div>
  )
}
