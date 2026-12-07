'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, athletePageStyle } from '@/components/athlete-ui'

type Points = { checkin: number; meals: number; workouts: number; weighIns: number; finalScan: number; bodyFat: number; muscle: number; total: number }
type Leaderboard = {
  startDate: string
  endDate: string
  entries: Array<{ rank: number; displayName: string; points: Points }>
  me: null | { rank: number | null; isVisible: boolean; displayName: string; points: Points }
}

const pointRows: Array<{ key: keyof Points; label: string; description: string }> = [
  { key: 'checkin', label: 'Fuel check-ins', description: '2 points each completed check-in' },
  { key: 'meals', label: 'Macro tracking', description: 'Up to 2 points each day you log meals' },
  { key: 'workouts', label: 'Training', description: '1 point on active days, up to 5 each week' },
  { key: 'weighIns', label: 'Weekly weigh-ins', description: '1 private consistency point each week' },
  { key: 'finalScan', label: 'Final scan', description: '5 points once your final scan is verified' },
  { key: 'bodyFat', label: 'Body-fat points', description: 'Private scan-to-scan improvement points' },
  { key: 'muscle', label: 'Muscle points', description: 'Private scan-to-scan improvement points' },
]

export default function Fuel42ChallengePage() {
  const router = useRouter()
  const [data, setData] = useState<Leaderboard | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/challenges/fuel42/leaderboard')
      .then(async response => {
        if (!response.ok) throw new Error((await response.json()).error || 'Unable to load FUEL 42.')
        return response.json()
      })
      .then(setData)
      .catch(err => setError(err.message))
  }, [])

  if (error) return (
    <main className="min-h-screen bg-[#f6f7fa] px-4 py-6 text-slate-950 sm:py-8" style={athletePageStyle}>
      <div className="mx-auto max-w-4xl">
        <Button variant="secondary" onClick={() => router.push('/athlete/dashboard')}><span aria-hidden="true">←</span> Dashboard</Button>
        <section className="mt-6 rounded-2xl border border-red-200 bg-white p-5 sm:p-8" role="alert" aria-labelledby="challenge-error-title">
          <p className="text-sm font-bold uppercase tracking-widest text-purple-600">FUEL 42</p>
          <h1 id="challenge-error-title" className="mt-2 text-[32px] font-black leading-tight tracking-tight text-slate-950 sm:text-5xl">Challenge unavailable</h1>
          <p className="mt-5 break-words rounded-xl border border-red-200 bg-red-50 p-4 text-base leading-relaxed text-red-800">{error}</p>
        </section>
      </div>
    </main>
  )
  if (!data?.me) return (
    <main className="min-h-screen bg-[#f6f7fa] px-4 py-6 text-slate-950 sm:py-8" style={athletePageStyle}>
      <div className="mx-auto max-w-4xl">
        <Button variant="secondary" onClick={() => router.push('/athlete/dashboard')}><span aria-hidden="true">←</span> Dashboard</Button>
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8" aria-busy="true" aria-labelledby="challenge-loading-title">
          <p className="text-sm font-bold uppercase tracking-widest text-purple-600">FUEL 42</p>
          <h1 id="challenge-loading-title" className="mt-2 text-[32px] font-black leading-tight tracking-tight text-slate-950 sm:text-5xl">Challenge Progress</h1>
          <p role="status" className="mt-5 text-base leading-relaxed text-slate-700">Loading FUEL 42…</p>
        </section>
      </div>
    </main>
  )

  return (
    <main className="min-h-screen bg-[#f6f7fa] pb-12 text-slate-950" style={athletePageStyle}>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-6 sm:py-8">
          <Button variant="secondary" onClick={() => router.push('/athlete/dashboard')}><span aria-hidden="true">←</span> Dashboard</Button>
          <p className="mt-6 text-sm font-extrabold tracking-[0.12em] text-purple-600">FUEL 42 · SEPT 14–OCT 25</p>
          <h1 className="mt-2 text-[32px] font-black leading-tight tracking-tight text-slate-950 sm:text-5xl">Challenge Progress</h1>
        </div>
      </header>
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:py-8">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8" aria-labelledby="challenge-total-title">
          <h2 id="challenge-total-title" className="text-base font-bold text-slate-800">Your FUEL 42 total</h2>
          <div className="mt-3 flex min-w-0 flex-wrap items-end justify-between gap-4">
            <p className="min-w-0 break-words text-6xl font-black leading-none tracking-tight text-purple-600 sm:text-7xl">{data.me.points.total}</p>
            <p className="max-w-full rounded-xl bg-purple-600/10 px-4 py-3 text-sm font-bold text-purple-600">{data.me.rank ? `Rank #${data.me.rank}` : 'Private leaderboard status'}</p>
          </div>
          <Button onClick={() => router.push('/athlete/challenge/intake')} className="mt-6 w-full sm:w-auto">Challenge Settings &amp; Goals</Button>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8" aria-labelledby="challenge-points-title">
          <h2 id="challenge-points-title" className="text-2xl font-extrabold tracking-tight text-slate-950">Your Points</h2>
          <dl className="mt-4 divide-y divide-slate-200">
            {pointRows.map(row => (
              <div key={row.key} className="flex min-w-0 items-center justify-between gap-4 py-4">
                <dt className="min-w-0">
                  <span className="block text-base font-bold text-slate-950">{row.label}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-slate-700">{row.description}</span>
                </dt>
                <dd className="shrink-0 text-2xl font-black tracking-tight text-purple-600">{data.me!.points[row.key]}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">Your weight, body-fat percentage, scan values, and personal goals are private. Other participants see only your display name, rank, and total points when you choose to appear.</p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8" aria-labelledby="challenge-leaderboard-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="challenge-leaderboard-title" className="text-2xl font-extrabold tracking-tight text-slate-950">Leaderboard</h2>
            <span className="text-sm font-semibold text-slate-700">Consistency wins</span>
          </div>
          {data.entries.length === 0 ? (
            <p className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-base leading-relaxed text-slate-700">The leaderboard will fill as participants complete their FUEL 42 intake.</p>
          ) : (
            <ol className="mt-5 space-y-3" aria-label="FUEL 42 leaderboard">
              {data.entries.map(entry => (
                <li key={`${entry.rank}-${entry.displayName}`} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="min-w-6 shrink-0 text-center text-xl font-black text-purple-600"><span className="sr-only">Rank </span>{entry.rank}</span>
                    <span className="min-w-0 font-bold text-slate-950 [overflow-wrap:anywhere]">{entry.displayName}</span>
                  </div>
                  <span className="shrink-0 text-lg font-black text-purple-600">{entry.points.total} <span className="text-sm font-semibold text-slate-700">pts</span></span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </main>
  )
}
