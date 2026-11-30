'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useOrganization, useOrgStyles } from '@/lib/organizations'
import OrgBrand from '@/components/OrgBrand'
import { AuthCaptcha, useAuthCaptcha } from '@/components/AuthCaptcha'

export default function LoginPage( ) {
  const router = useRouter()
  const supabase = createClient()
  const { org } = useOrganization()
  const styles = useOrgStyles()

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
    <main className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-900 to-slate-800 flex flex-col items-center justify-center p-6">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 rounded-full blur-3xl" style={{ backgroundColor: styles.colors.primary + '18' }} />
        <div className="absolute bottom-20 right-10 w-72 h-72 rounded-full blur-3xl" style={{ backgroundColor: styles.colors.primary + '18' }} />
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="mb-8 text-center">
          <div className="inline-block mb-4">
            <OrgBrand size="lg" showName={false} />
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-white mb-2">Welcome Back</h1>
          <p className="text-slate-400">Sign in to your {org.name} account</p>
        </div>

        {showForgotPassword ? (
          <>
            {resetSent ? (
              <div className="bg-slate-800/50 border border-slate-700 rounded-2xl p-6 sm:p-8 text-center">
                <div className="text-4xl mb-4">📧</div>
                <h2 className="text-xl font-bold text-white mb-2">Check Your Email</h2>
                <p className="text-slate-400 text-sm mb-6">
                  We sent a password reset link to <span className="text-white font-medium">{resetEmail}</span>
                </p>
                <button
                  onClick={() => { setShowForgotPassword(false); setResetSent(false); setResetError('') }}
                  style={styles.primaryText}
                  className="hover:opacity-80 text-sm font-medium transition-colors"
                >
                  Back to sign in
                </button>
              </div>
            ) : (
              <div className="bg-slate-800/50 border border-slate-700 rounded-2xl p-6 sm:p-8">
                <h2 className="text-xl font-bold text-white mb-2">Reset Password</h2>
                <p className="text-slate-400 text-sm mb-6">Enter your email and we&apos;ll send you a reset link.</p>
                <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
                  <div>
                    <label className="text-slate-300 text-sm font-medium mb-2 block">Email</label>
                    <Input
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
                    <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-xl">
                      {resetError}
                    </div>
                  )}

                  <AuthCaptcha captcha={recoveryCaptcha} />

                  <Button
                    type="submit"
                    disabled={resetLoading || (recoveryCaptcha.enabled && !recoveryCaptcha.ready)}
                    style={styles.primaryButton}
                    className="w-full disabled:opacity-50 text-white font-semibold py-3 rounded-xl text-lg transition-colors"
                  >
                    {resetLoading ? 'Sending...' : 'Send Reset Link'}
                  </Button>

                  <button
                    type="button"
                    disabled={resetLoading}
                    onClick={() => { recoveryCaptcha.reset(); setShowForgotPassword(false); setResetError('') }}
                    className="text-slate-400 hover:text-slate-300 text-sm transition-colors"
                  >
                    Back to sign in
                  </button>
                </form>
              </div>
            )}
          </>
        ) : (
          <>
            <form onSubmit={handleLogin} className="flex flex-col gap-4 bg-slate-800/50 border border-slate-700 rounded-2xl p-6 sm:p-8 backdrop-blur">

              <div>
                <label className="text-slate-300 text-sm font-medium mb-2 block">Email</label>
                <Input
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
                <label className="text-slate-300 text-sm font-medium mb-2 block">Password</label>
                <Input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => { loginCaptcha.reset(); setShowForgotPassword(true); setResetEmail(email); setError('') }}
                  style={styles.primaryText}
                  className="hover:opacity-80 text-sm font-medium transition-colors"
                >
                  Forgot password?
                </button>
              </div>

              {error && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-xl">
                  {error}
                </div>
              )}

              <AuthCaptcha captcha={loginCaptcha} />

              <Button
                type="submit"
                disabled={loading || (loginCaptcha.enabled && !loginCaptcha.ready)}
                style={styles.primaryButton}
                className="w-full disabled:opacity-50 text-white font-semibold py-3 rounded-xl text-lg transition-colors mt-2"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>

            </form>
          </>
        )}

        <div className="mt-8 text-center space-y-3">
          <p className="text-slate-400 text-sm">
            New athlete?{' '}
            <Link href={signupHref} style={styles.primaryText} className="hover:opacity-80 font-medium transition">
              Create account
            </Link>
          </p>
          <Link href="/" className="text-slate-500 text-sm hover:text-slate-400 transition block">
            Back to home
          </Link>
          <a
            href={`mailto:${org.contact_email || 'kelly@crossfitironflag.com'}?subject=${org.name} — Login Help`}
            className="text-slate-500 text-sm hover:text-slate-400 transition block mt-2"
          >
            Need help? Contact support
          </a>
        </div>
      </div>
    </main>
  )
}
