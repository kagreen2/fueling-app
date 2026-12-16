'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import RouteLoading from '@/components/ui/RouteLoading'
import { Button, athletePageStyle } from '@/components/athlete-ui'

type Scan = { id: string; scan_date: string; weight_lbs: number | null; percent_body_fat: number | null; skeletal_muscle_mass_lbs: number | null; source: string | null }

function formatScan(scan: Scan) {
  const values = [
    new Date(`${scan.scan_date}T12:00:00`).toLocaleDateString(),
    scan.weight_lbs != null ? `${scan.weight_lbs} lb` : null,
    scan.percent_body_fat != null ? `${scan.percent_body_fat}% body fat` : null,
    scan.skeletal_muscle_mass_lbs != null ? `${scan.skeletal_muscle_mass_lbs} lb SMM` : null,
  ].filter(Boolean)
  return values.join(' · ')
}

export default function Fuel42ScanVerificationPage() {
  const searchParams = useSearchParams()
  const athleteId = searchParams.get('athlete')
  const [scans, setScans] = useState<Scan[]>([])
  const [startingScanId, setStartingScanId] = useState('')
  const [finalScanId, setFinalScanId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!athleteId) { setLoading(false); return }
    fetch(`/api/challenges/fuel42/body-composition?athleteId=${encodeURIComponent(athleteId)}`)
      .then(async response => { if (!response.ok) throw new Error((await response.json()).error || 'Unable to load scans.'); return response.json() })
      .then(result => {
        setScans(result.scans || [])
        if (result.scans?.length) setStartingScanId(result.scans[0].id)
        if (result.scans?.length > 1) setFinalScanId(result.scans[result.scans.length - 1].id)
      })
      .catch(error => setMessage(error.message))
      .finally(() => setLoading(false))
  }, [athleteId])

  async function save() {
    if (!athleteId || !startingScanId || !finalScanId || startingScanId === finalScanId) {
      setMessage('Choose two different scans: one starting and one final scan.')
      return
    }
    setSaving(true); setMessage('')
    try {
      const response = await fetch('/api/challenges/fuel42/body-composition', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ athleteId, startingScanId, finalScanId }) })
      if (!response.ok) throw new Error((await response.json()).error || 'Unable to verify scans.')
      setMessage('FUEL 42 body-composition points are verified and will appear on the participant leaderboard.')
    } catch (error: any) { setMessage(error.message) } finally { setSaving(false) }
  }

  if (loading) return <RouteLoading />

  return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] px-4 py-8 text-slate-700 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link href="/admin/fuel42" className="min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 focus-visible:ring-offset-white inline-flex rounded-lg text-sm font-bold text-purple-600 transition-colors hover:text-purple-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-purple-600">
          ← FUEL 42 roster
        </Link>
        <header className="mt-6">
          <p className="text-xs font-bold tracking-[0.16em] text-purple-600">STAFF ONLY · FINAL SCAN REVIEW</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-purple-600">Verify Body-Composition Points</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-700">Select the participant’s starting and final scans. The app will calculate private body-fat and skeletal-muscle points from the verified scan pair. Individual scan values never appear on the public leaderboard.</p>
        </header>

        {scans.length < 2 ? (
          <p className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">This participant needs two body-composition scans before final points can be verified.</p>
        ) : (
          <div className="mt-8 space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
            <label className="block min-w-0 text-sm font-semibold text-slate-800">
              Starting scan
              <select value={startingScanId} onChange={event => setStartingScanId(event.target.value)} className="min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 focus-visible:ring-offset-white mt-2 w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-950 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600">
                {scans.map(scan => <option key={scan.id} value={scan.id}>{formatScan(scan)}</option>)}
              </select>
            </label>
            <label className="block min-w-0 text-sm font-semibold text-slate-800">
              Final scan
              <select value={finalScanId} onChange={event => setFinalScanId(event.target.value)} className="min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 focus-visible:ring-offset-white mt-2 w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-950 focus:border-purple-600 focus:outline-none focus:ring-1 focus:ring-purple-600">
                {scans.map(scan => <option key={scan.id} value={scan.id}>{formatScan(scan)}</option>)}
              </select>
            </label>
            <Button onClick={save} disabled={saving} className="w-full">
              {saving ? 'Verifying…' : 'Verify Final Body-Comp Points'}
            </Button>
          </div>
        )}
        {message && <p className="mt-5 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800 break-words">{message}</p>}
      </div>
    </main>
  )
}
