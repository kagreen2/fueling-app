'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  BarChart3, BookOpen, CalendarCheck, ChevronRight, Droplets, Home,
  Library, LogOut, MessageCircle, MoreHorizontal, Pill, Scale,
  Sparkles, Trophy, UserRound, Utensils, X, History, Bookmark,
  type LucideIcon,
} from 'lucide-react'
import LightningBolt from '@/components/ui/LightningBolt'
import { useOrganization } from '@/lib/organizations'

const focusStyle = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2'

type NavigationLink = { label: string; href: string; icon: LucideIcon }
const primaryLinks: NavigationLink[] = [
  { label: 'Home', href: '/athlete/dashboard', icon: Home },
  { label: 'Check-in', href: '/athlete/checkin', icon: CalendarCheck },
  { label: 'Food log', href: '/athlete/meals', icon: Utensils },
]
const extraLinks: NavigationLink[] = [
  { label: 'Hydration', href: '/athlete/hydration', icon: Droplets },
  { label: 'Fuel Journal', href: '/athlete/fuel-journal', icon: BookOpen },
  { label: 'Progress', href: '/athlete/progress', icon: BarChart3 },
  { label: 'Meal history', href: '/athlete/meals/history', icon: History },
  { label: 'Saved meals', href: '/athlete/meals/saved', icon: Bookmark },
  { label: 'AI meal assistant', href: '/athlete/meal-assistant', icon: Sparkles },
  { label: 'Supplements', href: '/athlete/supplements', icon: Pill },
  { label: 'Body comp', href: '/athlete/biometrics', icon: Scale },
  { label: 'Resources', href: '/athlete/resources', icon: Library },
  { label: 'FUEL42 / Team leaderboard', href: '/athlete/challenge', icon: Trophy },
  { label: 'Profile & settings', href: '/athlete/profile', icon: UserRound },
]

/** Reuses the canonical bolt and live organization context; no global theme changes. */
export function AthleteDashboardBrand({ compact = false }: { compact?: boolean }) {
  const { org, isDefault } = useOrganization()
  return (
    <Link href="/athlete/dashboard" aria-label={`${org.name} home`} className={`inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg ${focusStyle}`}>
      {org.logo_url ? (
        // Organization logos can be hosted on arbitrary domains, just as in OrgBrand.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={org.logo_url} alt="" className={`${compact ? 'h-8 w-8' : 'h-12 w-12'} shrink-0 object-contain`} />
      ) : (
        <span aria-hidden="true"><LightningBolt className={compact ? 'h-8 w-6' : 'h-12 w-8'} /></span>
      )}
      <span className="min-w-0">
        <span className={`block break-words font-black leading-tight tracking-tight text-slate-950 ${compact ? 'text-base sm:text-lg' : 'text-xl'}`}>{isDefault ? 'FUEL DIFFERENT' : org.name}</span>
        {!compact && <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.16em] text-slate-600">Athlete nutrition</span>}
      </span>
    </Link>
  )
}

/** Native showModal provides dialog semantics, inert background and a focus trap. */
export function DashboardDialog({ children, titleId, onClose, className = '' }: {
  children: ReactNode
  titleId: string
  onClose: () => void
  className?: string
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    dialog?.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog?.close()
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={event => { event.preventDefault(); onClose() }}
      className={`fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] overflow-y-auto overscroll-contain rounded-3xl border border-slate-200 bg-white p-0 text-slate-950 shadow-2xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-sm ${className || 'max-w-lg'}`}
    >
      {children}
    </dialog>
  )
}

interface NavigationProps {
  fullName: string | null
  unreadMessageCount: number
  coachAvailable: boolean
  onOpenChat: () => void
  onSignOut: () => Promise<void>
}

