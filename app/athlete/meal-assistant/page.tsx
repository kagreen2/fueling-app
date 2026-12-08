'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'

type Mode = 'fix_macros' | 'grocery_list' | 'question'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  mode?: Mode
  timestamp: Date
  saved?: boolean
}

interface SavedItem {
  id: string
  content: string
  mode: Mode
  savedAt: Date
}

interface MacroContext {
  remaining: { calories: number; protein: number; carbs: number; fat: number }
  consumed: { calories: number; protein: number; carbs: number; fat: number }
  targets: { calories: number; protein: number; carbs: number; fat: number }
  mealsLoggedCount: number
  date: string
  hasRecommendation: boolean
}

function getLocalDateString() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const MODE_CONFIG = {
  fix_macros: {
    icon: '🎯',
    label: 'Fix My Macros',
    description: 'Get meal suggestions to hit your remaining targets',
    placeholder: 'e.g. "I\'m high on fat, what should I eat?" or "I have chicken and rice, what else do I need?"',
    color: 'purple',
  },
  grocery_list: {
    icon: '🛒',
    label: 'Grocery List',
    description: 'Build a smart grocery list for the week',
    placeholder: 'e.g. "Build me a list for this week" or "I\'m on a budget, keep it under $80"',
    color: 'green',
  },
  question: {
    icon: '💬',
    label: 'Ask Anything',
    description: 'Get personalized nutrition answers',
    placeholder: 'e.g. "Should I eat before morning practice?" or "How much water should I drink?"',
    color: 'blue',
  },
} as const

