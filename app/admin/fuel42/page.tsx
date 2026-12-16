'use client'

// Design: Use Fuel Different’s bold light visual standard with clear setup actions, privacy-safe participant controls, and a staff-only direct-link fallback for in-person consultations.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import RouteLoading from '@/components/ui/RouteLoading'
import { Button, Input, athletePageStyle } from '@/components/athlete-ui'

type Enrollment = {
  id: string
  full_name: string | null
  email: string
  phone: string | null
  package_name: string
  amount_cents: number
  status: 'purchased' | 'setup_sent' | 'claimed' | 'onboarding_complete' | 'canceled' | 'refunded'
  access_expires_at: string
  setup_email_sent_at: string | null
  onboarding_completed_at: string | null
  athlete_id: string | null
  coach_id: string | null
  created_at: string
  leaderboard_display_name: string | null
  leaderboard_opt_in: boolean | null
  challenge_intake_completed: boolean
}

const STATUS_STYLES: Record<Enrollment['status'], string> = {
  purchased: 'bg-amber-50 text-amber-900 border-amber-200',
  setup_sent: 'bg-purple-600/10 text-purple-600 border-purple-600/20',
  claimed: 'bg-sky-50 text-sky-800 border-sky-200',
  onboarding_complete: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  canceled: 'bg-red-50 text-red-800 border-red-200',
  refunded: 'bg-slate-100 text-slate-700 border-slate-200',
}

function formatStatus(status: Enrollment['status']) {
  return status.replace(/_/g, ' ').replace(/\b\w/g, character => character.toUpperCase())
}

