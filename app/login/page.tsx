'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button, Input, athleteFocusStyle } from '@/components/athlete-ui'
import { useOrganization } from '@/lib/organizations'
import AuthPageShell from '@/components/AuthPageShell'
import { Mail } from 'lucide-react'
import { AuthCaptcha, useAuthCaptcha } from '@/components/AuthCaptcha'

export default function LoginPage( ) {
  const router = useRouter()
  const supabase = createClient()
  const { org } = useOrganization()

  // Listen for auth state changes and mirror session to localStorage for PWA persistence
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        try {
          window.localStorage.setItem('fuel-different-auth', JSON.stringify({
            access_token: session.access_token,
            refresh_token: session.refresh_token,
          }))
        } catch {}
      } else if (event === 'SIGNED_OUT') {
        window.localStorage.removeItem('fuel-different-auth')
      }
    })
    return () => subscription.unsubscribe()
  }, [supabase])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const loginCaptcha = useAuthCaptcha()
  const recoveryCaptcha = useAuthCaptcha()

  // Check for error from auth callback (e.g., expired reset link)
  const searchParams = useSearchParams()
  useEffect(() => {
    const callbackError = searchParams.get('error')
    if (callbackError) {
      setError(callbackError === 'otp_expired' || callbackError.includes('expired')
        ? 'Your password reset link has expired. Please request a new one.'
        : callbackError)
    }
  }, [searchParams])

  // Forgot password state
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetLoading, setResetLoading] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [resetError, setResetError] = useState('')

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    setError('')

    try {
    const { data, error } = await loginCaptcha.runWithCaptcha(captchaToken => supabase.auth.signInWithPassword({
      email,
      password,
      ...(captchaToken ? { options: { captchaToken } } : {}),
    }))

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    // Mirror session to localStorage for PWA homescreen persistence
    if (data.session) {
      try {
        window.localStorage.setItem("fuel-different-auth", JSON.stringify({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        }))
      } catch {}
    }

    const fuel42Token = searchParams.get('token')
    const isFuel42Setup = searchParams.get('challenge') === 'fuel42' && Boolean(fuel42Token)

    // A secure FUEL 42 setup link always takes priority over normal role routing.
    if (isFuel42Setup) {
      const claim = await fetch('/api/challenges/fuel42/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
        },
        body: JSON.stringify({ token: fuel42Token }),
      })
      const claimResult = await claim.json()
      if (!claim.ok) {
        setError(claimResult.error || 'Unable to activate your FUEL 42 access.')
        setLoading(false)
        return
      }
      localStorage.setItem('fuel_user_type', 'member')
      router.push(claimResult.next || '/athlete/onboarding')
      return
    }

    // Route based on role AND subscription status
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single()

    if (!profile) {
      setError('Unable to load your profile. Please try again or contact support.')
      setLoading(false)
      return
    }

    if (profile.role === 'coach') {
      router.push('/coach/dashboard')
    } else if (profile.role === 'admin' || profile.role === 'super_admin') {
      router.push('/admin')
    } else {
      // Challenge access is verified from the private enrollment record, not from URL parameters or the profile date alone.
      const hasChallengeAccess = profile.challenge_access_until && new Date(profile.challenge_access_until).getTime() >= Date.now()
      if (hasChallengeAccess) {
        const statusResponse = await fetch('/api/challenges/fuel42/status', {
          cache: 'no-store',
          headers: data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : undefined,
        })
        const challengeStatus = await statusResponse.json()
        if (statusResponse.ok && challengeStatus.eligible) {
          if (challengeStatus.needsBaseOnboarding) router.push('/athlete/onboarding')
          else if (challengeStatus.needsChallengeIntake) router.push('/athlete/challenge/intake')
          else router.push('/athlete/dashboard')
          return
        }
      }

      if (profile.subscription_status !== 'active') {
        router.push('/athlete/payment-required')
      } else {
        const { data: athleteProfile } = await supabase
          .from('athletes')
          .select('onboarding_complete')
          .eq('profile_id', data.user.id)
          .maybeSingle()
        router.push(athleteProfile?.onboarding_complete ? '/athlete/dashboard' : '/athlete/onboarding')
      }
    }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const setupToken = searchParams.get('token')
  const setupEmail = searchParams.get('email')
  const signupHref = searchParams.get('challenge') === 'fuel42' && setupToken
    ? `/signup?challenge=fuel42&token=${encodeURIComponent(setupToken)}${setupEmail ? `&email=${encodeURIComponent(setupEmail)}` : ''}`
    : '/signup'

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault()
    if (resetLoading) return
    setResetLoading(true)
    setResetError('')

    try {
      const { error } = await recoveryCaptcha.runWithCaptcha(captchaToken => supabase.auth.resetPasswordForEmail(resetEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        ...(captchaToken ? { captchaToken } : {}),
      }))

      if (error) {
        setResetError(error.message)
      } else {
        setResetSent(true)
      }
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to send a reset link. Please try again.')
    } finally {
      setResetLoading(false)
    }
  }

  return (
    <AuthPageShell
      title="Welcome Back"
      subtitle={<>Sign in to your {org.name} account</>}
      footer={
        <div className="space-y-1 text-center text-sm text-slate-600">
          <p>
            New athlete?{' '}
            <Link href={signupHref} className={`inline-flex min-h-11 items-center font-bold text-purple-600 hover:text-purple-700 ${athleteFocusStyle}`}>
              Create account
            </Link>
          </p>
          <Link href="/" className={`flex min-h-11 items-center justify-center rounded-lg hover:text-purple-600 ${athleteFocusStyle}`}>
            Back to home
          </Link>
          <a
            href={`mailto:${org.contact_email || 'kelly@crossfitironflag.com'}?subject=${org.name} — Login Help`}
            className={`flex min-h-11 items-center justify-center rounded-lg hover:text-purple-600 ${athleteFocusStyle}`}
          >
            Need help? Contact support
          </a>
        </div>
      }
    >
      {showForgotPassword ? (
        <>
          {resetSent ? (
            <div role="status" className="rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-sm sm:p-8">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
                <Mail aria-hidden="true" className="h-7 w-7" />
              </div>
              <h2 className="mb-2 text-2xl font-extrabold tracking-tight text-slate-950">Check Your Email</h2>
              <p className="mb-6 text-sm leading-relaxed text-slate-600">
                We sent a password reset link to <span className="break-words font-semibold text-slate-950">{resetEmail}</span>
              </p>
              <button
                onClick={() => { setShowForgotPassword(false); setResetSent(false); setResetError('') }}
                className={`min-h-11 rounded-lg px-3 text-sm font-bold text-purple-600 transition-colors hover:text-purple-700 ${athleteFocusStyle}`}
              >
                Back to sign in
              </button>
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
              <h2 className="mb-2 text-2xl font-extrabold tracking-tight text-slate-950">Reset Password</h2>
              <p className="mb-6 text-sm leading-relaxed text-slate-600">Enter your email and we&apos;ll send you a reset link.</p>
              <form onSubmit={handleForgotPassword} className="flex flex-col gap-5">
                <div>
                  <label htmlFor="login-reset-email" className="mb-2 block text-sm font-bold text-slate-950">Email</label>
                  <Input
                    id="login-reset-email"
                    type="email"
                    value={resetEmail}
                    onChange={e => setResetEmail(e.target.value)}
                    autoComplete="email"
                    maxLength={254}
                    required
                    placeholder="you@example.com"
                  />
                </div>

                {resetError && (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-800">
                    {resetError}
                  </div>
                )}

                <AuthCaptcha captcha={recoveryCaptcha} appearance="light" />

                <Button
                  type="submit"
                  disabled={resetLoading || (recoveryCaptcha.enabled && !recoveryCaptcha.ready)}
                  className="w-full py-3.5 text-base"
                >
                  {resetLoading ? 'Sending...' : 'Send Reset Link'}
                </Button>

                <button
                  type="button"
                  disabled={resetLoading}
                  onClick={() => { recoveryCaptcha.reset(); setShowForgotPassword(false); setResetError('') }}
                  className={`min-h-11 rounded-lg text-sm font-bold text-purple-600 transition-colors hover:text-purple-700 disabled:opacity-50 ${athleteFocusStyle}`}
                >
                  Back to sign in
                </button>
              </form>
            </div>
          )}
        </>
      ) : (
        <>
          <form onSubmit={handleLogin} className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
            <div>
              <label htmlFor="login-email" className="mb-2 block text-sm font-bold text-slate-950">Email</label>
              <Input
                id="login-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
                maxLength={254}
                required
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-2 block text-sm font-bold text-slate-950">Password</label>
              <Input
                id="login-password"
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                placeholder="••••••••"
              />
            </div>

            <div className="-my-2 flex justify-end">
              <button
                type="button"
                disabled={loading}
                onClick={() => { loginCaptcha.reset(); setShowForgotPassword(true); setResetEmail(email); setError('') }}
                className={`min-h-11 rounded-lg px-1 text-sm font-bold text-purple-600 transition-colors hover:text-purple-700 disabled:opacity-50 ${athleteFocusStyle}`}
              >
                Forgot password?
              </button>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-800">
                {error}
              </div>
            )}

            <AuthCaptcha captcha={loginCaptcha} appearance="light" />

            <Button
              type="submit"
              disabled={loading || (loginCaptcha.enabled && !loginCaptcha.ready)}
              className="mt-1 w-full py-3.5 text-base"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>
        </>
      )}
    </AuthPageShell>
  )
}
