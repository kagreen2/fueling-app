'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import AuthPageShell from '@/components/AuthPageShell'
import { Button, Input, athleteFocusStyle } from '@/components/athlete-ui'
import { Check } from 'lucide-react'

export default function ResetPasswordPage() {
  const supabase = createClient()
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [sessionReady, setSessionReady] = useState(false)

  useEffect(() => {
    // Supabase automatically handles the token exchange from the URL hash
    // We just need to wait for the session to be established
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        setSessionReady(true)
      }
    })

    // Also check if session already exists (in case event fired before listener attached)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setSessionReady(true)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (password.length < 6) {
      setError('Password must be at least 6 characters')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setLoading(true)

    const { error } = await supabase.auth.updateUser({
      password: password,
    })

    if (error) {
      setError(error.message)
    } else {
      setSuccess(true)
      // The password update has completed successfully; no cosmetic pause is needed.
      router.push('/login')
    }
    setLoading(false)
  }

  return (
    <AuthPageShell
      title={success ? 'Password Updated!' : !sessionReady ? 'Verifying Reset Link' : 'Set New Password'}
      subtitle={success ? 'Your password has been successfully reset. Redirecting to login...' : !sessionReady ? 'Please wait while we verify your reset link...' : 'Enter your new password below.'}
      footer={
        <button
          onClick={() => router.push('/login')}
          className={`min-h-11 rounded-lg px-3 text-sm font-bold text-purple-600 transition-colors hover:text-purple-700 ${athleteFocusStyle}`}
        >
          ← Back to Login
        </button>
      }
    >
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        {success ? (
          <div role="status" className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#AAFF00]/20 text-slate-950">
              <Check aria-hidden="true" className="h-8 w-8" />
            </div>
            <p className="sr-only">Your password has been successfully reset. Redirecting to login...</p>
          </div>
        ) : !sessionReady ? (
          <div role="status" className="text-center">
            <div aria-hidden="true" className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-purple-600 border-t-transparent motion-reduce:animate-none" />
            <p className="sr-only">Please wait while we verify your reset link...</p>
            <p className="text-xs leading-relaxed text-slate-600">If this takes more than 10 seconds, your link may have expired. Please request a new one from the login page.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="reset-new-password" className="mb-2 block text-sm font-bold text-slate-950">New Password</label>
              <Input
                id="reset-new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter new password"
                required
                minLength={6}
              />
            </div>

            <div>
              <label htmlFor="reset-confirm-password" className="mb-2 block text-sm font-bold text-slate-950">Confirm Password</label>
              <Input
                id="reset-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                required
                minLength={6}
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-800">{error}</p>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 text-base"
            >
              {loading ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        )}
      </div>
    </AuthPageShell>
  )
}
