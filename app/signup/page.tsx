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
import { SIGNUP_NAME_MAX_LENGTH, validateSignupInput } from '@/lib/auth/signup-validation.mjs'

export default function SignupPage( ) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const { org } = useOrganization()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [confirmationEmail, setConfirmationEmail] = useState('')
  const [website, setWebsite] = useState('')
  const captcha = useAuthCaptcha()

  const [agreedToTerms, setAgreedToTerms] = useState(false)

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    inviteCode: '',
    role: 'athlete' as 'athlete' | 'member' | 'coach',
  })

  const fuel42Token = searchParams.get('token')
  const isFuel42Setup = searchParams.get('challenge') === 'fuel42' && Boolean(fuel42Token)
  const loginHref = isFuel42Setup && fuel42Token
    ? `/login?challenge=fuel42&token=${encodeURIComponent(fuel42Token)}`
    : '/login'

  // Pre-fill invite code and email from URL params (e.g., from coach invite or QR code scan)
  useEffect(() => {
    const invite = searchParams.get('invite')
    const email = searchParams.get('email')
    if (invite || email || isFuel42Setup) {
      setForm(prev => ({
        ...prev,
        ...(invite ? { inviteCode: invite.toUpperCase(), role: 'athlete' as const } : {}),
        ...(email ? { email: email.toLowerCase() } : {}),
        ...(isFuel42Setup ? { role: 'member' as const } : {}),
      }))
    }
  }, [searchParams, isFuel42Setup])

  function update(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  const isAthleteOrMember = form.role === 'athlete' || form.role === 'member'

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault()
    if (loading || confirmationEmail) return
    setError('')

    const nameValidation = validateSignupInput({ fullName: form.fullName, website })
    if (!nameValidation.valid) {
      setError(nameValidation.error)
      return
    }
    const fullName = nameValidation.name

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match')
      return
    }

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    if (!agreedToTerms) {
      setError('You must agree to the Terms of Service and Privacy Policy')
      return
    }

    setLoading(true)

    try {
      const { data, error: signUpError } = await captcha.runWithCaptcha(captchaToken => supabase.auth.signUp({
        email: form.email,
        password: form.password,
        options: {
          data: { full_name: fullName, signup_role: form.role === 'coach' ? 'coach' : 'athlete' },
          ...(captchaToken ? { captchaToken } : {}),
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(loginHref)}`,
        }
      }))

      if (signUpError) {
        setError(signUpError.message)
        setLoading(false)
        return
      }

      if (data.user) {
        if (!data.session) {
          // Email confirmation has not authenticated this browser. Do not run
          // RLS profile writes, claim access, or start checkout without a session.
          // Retain the existing onboarding hints and the secure setup login link.
          try {
            if (form.inviteCode.trim()) {
              localStorage.setItem('fuel_invite_code', form.inviteCode.trim().toUpperCase())
            }
            localStorage.setItem('fuel_user_type', isFuel42Setup ? 'member' : form.role)
          } catch {}
          setConfirmationEmail(form.email)
          return
        }

        // Mirror session to localStorage for PWA homescreen persistence
        if (data.session) {
          try {
            window.localStorage.setItem('fuel-different-auth', JSON.stringify({
              access_token: data.session.access_token,
              refresh_token: data.session.refresh_token,
            }))
          } catch {}
        }

        // Wait for profile to be created by trigger
        let profileExists = false
        let attempts = 0

        while (!profileExists && attempts < 10) {
          await new Promise(resolve => setTimeout(resolve, 500))
          const { data: profile } = await supabase
            .from('profiles')
            .select('id')
            .eq('id', data.user.id)
            .single()
          if (profile) profileExists = true
          attempts++
        }

        // For both athlete and member roles, store as 'athlete' in profiles
        // The user_type distinction is stored in the athletes table during onboarding
        const profileRole = form.role === 'coach' ? 'coach' : 'athlete'

        if (!profileExists) {
          await supabase.from('profiles').insert({
            id: data.user.id,
            full_name: fullName,
            email: form.email,
            role: profileRole,
            subscription_status: isAthleteOrMember ? 'unpaid' : null,
          })
        } else {
          await supabase.from('profiles').update({
            role: profileRole,
            full_name: fullName,
            subscription_status: isAthleteOrMember ? 'unpaid' : null,
          }).eq('id', data.user.id)
        }

        if (isFuel42Setup && fuel42Token) {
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

        if (form.role === 'coach') {
          router.push('/coach/dashboard')
          return
        } else {
          if (form.inviteCode.trim()) {
            localStorage.setItem('fuel_invite_code', form.inviteCode.trim().toUpperCase())
          }

          // Store user type selection so onboarding can pre-fill it
          localStorage.setItem('fuel_user_type', form.role)

          const res = await fetch('/api/billing/athlete-checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: data.user.id,
              email: form.email,
              fullName,
            }),
          })

          const checkout = await res.json()

          if (checkout.url) {
            window.location.href = checkout.url
          } else {
            setError(checkout.error || 'Failed to create checkout session. Please try again.')
            setLoading(false)
          }
          return
        }
      }
      setError('Unable to create your account. Please try again or contact support.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthPageShell
      title={<>Join {org.name}</>}
      subtitle="Performance fueling for serious athletes & fitness enthusiasts"
      wide
      footer={
        <div className="space-y-1 text-center text-sm text-slate-600">
          <p>
            Already have an account?{' '}
            <Link href={loginHref} className={`inline-flex min-h-11 items-center font-bold text-purple-600 hover:text-purple-700 ${athleteFocusStyle}`}>
              Sign in
            </Link>
          </p>
          <Link href="/" className={`flex min-h-11 items-center justify-center rounded-lg hover:text-purple-600 ${athleteFocusStyle}`}>
            Back to home
          </Link>
          <a
            href={`mailto:${org.contact_email || 'kelly@crossfitironflag.com'}?subject=${org.name} — Signup Help`}
            className={`flex min-h-11 items-center justify-center rounded-lg hover:text-purple-600 ${athleteFocusStyle}`}
          >
            Need help? Contact support
          </a>
        </div>
      }
    >
      {confirmationEmail ? (
        <div role="status" className="rounded-3xl border border-slate-200 bg-white p-5 text-center shadow-sm sm:p-8">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
            <Mail aria-hidden="true" className="h-7 w-7" />
          </div>
          <h2 className="mb-2 text-2xl font-extrabold tracking-tight text-slate-950">Confirm your email</h2>
          <p className="mb-6 text-sm leading-relaxed text-slate-600">
            Check <span className="break-words font-semibold text-slate-950">{confirmationEmail}</span> for a confirmation link.
            Confirm your email, then sign in to continue {isFuel42Setup ? 'your FUEL 42 setup' : 'your account setup'}.
            No payment has been started.
          </p>
          <Link href={loginHref} className={`inline-flex min-h-11 items-center rounded-lg px-3 font-bold text-purple-600 underline underline-offset-4 hover:text-purple-700 ${athleteFocusStyle}`}>
            {isFuel42Setup ? 'Continue to FUEL 42 sign in' : 'Continue to sign in'}
          </Link>
        </div>
      ) : (
        <>
          {/* Standard role selection stays available for regular sign-up but is hidden for a secure FUEL 42 setup link. */}
          <div className={`${isFuel42Setup ? 'hidden ' : ''}mb-5 grid grid-cols-1 gap-3 min-[390px]:grid-cols-3`}>
            <button
              type="button"
              onClick={() => setForm(prev => ({ ...prev, role: 'athlete' }))}
              aria-pressed={form.role === 'athlete'}
              className={`min-h-11 min-w-0 rounded-2xl border-2 px-3 py-4 text-center transition-colors ${athleteFocusStyle} ${
                form.role === 'athlete'
                  ? 'border-purple-600 bg-purple-50 text-purple-600 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-950 hover:border-purple-300'
              }`}
            >
              <div className="text-sm font-extrabold">Athlete</div>
              <div className="mt-1 text-xs leading-relaxed text-slate-600">Sport-specific nutrition</div>
            </button>
            <button
              type="button"
              onClick={() => setForm(prev => ({ ...prev, role: 'member' }))}
              aria-pressed={form.role === 'member'}
              className={`min-h-11 min-w-0 rounded-2xl border-2 px-3 py-4 text-center transition-colors ${athleteFocusStyle} ${
                form.role === 'member'
                  ? 'border-purple-600 bg-purple-50 text-purple-600 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-950 hover:border-purple-300'
              }`}
            >
              <div className="text-sm font-extrabold">General Fitness</div>
              <div className="mt-1 text-xs leading-relaxed text-slate-600">Personalized coaching</div>
            </button>
            <button
              type="button"
              onClick={() => setForm(prev => ({ ...prev, role: 'coach', inviteCode: '' }))}
              aria-pressed={form.role === 'coach'}
              className={`min-h-11 min-w-0 rounded-2xl border-2 px-3 py-4 text-center transition-colors ${athleteFocusStyle} ${
                form.role === 'coach'
                  ? 'border-purple-600 bg-purple-50 text-purple-600 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-950 hover:border-purple-300'
              }`}
            >
              <div className="text-sm font-extrabold">Coach</div>
              <div className="mt-1 text-xs leading-relaxed text-slate-600">Monitor your team</div>
            </button>
          </div>

          <form onSubmit={handleSignup} className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
            <div hidden aria-hidden="true">
              <label htmlFor="signup-website">Website</label>
              <input
                id="signup-website"
                name="website"
                type="text"
                value={website}
                onChange={e => setWebsite(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
              />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="signup-full-name" className="mb-2 block text-sm font-bold text-slate-950">Full Name</label>
                <Input
                  id="signup-full-name"
                  type="text"
                  value={form.fullName}
                  onChange={e => update('fullName', e.target.value)}
                  maxLength={SIGNUP_NAME_MAX_LENGTH}
                  autoComplete="name"
                  required
                  placeholder="First Last"
                />
              </div>

              <div>
                <label htmlFor="signup-email" className="mb-2 block text-sm font-bold text-slate-950">Email</label>
                <Input
                  id="signup-email"
                  type="email"
                  value={form.email}
                  onChange={e => update('email', e.target.value)}
                  autoComplete="email"
                  maxLength={254}
                  required
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label htmlFor="signup-password" className="mb-2 block text-sm font-bold text-slate-950">Password</label>
                <Input
                  id="signup-password"
                  type="password"
                  value={form.password}
                  onChange={e => update('password', e.target.value)}
                  autoComplete="new-password"
                  required
                  placeholder="Min 8 characters"
                />
              </div>

              <div>
                <label htmlFor="signup-confirm-password" className="mb-2 block text-sm font-bold text-slate-950">Confirm Password</label>
                <Input
                  id="signup-confirm-password"
                  type="password"
                  value={form.confirmPassword}
                  onChange={e => update('confirmPassword', e.target.value)}
                  autoComplete="new-password"
                  required
                  placeholder="Confirm your password"
                />
              </div>
            </div>

            {!isFuel42Setup && isAthleteOrMember && (
              <div>
                <label htmlFor="signup-invite-code" className="mb-2 block text-sm font-bold text-slate-950">
                  Team Invite Code <span className="font-normal text-slate-600">(from your coach)</span>
                </label>
                <Input
                  id="signup-invite-code"
                  type="text"
                  value={form.inviteCode}
                  onChange={e => update('inviteCode', e.target.value.toUpperCase())}
                  placeholder="e.g. RLXCZM"
                  className="font-mono uppercase tracking-widest"
                />
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  Don&apos;t have one? You can add it later during setup.
                </p>
              </div>
            )}

            {form.role === 'coach' && (
              <div className="rounded-xl border border-purple-200 bg-purple-50 px-4 py-3">
                <p className="text-sm leading-relaxed text-purple-800">
                  After signing up, you&apos;ll create your team and get an invite code to share with your athletes and members.
                </p>
              </div>
            )}

            {!isFuel42Setup && isAthleteOrMember && (
              <div className="rounded-xl border border-purple-200 bg-purple-50 px-4 py-3">
                <p className="text-sm leading-relaxed text-purple-800">
                  After creating your account, you&apos;ll be directed to complete payment ($25/month). Have a promo code? You can enter it at checkout.
                </p>
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-800">
                {error}
              </div>
            )}

            <AuthCaptcha captcha={captcha} appearance="light" />

            <Button
              type="submit"
              disabled={loading || (captcha.enabled && !captcha.ready)}
              className="mt-1 w-full px-4 py-3.5 text-base leading-snug"
            >
              {loading
                ? (isFuel42Setup ? 'Creating your FUEL 42 account...' : isAthleteOrMember ? 'Creating account & preparing checkout...' : 'Creating account...')
                : form.role === 'coach'
                ? 'Create Coach Account'
                : isFuel42Setup
                ? 'Create Account & Start FUEL 42 Setup'
                : 'Create Account & Continue to Payment'}
            </Button>

            <label htmlFor="signup-terms" className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg py-2">
              <input
                id="signup-terms"
                type="checkbox"
                checked={agreedToTerms}
                onChange={e => setAgreedToTerms(e.target.checked)}
                className={`mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-slate-300 bg-white accent-purple-600 ${athleteFocusStyle}`}
              />
              <span className="text-xs leading-relaxed text-slate-600">
                I agree to the{' '}
                <a href="/terms" target="_blank" className={`inline-flex min-h-11 items-center font-semibold text-purple-600 underline underline-offset-4 hover:text-purple-700 ${athleteFocusStyle}`}>Terms of Service</a>{' '}
                and{' '}
                <a href="/privacy" target="_blank" className={`inline-flex min-h-11 items-center font-semibold text-purple-600 underline underline-offset-4 hover:text-purple-700 ${athleteFocusStyle}`}>Privacy Policy</a>
              </span>
            </label>
          </form>
        </>
      )}
    </AuthPageShell>
  )
}