export default function AthleteDashboardNavigation({ fullName, unreadMessageCount, coachAvailable, onOpenChat, onSignOut }: NavigationProps) {
  const [showMore, setShowMore] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState(false)
  const unreadLabel = unreadMessageCount > 0 ? `, ${unreadMessageCount} unread messages` : ''
  const linkClass = `flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-100 ${focusStyle}`

  async function signOut() {
    setSigningOut(true)
    setSignOutError(false)
    try {
      await onSignOut()
    } catch {
      setSignOutError(true)
    } finally {
      setSigningOut(false)
    }
  }

  function messages() {
    setShowMore(false)
    onOpenChat()
  }

  function messageButton() {
    return (
      <button type="button" onClick={messages} aria-label={`Coach messages${unreadLabel}`} className={`w-full text-left ${linkClass}`}>
        <MessageCircle aria-hidden="true" className="h-5 w-5 shrink-0" />
        <span className="flex-1">Coach messages</span>
        {unreadMessageCount > 0 && <span aria-hidden="true" className="rounded-full bg-purple-600 px-2 py-0.5 text-xs font-bold text-white">{unreadMessageCount > 99 ? '99+' : unreadMessageCount}</span>}
      </button>
    )
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto border-r border-slate-200 bg-white px-4 py-7 lg:flex xl:w-64">
        <AthleteDashboardBrand />
        <nav aria-label="Athlete navigation" className="mt-8 space-y-1">
          {[...primaryLinks, ...extraLinks.slice(0, 3)].map(({ label, href, icon: Icon }) => (
            <Link key={href} href={href} aria-current={href === '/athlete/dashboard' ? 'page' : undefined} className={`${linkClass} ${href === '/athlete/dashboard' ? 'bg-purple-600/10 text-purple-600' : 'text-slate-700'}`}>
              <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />{label}
            </Link>
          ))}
          {messageButton()}
          <button type="button" onClick={() => setShowMore(true)} aria-haspopup="dialog" aria-expanded={showMore} className={`w-full text-left text-slate-700 ${linkClass}`}>
            <MoreHorizontal aria-hidden="true" className="h-5 w-5" />More
          </button>
        </nav>
        <div className="mt-auto pt-8">
          <Link href="/athlete/profile" className={`flex min-h-14 items-center gap-3 rounded-xl border-t border-slate-200 px-2 pt-4 ${focusStyle}`}>
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 font-semibold">{fullName?.charAt(0)?.toUpperCase() || <UserRound className="h-5 w-5" />}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{fullName || 'Your profile'}</span><span className="text-xs text-slate-600">Athlete</span></span>
            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500" />
          </Link>
        </div>
      </aside>

      <nav aria-label="Mobile athlete navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white/95 px-2 pt-1 backdrop-blur lg:hidden" style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}>
        {primaryLinks.map(({ label, href, icon: Icon }) => (
          <Link key={href} href={href} aria-current={href === '/athlete/dashboard' ? 'page' : undefined} className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium ${focusStyle} ${href === '/athlete/dashboard' ? 'text-purple-600' : 'text-slate-600'}`}>
            <Icon aria-hidden="true" className="h-5 w-5" />{label}
          </Link>
        ))}
        <button type="button" onClick={() => setShowMore(true)} aria-haspopup="dialog" aria-expanded={showMore} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium text-slate-600 ${focusStyle}`}>
          <span className="relative"><MoreHorizontal aria-hidden="true" className="h-5 w-5" />{unreadMessageCount > 0 && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-purple-600" />}</span>
          <span>More<span className="sr-only">{unreadLabel}</span></span>
        </button>
      </nav>

      {showMore && (
        <DashboardDialog titleId="dashboard-more-title" onClose={() => setShowMore(false)}>
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <h2 id="dashboard-more-title" className="text-xl font-bold">More</h2>
            <button type="button" onClick={() => setShowMore(false)} aria-label="Close More menu" className={`flex h-11 w-11 items-center justify-center rounded-full hover:bg-slate-100 ${focusStyle}`}><X aria-hidden="true" className="h-5 w-5" /></button>
          </div>
          <nav aria-label="More athlete features" className="space-y-1 p-4">
            {messageButton()}
            {!coachAvailable && <p className="px-3 pb-2 text-xs text-slate-600">Coach contact is not available yet. Check back soon.</p>}
            {extraLinks.map(({ label, href, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setShowMore(false)} className={`${linkClass} text-slate-700`}><Icon aria-hidden="true" className="h-5 w-5 shrink-0" />{label}</Link>
            ))}
            <div className="border-t border-slate-200 pt-2">
              <button type="button" onClick={signOut} disabled={signingOut} className={`w-full text-left text-slate-700 disabled:opacity-60 ${linkClass}`}><LogOut aria-hidden="true" className="h-5 w-5" />{signingOut ? 'Signing out…' : 'Sign out'}</button>
              {signOutError && <p role="alert" className="px-3 py-2 text-sm text-red-700">Could not sign out. Please try again.</p>}
            </div>
          </nav>
        </DashboardDialog>
      )}
    </>
  )
}
