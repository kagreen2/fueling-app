'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button, Card, athleteFocusStyle, athletePageStyle } from '@/components/athlete-ui'
import type { ResourceArticle, ResourceAssignment } from '@/lib/resources/types'

export default function ResourceArticleClient({ article, assignment }: { article: ResourceArticle; assignment: ResourceAssignment | null }) {
  const [completed, setCompleted] = useState(Boolean(assignment?.completed_at))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!assignment) return
    fetch('/api/resources/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ article_slug: article.slug, event: 'opened' }),
    }).catch(() => undefined)
  }, [article.slug, assignment])

  async function markComplete() {
    setSaving(true)
    try {
      const response = await fetch('/api/resources/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ article_slug: article.slug, event: 'completed' }),
      })
      if (response.ok) {
        setCompleted(true)
        setSaved(true)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#f6f7fa] text-slate-950" style={athletePageStyle}>
      <div className="mx-auto w-full min-w-0 max-w-4xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <nav aria-label="Resource navigation" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <Link href="/athlete/resources" className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg py-2 text-sm font-bold text-purple-600 underline-offset-4 hover:underline ${athleteFocusStyle}`}>
            <span aria-hidden="true">←</span> Back to Resource Library
          </Link>
          <Link href="/athlete/dashboard" className={`inline-flex min-h-11 items-center rounded-lg py-2 text-sm font-bold text-slate-700 underline-offset-4 hover:text-purple-600 hover:underline ${athleteFocusStyle}`}>
            Back to dashboard
          </Link>
        </nav>
        <article className="mt-5 min-w-0 space-y-6 [overflow-wrap:anywhere]" aria-labelledby="resource-title">
          <header className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 lg:p-10">
            <div className="flex flex-wrap items-center gap-3 text-sm font-bold">
              <span className="rounded-full bg-purple-600/10 px-3 py-2 text-purple-600">{article.category}</span>
              <span className="text-slate-700"><span className="text-lg font-black text-purple-600">{article.readTimeMinutes}</span> min read</span>
            </div>
            <h1 id="resource-title" className="mt-5 max-w-3xl text-[32px] font-black leading-[1.08] tracking-tight text-slate-950 sm:text-5xl">{article.title}</h1>
            <p className="mt-5 max-w-3xl text-base leading-8 text-slate-700 sm:text-lg">{article.summary}</p>
          </header>

          {assignment && (
            <Card className="border-green-200 sm:p-8">
              <div className="flex min-w-0 flex-col items-start justify-between gap-5 sm:flex-row">
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-extrabold tracking-tight text-green-800">Recommended for You</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-700">Your coaching team added this resource for you.</p>
                  {assignment.coach_note && <p className="mt-4 rounded-r-xl border-l-4 border-green-700 bg-green-50 p-4 text-base leading-7 text-green-900">{assignment.coach_note}</p>}
                  {assignment.due_date && <p className="mt-4 text-sm font-semibold text-slate-700">Suggested by {new Date(`${assignment.due_date}T12:00:00`).toLocaleDateString()}</p>}
                </div>
                <Button onClick={markComplete} disabled={completed || saving} aria-busy={saving || undefined} className={`w-full shrink-0 sm:w-auto ${completed ? 'border border-green-200 bg-green-50 text-green-800 hover:bg-green-50 disabled:opacity-100' : ''}`}>
                  {completed ? 'Marked complete' : saving ? 'Saving…' : 'Mark as read'}
                </Button>
              </div>
              {saved && <p role="status" className="mt-4 rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">Your progress was saved.</p>}
            </Card>
          )}

          <Card className="p-5 sm:p-8 lg:p-10">
            <div className="min-w-0 text-base leading-8 text-slate-800 [&_h1]:sr-only [&_h2]:mt-10 [&_h2]:border-t [&_h2]:border-slate-200 [&_h2]:pt-6 [&_h2]:text-2xl [&_h2]:font-extrabold [&_h2]:leading-tight [&_h2]:tracking-tight [&_h2]:text-slate-950 [&_h3]:mt-8 [&_h3]:text-xl [&_h3]:font-extrabold [&_h3]:leading-snug [&_h3]:text-purple-600 [&_h4]:mt-6 [&_h4]:text-lg [&_h4]:font-bold [&_h4]:text-slate-950 [&_p]:mt-4 [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5 [&_strong]:font-bold [&_strong]:text-slate-950 [&_a]:inline-block [&_a]:min-h-11 [&_a]:max-w-full [&_a]:rounded [&_a]:py-2 [&_a]:font-semibold [&_a]:text-purple-600 [&_a]:underline [&_a]:underline-offset-4 [&_a:focus-visible]:outline-none [&_a:focus-visible]:ring-2 [&_a:focus-visible]:ring-purple-600 [&_a:focus-visible]:ring-offset-2 [&_a:focus-visible]:ring-offset-white [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:px-4 [&_th]:py-3 [&_th]:align-top [&_th]:font-bold [&_th]:text-slate-950 [&_td]:border [&_td]:border-slate-200 [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_blockquote]:mt-6 [&_blockquote]:rounded-r-xl [&_blockquote]:border-l-4 [&_blockquote]:border-purple-600 [&_blockquote]:bg-slate-50 [&_blockquote]:px-4 [&_blockquote]:pb-4 [&_blockquote]:pt-1 [&_pre]:mt-5 [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-slate-200 [&_pre]:bg-slate-50 [&_pre]:p-4 [&_code]:text-sm [&_img]:h-auto [&_img]:max-w-full [&_hr]:my-8 [&_hr]:border-slate-200">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  table: ({ children }) => (
                    <div role="region" aria-label="Article table (scroll horizontally if needed)" tabIndex={0} className={`my-6 max-w-full overflow-x-auto rounded-xl border border-slate-200 ${athleteFocusStyle}`}>
                      <table className="w-full min-w-[28rem] border-collapse text-left text-sm leading-6">{children}</table>
                    </div>
                  ),
                }}
              >{article.content}</ReactMarkdown>
            </div>
          </Card>
        </article>
      </div>
    </main>
  )
}
