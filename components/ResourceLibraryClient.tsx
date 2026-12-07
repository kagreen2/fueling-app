'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { Button, Card, Input, athleteFocusStyle, athletePageStyle } from '@/components/athlete-ui'
import type { ResourceAssignment, ResourceMetadata } from '@/lib/resources/types'

const CATEGORY_ORDER = [
  'Start Here',
  'Protein & Recovery',
  'Carbohydrates & Fiber',
  'Hydration & Caffeine',
  'Meal Planning',
  'Eating on the Go',
  'Performance Fueling',
  'Body Composition',
  'Women’s Health',
]

function isDone(assignment: ResourceAssignment) {
  return Boolean(assignment.completed_at)
}

export default function ResourceLibraryClient() {
  const [articles, setArticles] = useState<ResourceMetadata[]>([])
  const [assignments, setAssignments] = useState<ResourceAssignment[]>([])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All resources')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      try {
        const [catalogResponse, progressResponse] = await Promise.all([
          fetch('/api/resources/catalog'),
          fetch('/api/resources/progress'),
        ])
        const catalog = await catalogResponse.json()
        const progress = await progressResponse.json()
        if (!catalogResponse.ok) throw new Error(catalog.error || 'Unable to load resources')
        setArticles(catalog.articles || [])
        setAssignments(progress.assignments || [])
        if (!progressResponse.ok && progress.error) setError(progress.error)
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load resources')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const assignmentBySlug = useMemo(
    () => new Map(assignments.map(assignment => [assignment.article_slug, assignment])),
    [assignments],
  )

  const assignedArticles = useMemo(() => assignments
    .map(assignment => assignment.article)
    .filter((article): article is ResourceMetadata => Boolean(article)), [assignments])

  const categories = useMemo(() => {
    const present = new Set(articles.map(article => article.category))
    return CATEGORY_ORDER.filter(item => present.has(item))
      .concat([...present].filter(item => !CATEGORY_ORDER.includes(item)))
  }, [articles])

  const filteredArticles = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return articles.filter(article => {
      const categoryMatches = category === 'All resources' || article.category === category
      const queryMatches = !normalizedQuery || [article.title, article.summary, article.category, ...article.keywords]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery)
      return categoryMatches && queryMatches
    })
  }, [articles, category, query])

  if (loading) {
    return (
      <main style={athletePageStyle} className="flex min-h-screen min-w-0 items-center justify-center bg-[#f6f7fa] px-4 py-8 text-slate-950">
        <Card className="w-full max-w-md text-center">
          <p className="text-sm font-bold text-purple-600">Fuel Different education</p>
          <h1 className="mt-3 text-[32px] font-black leading-tight tracking-tight">Resource Library</h1>
          <p role="status" className="mt-4 text-base leading-relaxed text-slate-700">Loading your Resource Library…</p>
        </Card>
      </main>
    )
  }

  return (
    <main style={athletePageStyle} className="min-h-screen min-w-0 bg-[#f6f7fa] text-slate-950">
      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <Link href="/athlete/dashboard" className={`inline-flex min-h-11 max-w-full items-center rounded-lg px-2 text-sm font-bold text-purple-600 hover:bg-purple-600/10 ${athleteFocusStyle}`}>← Back to dashboard</Link>

        <header className="mb-8 mt-5 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-end">
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-purple-600">Fuel Different education</p>
            <h1 className="mt-3 break-words text-[32px] font-black leading-[1.05] tracking-tight sm:text-5xl">Resource Library</h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-700">Practical nutrition guidance for real training, real schedules, and progress that is bigger than one number.</p>
          </div>
          <Card>
            <p className="text-sm font-bold text-slate-700">Your learning progress</p>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-4xl font-black tracking-tight text-purple-600">{assignments.filter(isDone).length}</span>
              <span className="text-base font-bold text-slate-700">of {assignments.length}</span>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">assigned resource{assignments.length === 1 ? '' : 's'} completed</p>
          </Card>
        </header>

        {error && (
          <div role="alert" className="mb-6 break-words rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm font-medium leading-relaxed text-amber-800">{error}</div>
        )}

        {assignedArticles.length > 0 && (
          <section aria-labelledby="recommended-resources-heading" className="mb-10 min-w-0">
            <div className="mb-5 flex min-w-0 flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-purple-600">Coach-guided</p>
                <h2 id="recommended-resources-heading" className="mt-2 break-words text-2xl font-extrabold tracking-tight sm:text-3xl">Recommended for You</h2>
              </div>
              <p className="text-sm leading-relaxed text-slate-700">Chosen intentionally by your coaching team</p>
            </div>
            <div className="grid min-w-0 gap-4 md:grid-cols-2">
              {assignedArticles.map(article => {
                const assignment = assignmentBySlug.get(article.slug)
                return <ResourceCard key={article.slug} article={article} assignment={assignment} recommended />
              })}
            </div>
          </section>
        )}

        <section aria-labelledby="explore-resources-heading" className="min-w-0">
          <Card className="mb-6">
            <div className="mb-5 flex min-w-0 flex-wrap items-end justify-between gap-5">
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-purple-600">Browse</p>
                <h2 id="explore-resources-heading" className="mt-2 break-words text-2xl font-extrabold tracking-tight sm:text-3xl">Explore the library</h2>
              </div>
              <div className="w-full min-w-0 sm:w-80">
                <Input id="resource-search" label="Search resources" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search protein, travel, recovery…" />
              </div>
            </div>

            <div role="group" aria-label="Filter resources by category" className="flex min-w-0 flex-wrap gap-2">
              {['All resources', ...categories].map(item => (
                <Button key={item} type="button" variant="secondary" aria-pressed={category === item} onClick={() => setCategory(item)} className={`max-w-full whitespace-normal break-words rounded-full px-4 text-left text-sm ${category === item ? 'border-purple-600 bg-purple-600/10 text-purple-600 hover:bg-purple-600/15' : 'border-slate-300 bg-white text-slate-800 hover:border-purple-600 hover:bg-slate-50'}`}>
                  {item}
                </Button>
              ))}
            </div>
          </Card>

          <p role="status" aria-live="polite" className="mb-4 text-sm font-semibold text-slate-700">{filteredArticles.length} resource{filteredArticles.length === 1 ? '' : 's'} found</p>
          {filteredArticles.length === 0 ? (
            <Card className="border-dashed px-5 py-12 text-center">
              <p className="text-base font-bold text-slate-800">No resources match that search yet.</p>
            </Card>
          ) : (
            <div className="grid min-w-0 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredArticles.map(article => <ResourceCard key={article.slug} article={article} assignment={assignmentBySlug.get(article.slug)} />)}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

function ResourceCard({ article, assignment, recommended = false }: { article: ResourceMetadata; assignment?: ResourceAssignment; recommended?: boolean }) {
  const completed = Boolean(assignment?.completed_at)
  return (
    <Link href={`/athlete/resources/${article.slug}`} className={`group flex min-h-64 min-w-0 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-purple-600 sm:p-6 ${athleteFocusStyle}`}>
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 break-words text-xs font-bold uppercase tracking-[0.1em] text-slate-700">{article.category}</span>
          {recommended && <span className="max-w-full break-words rounded-full bg-purple-600/10 px-3 py-1.5 text-xs font-bold text-purple-600">Recommended</span>}
        </div>
        <h3 className="mt-4 break-words text-xl font-extrabold leading-snug tracking-tight text-slate-950 group-hover:text-purple-600">{article.title}</h3>
        <p className="mt-3 break-words text-sm leading-relaxed text-slate-700">{article.summary}</p>
      </div>
      <div className="mt-5 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-700">
          <span>{article.readTimeMinutes} min read</span>
          {assignment && <span className={`rounded-full px-3 py-1 text-xs font-bold ${completed ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800'}`}>{completed ? 'Completed' : 'Assigned'}</span>}
        </div>
        <span className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#AAFF00] px-4 py-2 text-sm font-bold text-slate-950">Read resource <span aria-hidden="true" className="ml-2">→</span></span>
      </div>
    </Link>
  )
}