export default function Fuel42AdminPage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [loading, setLoading] = useState(true)
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [copyingId, setCopyingId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [confirmingEnrollment, setConfirmingEnrollment] = useState<Enrollment | null>(null)
  const [editingNameEnrollment, setEditingNameEnrollment] = useState<Enrollment | null>(null)
  const [leaderboardName, setLeaderboardName] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadEnrollments = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      router.push('/login')
      return
    }
    const response = await fetch('/api/challenges/fuel42/enrollments')
    const result = await response.json()
    if (!response.ok) setError(result.error || 'Unable to load FUEL 42 participants.')
    else setEnrollments(result.enrollments || [])
    setLoading(false)
  }, [router, supabase])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => { void loadEnrollments() }, 0)
    return () => window.clearTimeout(timeoutId)
  }, [loadEnrollments])

  async function sendSetup(enrollment: Enrollment) {
    setConfirmingEnrollment(null)
    setSendingId(enrollment.id)
    setError('')
    setNotice('')
    const response = await fetch('/api/challenges/fuel42/send-setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: enrollment.id }),
    })
    const result = await response.json()
    if (!response.ok) setError(result.error || 'Unable to send the setup email.')
    else {
      setNotice(`Setup email sent to ${enrollment.email}.`)
      await loadEnrollments()
    }
    setSendingId(null)
  }

  async function copySetupLink(enrollment: Enrollment) {
    setCopyingId(enrollment.id)
    setCopiedId(null)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/challenges/fuel42/setup-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enrollmentId: enrollment.id }),
      })
      const result = await response.json()
      if (!response.ok || !result.setupUrl) throw new Error(result.error || 'Unable to retrieve the setup link.')
      await navigator.clipboard.writeText(result.setupUrl)
      setCopiedId(enrollment.id)
      setNotice(`Secure app setup link copied for ${enrollment.full_name || enrollment.email}. It must be used with the purchase email.`)
      window.setTimeout(() => setCopiedId(current => current === enrollment.id ? null : current), 2500)
    } catch (copyError: unknown) {
      setError(copyError instanceof Error ? copyError.message : 'Unable to copy the setup link.')
    } finally {
      setCopyingId(null)
    }
  }

  function openLeaderboardNameEditor(enrollment: Enrollment) {
    setLeaderboardName(enrollment.leaderboard_display_name || '')
    setEditingNameEnrollment(enrollment)
    setError('')
    setNotice('')
  }

  async function saveLeaderboardName() {
    if (!editingNameEnrollment) return
    setSavingName(true)
    setError('')
    try {
      const response = await fetch('/api/challenges/fuel42/leaderboard-name', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enrollmentId: editingNameEnrollment.id, displayName: leaderboardName }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Unable to update the leaderboard name.')
      setEnrollments(current => current.map(enrollment => enrollment.id === editingNameEnrollment.id
        ? { ...enrollment, leaderboard_display_name: result.displayName || null }
        : enrollment))
      setNotice(result.displayName
        ? `Leaderboard display name updated to ${result.displayName}.`
        : 'Leaderboard display name reset to the participant’s default first name and last initial.')
      setEditingNameEnrollment(null)
    } catch (nameError: unknown) {
      setError(nameError instanceof Error ? nameError.message : 'Unable to update the leaderboard name.')
    } finally {
      setSavingName(false)
    }
  }

  const awaitingSetup = enrollments.filter(enrollment => enrollment.status === 'purchased').length
  const inProgress = enrollments.filter(enrollment => ['setup_sent', 'claimed'].includes(enrollment.status)).length
  const complete = enrollments.filter(enrollment => enrollment.status === 'onboarding_complete').length

  if (loading) return <RouteLoading />

  return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] text-slate-700">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row sm:items-center justify-between gap-4 px-4 sm:px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-[0.18em] text-purple-600">IRON FLAG FITNESS · FUEL DIFFERENT</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-purple-600">FUEL 42 Participant Roster</h1>
          </div>
          <Link href="/admin" className="inline-flex min-h-11 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 focus-visible:ring-offset-white w-fit shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-purple-600 transition-colors hover:border-purple-600">
            ← Back to Admin
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-bold uppercase tracking-wider text-amber-900">Paid · Awaiting Setup</p><p className="mt-2 text-4xl font-black tracking-tight text-purple-600">{awaitingSetup}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-bold uppercase tracking-wider text-purple-600">Setup in Progress</p><p className="mt-2 text-4xl font-black tracking-tight text-purple-600">{inProgress}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-xs font-bold uppercase tracking-wider text-emerald-800">Onboarding Complete</p><p className="mt-2 text-4xl font-black tracking-tight text-purple-600">{complete}</p></div>
        </div>

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-xl font-extrabold tracking-tight text-purple-600">Consultation workflow</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-700">After the participant completes their InBody consultation, select <strong className="text-slate-800">Send App Setup</strong>. If email is delayed, use <strong className="text-slate-800">Copy Setup Link</strong> and send or open the individual secure link while they are with you. The link routes the matching purchaser around the $25/month payment page and assigns them to you as their FUEL 42 coach.</p>
        </div>

        {notice && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 break-words">{notice}</p>}
        {error && <p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 break-words">{error}</p>}

        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="min-w-[900px] w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-700">
              <tr><th className="px-4 py-3">Participant</th><th className="px-4 py-3">Package</th><th className="px-4 py-3">Purchased</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {enrollments.length === 0 ? <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-700">No FUEL 42 purchases have been received yet.</td></tr> : enrollments.map(enrollment => (
                <tr key={enrollment.id} className="bg-white">
                  <td className="px-4 py-4"><p className="font-semibold text-slate-950">{enrollment.full_name || 'Name not provided'}</p><p className="mt-1 text-slate-700">{enrollment.email}{enrollment.phone ? ` · ${enrollment.phone}` : ''}</p>{enrollment.challenge_intake_completed && <p className="mt-1 text-xs text-purple-600">Leaderboard: {enrollment.leaderboard_display_name || 'Default first name + last initial'}{enrollment.leaderboard_opt_in === false ? ' · Hidden by participant' : ''}</p>}</td>
                  <td className="px-4 py-4"><p className="text-slate-800">{enrollment.package_name}</p><p className="mt-1 font-extrabold text-purple-600">${(enrollment.amount_cents / 100).toFixed(0)}</p></td>
                  <td className="px-4 py-4 text-slate-700">{new Date(enrollment.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-4"><span className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[enrollment.status]}`}>{formatStatus(enrollment.status)}</span></td>
                  <td className="px-4 py-4">{enrollment.status === 'onboarding_complete' ? <div className="flex flex-col items-start gap-2"><span className="text-sm font-medium text-emerald-800">Complete</span>{enrollment.athlete_id && <Link href={`/admin/fuel42/scans?athlete=${enrollment.athlete_id}`} className="min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 focus-visible:ring-offset-white rounded-xl border border-emerald-400/40 px-3 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-400/10">Verify Final Scan</Link>}{enrollment.challenge_intake_completed && <Button onClick={() => openLeaderboardNameEditor(enrollment)} variant="secondary" className="rounded-xl border border-purple-600/30 px-3 py-2 text-xs font-bold text-purple-600 transition-colors hover:bg-purple-600/10">Edit Leaderboard Name</Button>}</div> : <div className="flex flex-col items-start gap-2"><Button onClick={() => setConfirmingEnrollment(enrollment)} disabled={sendingId === enrollment.id} size="sm" className="text-xs">{sendingId === enrollment.id ? 'Sending…' : enrollment.setup_email_sent_at ? 'Resend App Setup' : 'Send App Setup'}</Button><Button onClick={() => copySetupLink(enrollment)} disabled={copyingId === enrollment.id} variant="secondary" className="rounded-xl border border-purple-600/30 px-3 py-2 text-xs font-bold text-purple-600 transition-colors hover:bg-purple-600/10 disabled:opacity-60">{copyingId === enrollment.id ? 'Copying…' : copiedId === enrollment.id ? 'Copied!' : 'Copy Setup Link'}</Button>{enrollment.challenge_intake_completed && <Button onClick={() => openLeaderboardNameEditor(enrollment)} variant="secondary" className="rounded-xl border border-purple-600/30 px-3 py-2 text-xs font-bold text-purple-600 transition-colors hover:bg-purple-600/10">Edit Leaderboard Name</Button>}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {confirmingEnrollment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="setup-email-title">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl break-words">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-purple-600">Confirm setup email</p>
            <h2 id="setup-email-title" className="mt-2 text-2xl font-extrabold tracking-tight text-purple-600">Send FUEL 42 app setup?</h2>
            <p className="mt-3 text-sm leading-6 text-slate-700">This sends a secure access link to <strong className="text-slate-950">{confirmingEnrollment.email}</strong>, assigns the participant to you as their FUEL 42 coach, and routes them around the regular $25/month payment page.</p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <Button onClick={() => setConfirmingEnrollment(null)} variant="secondary" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:border-purple-600">Cancel</Button>
              <Button onClick={() => sendSetup(confirmingEnrollment)} size="sm">Send setup email</Button>
            </div>
          </div>
        </div>
      )}

      {editingNameEnrollment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="leaderboard-name-title">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl break-words">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-purple-600">Public leaderboard display</p>
            <h2 id="leaderboard-name-title" className="mt-2 text-2xl font-extrabold tracking-tight text-purple-600">Edit leaderboard name</h2>
            <p className="mt-3 text-sm leading-6 text-slate-700">This changes only the public name shown for <strong className="text-slate-950">{editingNameEnrollment.full_name || editingNameEnrollment.email}</strong>. It does not change their account name, privacy choices, goals, health information, scans, macros, or points.</p>
            <label className="mt-5 block text-sm font-semibold text-slate-800" htmlFor="leaderboard-display-name">Display name</label>
            <Input id="leaderboard-display-name" value={leaderboardName} onChange={event => setLeaderboardName(event.target.value)} maxLength={60} placeholder="First name + last initial" className="mt-2" />
            <p className="mt-2 text-xs leading-5 text-slate-600">Leave blank to return to the participant’s default first name and last initial.</p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <Button onClick={() => setEditingNameEnrollment(null)} disabled={savingName} variant="secondary" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:border-purple-600 disabled:opacity-60">Cancel</Button>
              <Button onClick={saveLeaderboardName} disabled={savingName} size="sm">{savingName ? 'Saving…' : 'Save display name'}</Button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
