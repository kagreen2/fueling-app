import type { SupabaseClient } from '@supabase/supabase-js'

export interface ChatMessage {
  id: string
  sender_id: string
  receiver_id: string
  athlete_id: string
  message: string
  read: boolean
  created_at: string
}

export type ChatCursor = Pick<ChatMessage, 'id' | 'created_at'>
export const CHAT_PAGE_SIZE = 50
export const CHAT_MESSAGE_COLUMNS = 'id,sender_id,receiver_id,athlete_id,message,read,created_at'

/** Instance-local only: never share private conversation data between viewers. */
export function singleFlight<T>(request: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null
  return () => {
    if (!pending) pending = Promise.resolve().then(request).finally(() => { pending = null })
    return pending
  }
}

/** Stable tie-breaking prevents lost messages when several rows share a timestamp. */
export function chatCursorFilter(cursor: ChatCursor, direction: 'older' | 'newer' | 'through'): string {
  const comparison = direction === 'newer' ? 'gt' : 'lt'
  const tieComparison = direction === 'through' ? 'lte' : comparison
  return `created_at.${comparison}.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.${tieComparison}.${cursor.id})`
}

export async function fetchChatMessagePage(
  client: SupabaseClient,
  athleteId: string,
  direction: 'recent' | 'older' | 'newer' = 'recent',
  cursor?: ChatCursor,
) {
  if (direction !== 'recent' && !cursor) throw new Error('A history cursor is required')
  const ascending = direction === 'newer'
  let query = client.from('chat_messages').select(CHAT_MESSAGE_COLUMNS)
    .eq('athlete_id', athleteId)
    .order('created_at', { ascending }).order('id', { ascending })
    .limit(CHAT_PAGE_SIZE + 1)
  if (cursor) query = query.or(chatCursorFilter(cursor, direction === 'newer' ? 'newer' : 'older'))
  const { data, error } = await query
  if (error) throw error
  const rows = (data || []) as ChatMessage[]
  const page = rows.slice(0, CHAT_PAGE_SIZE)
  const messages = ascending ? page : page.reverse()
  return {
    messages,
    hasMore: rows.length > CHAT_PAGE_SIZE,
    cursor: (ascending ? messages.at(-1) : messages[0]) as ChatCursor | undefined,
  }
}

/** Counts cover the entire thread, not just its currently loaded history window. */
export async function fetchChatUnreadCount(client: SupabaseClient, athleteId: string, viewerId: string) {
  const { count, error } = await client.from('chat_messages')
    .select('id', { count: 'exact', head: true })
    .eq('athlete_id', athleteId).eq('receiver_id', viewerId).eq('read', false)
  if (error) throw error
  return count ?? 0
}

export async function markChatThreadRead(
  client: SupabaseClient, athleteId: string, viewerId: string, through: ChatCursor,
) {
  // Opening a thread reads its older messages too, without downloading their bodies.
  // A watermark leaves concurrently arriving messages unread until they are displayed.
  const { error } = await client.from('chat_messages').update({ read: true })
    .eq('athlete_id', athleteId).eq('receiver_id', viewerId).eq('read', false)
    .or(chatCursorFilter(through, 'through'))
  if (error) throw error
}

export function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return ['id', 'sender_id', 'receiver_id', 'athlete_id', 'message', 'created_at']
    .every(key => typeof row[key] === 'string') && typeof row.read === 'boolean'
}

/** Preserve concurrent inserts and never regress a confirmed read receipt. */
export function mergeChatMessages(previous: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(previous.map(message => [message.id, message]))
  for (const message of incoming) {
    const existing = byId.get(message.id)
    byId.set(message.id, { ...message, read: Boolean(message.read || existing?.read) })
  }
  const next = Array.from(byId.values()).sort((a, b) =>
    a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
  )
  const unchanged = previous.length === next.length && previous.every((message, index) => {
    const candidate = next[index]
    return message.id === candidate.id && message.message === candidate.message &&
      message.read === candidate.read && message.created_at === candidate.created_at &&
      message.sender_id === candidate.sender_id && message.receiver_id === candidate.receiver_id &&
      message.athlete_id === candidate.athlete_id
  })
  return unchanged ? previous : next
}

/** Both server routes validate saved-message roles/recipients; neither blocks the composer. */
export function requestChatNotifications(messageId: string, request: typeof fetch = fetch): void {
  for (const endpoint of ['/api/chat/notify', '/api/chat/notify-athlete']) {
    void Promise.resolve().then(() => request(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId }),
      keepalive: true,
    })).then(response => {
      if (!response.ok) console.warn('Chat notification request failed:', endpoint, response.status)
    }).catch(error => {
      console.warn('Unable to request chat notification:', endpoint, error)
    })
  }
}