export default function MealAssistantPage() {
  const router = useRouter()
  const supabase = createClient()
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const [loading, setLoading] = useState(true)
  const [activeMode, setActiveMode] = useState<Mode | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [macroContext, setMacroContext] = useState<MacroContext | null>(null)
  const [contextLoading, setContextLoading] = useState(false)
  const [savedItems, setSavedItems] = useState<SavedItem[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('fuel-meal-assistant-saved')
        return stored ? JSON.parse(stored) : []
      } catch { return [] }
    }
    return []
  })
  const [showSaved, setShowSaved] = useState(false)

  useEffect(() => {
    checkAuth()
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function checkAuth() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }
    const { data: athlete } = await supabase.from('athletes').select('id').eq('profile_id', user.id).single()
    if (!athlete) { router.push('/athlete/onboarding'); return }
    await loadMacroContext()
    setLoading(false)
  }

  async function loadMacroContext() {
    setContextLoading(true)
    try {
      const response = await fetch(`/api/meal-assistant?date=${encodeURIComponent(getLocalDateString())}`, {
        cache: 'no-store',
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to load macro targets')
      if (data.context) setMacroContext(data.context)
    } catch (error) {
      console.error('Unable to load Meal Assistant macro context:', error)
    } finally {
      setContextLoading(false)
    }
  }

  function toggleSave(msgId: string, content: string) {
    const existing = savedItems.find(s => s.id === msgId)
    let updated: SavedItem[]
    if (existing) {
      updated = savedItems.filter(s => s.id !== msgId)
    } else {
      updated = [...savedItems, { id: msgId, content, mode: activeMode!, savedAt: new Date() }]
    }
    setSavedItems(updated)
    localStorage.setItem('fuel-meal-assistant-saved', JSON.stringify(updated))
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, saved: !m.saved } : m))
  }

  function deleteSaved(id: string) {
    const updated = savedItems.filter(s => s.id !== id)
    setSavedItems(updated)
    localStorage.setItem('fuel-meal-assistant-saved', JSON.stringify(updated))
  }

  function selectMode(mode: Mode) {
    setActiveMode(mode)
    setMessages([])
    void loadMacroContext()
    setTimeout(() => inputRef.current?.focus(), 100)
  }

  async function sendMessage(customMessage?: string) {
    const text = customMessage || input.trim()
    if (!text || !activeMode || sending) return

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      mode: activeMode,
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMsg])
    setInput('')
    setSending(true)

    try {
      const res = await fetch('/api/meal-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: activeMode,
          message: text,
          date: getLocalDateString(),
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Failed to get response')
      }

      if (data.context) {
        setMacroContext(data.context)
      }

      const assistantMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.response,
        timestamp: new Date(),
      }

      setMessages(prev => [...prev, assistantMsg])
    } catch (err: any) {
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Sorry, I had trouble with that. ${err.message || 'Please try again.'}`,
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, errorMsg])
    }

    setSending(false)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  if (loading) {
    return (
      <main style={athletePageStyle} className="flex min-h-screen items-center justify-center bg-[#f6f7fa] px-4 py-8 text-slate-950">
        <div role="status" className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div aria-hidden="true" className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-purple-600/10 text-4xl">🤖</div>
          <p className="text-xl font-extrabold tracking-tight">Loading Meal Assistant…</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">Getting your nutrition coach ready.</p>
        </div>
      </main>
    )
  }

  // Mode selection screen
  if (!activeMode) {
    return (
      <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] pb-12 text-slate-950">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6 sm:py-6">
            <button onClick={() => router.push('/athlete/dashboard')} className={`mb-4 inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/10 ${athleteFocusStyle}`}>← Dashboard</button>
            <p className="mb-2 text-xs font-extrabold uppercase tracking-[0.16em] text-purple-600">Fuel Different</p>
            <h1 className="text-[32px] font-black leading-tight tracking-tight text-slate-950 sm:text-5xl">Meal Assistant</h1>
            <p className="mt-2 text-base text-slate-700">Your AI nutrition coach</p>
          </div>
        </header>

        <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          <section className="flex min-w-0 items-start gap-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="meal-assistant-intro">
            <div aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#AAFF00] text-2xl sm:h-16 sm:w-16 sm:text-3xl">🤖</div>
            <div className="min-w-0">
              <h2 id="meal-assistant-intro" className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">How can I help?</h2>
              <p className="mt-2 text-base leading-relaxed text-slate-700">
                I know your macro targets and what you&apos;ve eaten today. Pick a mode and let&apos;s get you fueled right.
              </p>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="macro-snapshot-heading" aria-busy={contextLoading}>
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 basis-40">
                <h2 id="macro-snapshot-heading" className="text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">Today&apos;s macro snapshot</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {macroContext?.hasRecommendation
                    ? 'Pulled automatically from your Fuel Different targets and today’s meal log.'
                    : 'Uses your saved targets and today’s meal log when available.'}
                </p>
              </div>
              <button
                onClick={() => void loadMacroContext()}
                disabled={contextLoading}
                className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/5 disabled:cursor-not-allowed disabled:opacity-60 ${athleteFocusStyle}`}
              >
                {contextLoading ? 'Loading…' : 'Refresh'}
              </button>
            </div>
            {macroContext ? (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Calories', value: `${macroContext.remaining.calories}`, suffix: 'cal left', color: 'text-purple-600' },
                  { label: 'Protein', value: `${macroContext.remaining.protein}g`, suffix: 'left', color: 'text-blue-800' },
                  { label: 'Carbs', value: `${macroContext.remaining.carbs}g`, suffix: 'left', color: 'text-amber-800' },
                  { label: 'Fat', value: `${macroContext.remaining.fat}g`, suffix: 'left', color: 'text-rose-800' },
                ].map((macro) => (
                  <div key={macro.label} className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                    <p className="text-sm font-bold text-slate-700">{macro.label}</p>
                    <p className={`mt-2 break-words text-3xl font-black tracking-tight ${macro.color}`}>{macro.value}</p>
                    <p className="mt-1 text-sm text-slate-700">{macro.suffix}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div role="status" className="mt-5 flex min-h-24 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-5 text-center text-sm text-slate-700">
                {contextLoading ? 'Loading your macro snapshot…' : 'Your macro snapshot is not available yet. Refresh to try again.'}
              </div>
            )}
          </section>

          <section aria-labelledby="assistant-modes-heading">
            <h2 id="assistant-modes-heading" className="mb-3 text-xl font-extrabold tracking-tight">Choose your next step</h2>
            <div className="space-y-3">
              {(Object.entries(MODE_CONFIG) as [Mode, typeof MODE_CONFIG[Mode]][]).map(([mode, config]) => (
                <button
                  key={mode}
                  onClick={() => selectMode(mode)}
                  className={`group w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-purple-600 hover:bg-purple-600/5 sm:p-5 ${athleteFocusStyle}`}
                >
                  <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                    <div aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-purple-600/10 text-2xl">{config.icon}</div>
                    <div className="min-w-0 flex-1">
                      <h3 className="mb-1 text-lg font-extrabold tracking-tight text-purple-600 sm:text-xl">{config.label}</h3>
                      <p className="text-sm leading-relaxed text-slate-700">{config.description}</p>
                    </div>
                    <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#AAFF00] text-slate-950">
                      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Saved Items */}
          {savedItems.length > 0 && (
            <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6" aria-label="Saved responses">
              <button
                onClick={() => setShowSaved(!showSaved)}
                aria-expanded={showSaved}
                aria-controls="meal-assistant-saved-items"
                className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-lg font-extrabold text-purple-600 transition-colors hover:bg-purple-600/5 ${athleteFocusStyle}`}
              >
                <svg aria-hidden="true" className="h-5 w-5 shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg>
                Saved ({savedItems.length})
                <svg aria-hidden="true" className={`ml-auto h-4 w-4 shrink-0 transition-transform ${showSaved ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
              </button>
              {showSaved && (
                <div id="meal-assistant-saved-items" className="mt-4 space-y-3">
                  {savedItems.map((item) => (
                    <div key={item.id} className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span aria-hidden="true" className="text-base">{MODE_CONFIG[item.mode].icon}</span>
                          <span className="text-sm font-bold text-purple-600">{MODE_CONFIG[item.mode].label}</span>
                          <span className="text-xs text-slate-700">{new Date(item.savedAt).toLocaleDateString()}</span>
                        </div>
                        <button onClick={() => deleteSaved(item.id)} className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-red-800 transition-colors hover:bg-red-50 ${athleteFocusStyle}`} title="Remove" aria-label={`Remove saved ${MODE_CONFIG[item.mode].label} response`}>
                          <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800 [overflow-wrap:anywhere]">{item.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Quick prompts */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="quick-prompts-heading">
            <h2 id="quick-prompts-heading" className="mb-4 text-xl font-extrabold tracking-tight">Quick prompts</h2>
            <div className="flex flex-wrap gap-2">
              {[
                { text: "What should I eat next?", mode: 'fix_macros' as Mode },
                { text: "I'm high on fat today", mode: 'fix_macros' as Mode },
                { text: "Build me a grocery list", mode: 'grocery_list' as Mode },
                { text: "Should I eat before practice?", mode: 'question' as Mode },
                { text: "How much protein do I really need?", mode: 'question' as Mode },
                { text: "Give me a 3-day meal prep plan", mode: 'grocery_list' as Mode },
              ].map((prompt, i) => (
                <button
                  key={i}
                  onClick={() => { selectMode(prompt.mode); setTimeout(() => sendMessage(prompt.text), 200) }}
                  className={`min-h-11 max-w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-left text-sm font-semibold leading-relaxed text-purple-600 transition-colors hover:border-purple-600 hover:bg-purple-600/5 ${athleteFocusStyle}`}
                >
                  {prompt.text}
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>
    )
  }

  const currentConfig = MODE_CONFIG[activeMode]

  // Chat interface
  return (
    <main style={athletePageStyle} className="flex min-h-screen min-w-0 flex-col bg-[#f6f7fa] text-slate-950">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6 sm:py-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <button onClick={() => setActiveMode(null)} className={`inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/10 ${athleteFocusStyle}`}>← All modes</button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => void loadMacroContext()}
                disabled={contextLoading}
                className={`min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/5 disabled:cursor-not-allowed disabled:opacity-60 ${athleteFocusStyle}`}
                title="Refresh macros from today’s meal log"
              >
                {contextLoading ? 'Refreshing…' : 'Refresh'}
              </button>
              <button
                onClick={() => setMessages([])}
                className={`min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/5 ${athleteFocusStyle}`}
              >
                New Chat
              </button>
            </div>
          </div>
          <p className="mb-2 text-xs font-extrabold uppercase tracking-[0.16em] text-purple-600">Meal Assistant</p>
          <div className="flex min-w-0 items-start gap-3">
            <span aria-hidden="true" className="mt-1 text-3xl">{currentConfig.icon}</span>
            <div className="min-w-0">
              <h1 className="text-[32px] font-black leading-tight tracking-tight text-slate-950 sm:text-5xl">{currentConfig.label}</h1>
              <p className="mt-2 text-base leading-relaxed text-slate-700">{currentConfig.description}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Macro Context Bar */}
      {macroContext && (
        <section className="mx-auto w-full max-w-3xl px-4 pt-6 sm:px-6" aria-labelledby="remaining-macros-heading" aria-busy={contextLoading}>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="remaining-macros-heading" className="text-lg font-extrabold tracking-tight">Remaining today</h2>
              <p className="text-sm text-slate-700">Auto-filled · {macroContext.mealsLoggedCount} meals logged</p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="min-w-0 rounded-xl bg-purple-600/5 p-3"><p className="text-sm font-bold text-slate-700">Calories</p><p className="mt-1 break-words text-2xl font-black tracking-tight text-purple-600 sm:text-3xl">{macroContext.remaining.calories}<span className="ml-1 text-sm font-semibold">cal</span></p></div>
              <div className="min-w-0 rounded-xl bg-blue-50 p-3"><p className="text-sm font-bold text-slate-700">Protein</p><p className="mt-1 break-words text-2xl font-black tracking-tight text-blue-800 sm:text-3xl">{macroContext.remaining.protein}<span className="ml-1 text-sm font-semibold">g</span></p></div>
              <div className="min-w-0 rounded-xl bg-amber-50 p-3"><p className="text-sm font-bold text-slate-700">Carbs</p><p className="mt-1 break-words text-2xl font-black tracking-tight text-amber-800 sm:text-3xl">{macroContext.remaining.carbs}<span className="ml-1 text-sm font-semibold">g</span></p></div>
              <div className="min-w-0 rounded-xl bg-rose-50 p-3"><p className="text-sm font-bold text-slate-700">Fat</p><p className="mt-1 break-words text-2xl font-black tracking-tight text-rose-800 sm:text-3xl">{macroContext.remaining.fat}<span className="ml-1 text-sm font-semibold">g</span></p></div>
            </div>
          </div>
        </section>
      )}

      {/* Messages */}
      <div className="min-w-0 flex-1">
        <div role="log" aria-label="Meal Assistant conversation" aria-live="polite" className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
          {messages.length === 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white px-4 py-8 text-center sm:p-8">
              <span aria-hidden="true" className="mb-4 block text-4xl">{currentConfig.icon}</span>
              <h2 className="text-2xl font-extrabold tracking-tight">Let&apos;s get you fueled.</h2>
              <p className="mt-2 text-base text-slate-700">Send a message to get started</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {activeMode === 'fix_macros' && [
                  "What should I eat next?",
                  "I'm high on fat, low on protein",
                  "Make me a snack under 200 cal",
                  "I have chicken and veggies, what else?",
                ].map((q, i) => (
                  <button key={i} onClick={() => sendMessage(q)} className={`min-h-11 max-w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold leading-relaxed text-purple-600 transition-colors hover:border-purple-600 hover:bg-purple-600/5 ${athleteFocusStyle}`}>{q}</button>
                ))}
                {activeMode === 'grocery_list' && [
                  "Build me a weekly grocery list",
                  "Budget-friendly list under $80",
                  "High protein meal prep list",
                  "Give me a 3-day meal prep plan with grocery list",
                  "I'm vegetarian, help me plan",
                ].map((q, i) => (
                  <button key={i} onClick={() => sendMessage(q)} className={`min-h-11 max-w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold leading-relaxed text-purple-600 transition-colors hover:border-purple-600 hover:bg-purple-600/5 ${athleteFocusStyle}`}>{q}</button>
                ))}
                {activeMode === 'question' && [
                  "Should I eat before morning practice?",
                  "How much water should I drink?",
                  "Is creatine safe for me?",
                  "What's the best post-workout meal?",
                ].map((q, i) => (
                  <button key={i} onClick={() => sendMessage(q)} className={`min-h-11 max-w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold leading-relaxed text-purple-600 transition-colors hover:border-purple-600 hover:bg-purple-600/5 ${athleteFocusStyle}`}>{q}</button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div key={msg.id} className={`flex min-w-0 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`min-w-0 max-w-full rounded-2xl border px-4 py-4 sm:max-w-[85%] sm:px-5 ${msg.role === 'user' ? 'border-purple-600/20 bg-purple-600/5' : 'border-slate-200 bg-white'}`}>
                {msg.role === 'assistant' && (
                  <div className="mb-3 flex items-center gap-2">
                    <span aria-hidden="true" className="text-base">🤖</span>
                    <span className="text-sm font-bold text-purple-600">Meal Assistant</span>
                  </div>
                )}
                <div className="whitespace-pre-wrap break-words text-base leading-relaxed text-slate-900 [overflow-wrap:anywhere]">
                  {msg.content}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-700">
                    {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                  {msg.role === 'assistant' && (
                    <button
                      onClick={() => toggleSave(msg.id, msg.content)}
                      className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition-colors hover:bg-purple-600/10 ${athleteFocusStyle} ${msg.saved || savedItems.some(s => s.id === msg.id) ? 'text-purple-600' : 'text-slate-700 hover:text-purple-600'}`}
                      title={msg.saved || savedItems.some(s => s.id === msg.id) ? 'Unsave' : 'Save'}
                      aria-pressed={msg.saved || savedItems.some(s => s.id === msg.id)}
                    >
                      <svg aria-hidden="true" className="h-4 w-4" fill={msg.saved || savedItems.some(s => s.id === msg.id) ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></svg>
                      {msg.saved || savedItems.some(s => s.id === msg.id) ? 'Saved' : 'Save'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}

          {sending && (
            <div role="status" className="flex justify-start">
              <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
                <div className="mb-3 flex items-center gap-2">
                  <span aria-hidden="true" className="text-base">🤖</span>
                  <span className="text-sm font-bold text-purple-600">Meal Assistant</span>
                </div>
                <div className="flex items-center gap-3">
                  <div aria-hidden="true" className="flex gap-1">
                    <div className="h-2 w-2 animate-bounce rounded-full bg-purple-600 motion-reduce:animate-none" style={{ animationDelay: '0ms' }} />
                    <div className="h-2 w-2 animate-bounce rounded-full bg-purple-600 motion-reduce:animate-none" style={{ animationDelay: '150ms' }} />
                    <div className="h-2 w-2 animate-bounce rounded-full bg-purple-600 motion-reduce:animate-none" style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className="text-sm text-slate-700">Thinking…</span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input stays in document flow so it cannot cover messages or fields. */}
      <div className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
          <label htmlFor="meal-assistant-message" className="mb-2 block text-base font-bold text-slate-950">Your message</label>
          <div className="flex min-w-0 items-end gap-2">
            <div className="min-w-0 flex-1">
              <textarea
                id="meal-assistant-message"
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={currentConfig.placeholder}
                aria-describedby="meal-assistant-message-help meal-assistant-disclaimer"
                rows={1}
                className={`block min-h-24 w-full min-w-0 resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 placeholder:text-slate-500 ${athleteFocusStyle}`}
                style={{ maxHeight: '120px' }}
              />
            </div>
            <Button
              onClick={() => sendMessage()}
              disabled={!input.trim() || sending}
              aria-label="Send message"
              className="h-12 w-12 shrink-0 p-0"
            >
              <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </Button>
          </div>
          <p id="meal-assistant-message-help" className="mt-2 text-xs leading-relaxed text-slate-700">Enter to send · Shift + Enter for a new line</p>
          <p id="meal-assistant-disclaimer" className="mt-3 text-xs leading-relaxed text-slate-700">
            AI suggestions are for informational purposes. Always consult your coach or a healthcare professional for medical advice.
          </p>
        </div>
      </div>
    </main>
  )
}
