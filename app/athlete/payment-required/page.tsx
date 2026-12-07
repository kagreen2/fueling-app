'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button, Card, athletePageStyle, athleteFocusStyle } from '@/components/athlete-ui'
import Link from 'next/link'
import LightningBolt from '@/components/ui/LightningBolt'

export default function PaymentRequiredPage( ) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [error, setError] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [userId, setUserId] = useState('')
  const [userName, setUserName] = useState('')

  const wasCanceled = searchParams.get('canceled') === 'true'

  useEffect(() => {
    async function checkUser() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/login')
        return
      }

      // Check if already paid or enrolled in a current challenge pass.
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (profile?.subscription_status === 'active') {
        const { data: athleteProfile } = await supabase
          .from('athletes')
          .select('onboarding_complete')
          .eq('profile_id', user.id)
          .maybeSingle()
        router.push(athleteProfile?.onboarding_complete ? '/athlete/dashboard' : '/athlete/onboarding?payment=success')
        return
      }

      const statusResponse = await fetch('/api/challenges/fuel42/status', { cache: 'no-store' })
      if (statusResponse.ok) {
        const challengeStatus = await statusResponse.json()
        if (challengeStatus.eligible) {
          if (challengeStatus.needsBaseOnboarding) router.push('/athlete/onboarding')
          else if (challengeStatus.needsChallengeIntake) router.push('/athlete/challenge/intake')
          else router.push('/athlete/dashboard')
          return
        }
      }

      setUserId(user.id)
      setUserEmail(user.email || '')
      setUserName(profile?.full_name || '')
      setCheckingAuth(false)
    }
    checkUser()
  }, [supabase, router])

  async function handleCheckout() {
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/billing/athlete-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          email: userEmail,
          fullName: userName,
        }),
      })

      const checkout = await res.json()

      if (checkout.url) {
        window.location.href = checkout.url
      } else {
        setError(checkout.error || 'Failed to create checkout session.')
        setLoading(false)
      }
    } catch (err) {
      setError('Something went wrong. Please try again.')
      setLoading(false)
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (checkingAuth) {
    return (
      <main style={athletePageStyle} className="flex min-h-screen items-center justify-center bg-[#f6f7fa] px-4 py-10 text-slate-950">
        <Card className="w-full max-w-md text-center">
          <div role="status" aria-live="polite" className="flex flex-col items-center gap-4">
            <span aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-purple-600 motion-reduce:animate-none" />
            <p className="text-lg font-bold text-slate-950">Checking account status...</p>
          </div>
        </Card>
      </main>
    )
  }

  return (
    <main style={athletePageStyle} className="min-h-screen bg-[#f6f7fa] px-4 pb-10 pt-4 text-slate-950 sm:px-6 sm:pb-16 sm:pt-6">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-200 pb-4 sm:mb-12">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-600/10">
              <LightningBolt className="h-8 w-5" />
            </span>
            <div>
              <p className="text-lg font-black tracking-tight text-purple-600">Fuel Different</p>
              <p className="text-sm font-semibold text-slate-700">Membership access</p>
            </div>
          </div>
          <Link href="/athlete/dashboard" className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-purple-600 hover:bg-purple-600/10 ${athleteFocusStyle}`}>
            <span aria-hidden="true">←</span> Back to dashboard
          </Link>
        </header>

        <div className="mb-7 max-w-3xl sm:mb-9">
          <h1 className="mb-4 text-[32px] font-black leading-[1.08] tracking-tight text-slate-950 sm:text-5xl">Complete Your Subscription</h1>
          {wasCanceled ? (
            <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-base font-medium leading-relaxed text-amber-800">
              Your payment was canceled. You can try again below.
            </p>
          ) : (
            <p className="text-base leading-relaxed text-slate-700 sm:text-lg">
              One more step — activate your account to start fueling your performance.
            </p>
          )}
        </div>

        <div className="grid min-w-0 items-start gap-5 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:gap-6">
          <section aria-labelledby="membership-plan-title" className="min-w-0">
            <Card className="p-5 sm:p-8">
              {/* Plan details */}
              <div className="mb-6">
                <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
                  <div className="min-w-0">
                    <h2 id="membership-plan-title" className="text-2xl font-extrabold tracking-tight text-slate-950">Fuel Different</h2>
                    <p className="mt-1 text-base text-slate-700">Monthly athlete plan</p>
                  </div>
                  <div>
                    <div className="text-5xl font-black leading-none tracking-tight text-purple-600">$25</div>
                    <div className="mt-2 text-sm font-semibold text-slate-700">/month</div>
                  </div>
                </div>

                <ul className="space-y-4 border-t border-slate-200 pt-6 text-base leading-relaxed text-slate-800">
                  <li className="flex items-start gap-3">
                    <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-50 text-sm font-bold text-green-800">✓</span>
                    <span>AI-powered meal photo analysis</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-50 text-sm font-bold text-green-800">✓</span>
                    <span>Personalized nutrition targets</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-50 text-sm font-bold text-green-800">✓</span>
                    <span>Daily wellness check-ins</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-50 text-sm font-bold text-green-800">✓</span>
                    <span>Progress tracking &amp; insights</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-50 text-sm font-bold text-green-800">✓</span>
                    <span>Coach accountability integration</span>
                  </li>
                </ul>
              </div>

              {/* Promo code note */}
              <div id="checkout-promo-note" className="mb-6 rounded-xl border border-purple-600/20 bg-purple-600/5 px-4 py-3">
                <p className="text-sm leading-relaxed text-slate-800">
                  <span className="font-bold text-purple-600">Have a promo code from your coach or club?</span> You can enter it on the next page at checkout.
                </p>
              </div>

              {error && (
                <div role="alert" className="mb-4 break-words rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium leading-relaxed text-red-800">
                  {error}
                </div>
              )}

              <Button
                onClick={handleCheckout}
                disabled={loading}
                aria-busy={loading}
                aria-describedby="checkout-promo-note checkout-payment-note"
                size="lg"
                className="whitespace-normal"
              >
                <span aria-live="polite">{loading ? 'Preparing checkout...' : 'Subscribe — $25/month'}</span>
              </Button>

              <p id="checkout-payment-note" className="mt-4 text-center text-sm leading-relaxed text-slate-700">
                Cancel anytime. Secure payment powered by Stripe.
              </p>
            </Card>
          </section>

          {/* Account and support */}
          <aside aria-labelledby="membership-account-title" className="min-w-0">
            <Card className="p-5 sm:p-6">
              <h2 id="membership-account-title" className="mb-4 text-xl font-extrabold tracking-tight text-slate-950">Your account</h2>
              <p className="text-sm leading-relaxed text-slate-700">
                Signed in as <span className="mt-1 block break-words font-bold text-slate-950 [overflow-wrap:anywhere]">{userEmail}</span>
              </p>
              <button
                onClick={handleSignOut}
                className={`mt-3 inline-flex min-h-11 items-center rounded-xl px-3 py-2 text-sm font-bold text-purple-600 transition-colors hover:bg-purple-600/10 ${athleteFocusStyle}`}
              >
                Sign out
              </button>
              <div className="mt-4 border-t border-slate-200 pt-4">
                <a
                  href="mailto:kelly@crossfitironflag.com?subject=Fuel Different — Payment Help"
                  className={`inline-flex min-h-11 items-center rounded-xl px-3 py-2 text-sm font-bold leading-relaxed text-purple-600 transition-colors hover:bg-purple-600/10 ${athleteFocusStyle}`}
                >
                  Having trouble? Contact support
                </a>
              </div>
            </Card>
          </aside>
        </div>
      </div>
    </main>
  )
}
