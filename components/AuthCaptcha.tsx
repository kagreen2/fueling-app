'use client'

import { useCallback, useRef, useState } from 'react'
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile'

// Only the public site key belongs in the browser. Supabase verifies tokens
// using the secret configured in its Auth settings, never a frontend secret.
const siteKey = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '').trim()
const verificationRequired = 'Please complete the security check before continuing.'

export function useAuthCaptcha() {
  const widgetRef = useRef<TurnstileInstance | null>(null)
  const tokenRef = useRef<string | undefined>(undefined)
  const requestInFlight = useRef(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [widgetKey, setWidgetKey] = useState(0)
  const [scriptFailed, setScriptFailed] = useState(false)

  const attachWidget = useCallback((instance: TurnstileInstance | null) => {
    widgetRef.current = instance
  }, [])

  const clearToken = useCallback((message = '') => {
    tokenRef.current = undefined
    setReady(false)
    setError(message)
  }, [])

  const reset = useCallback(() => {
    clearToken()
    widgetRef.current?.reset()
  }, [clearToken])

  const retry = useCallback(() => {
    clearToken()
    if (scriptFailed) {
      // Reload only on explicit user action when the external script failed.
      // A widget reset cannot repair a blocked/failed script download.
      window.location.reload()
      return
    }
    setWidgetKey(key => key + 1)
  }, [clearToken, scriptFailed])

  const onSuccess = useCallback((token: string) => {
    // Ignore late callbacks from a challenge whose request is still running.
    if (requestInFlight.current) return
    tokenRef.current = token
    setReady(Boolean(token))
    setError('')
  }, [])

  const onExpire = useCallback(() => {
    clearToken('Your security check expired. Please retry the check before continuing.')
  }, [clearToken])

  const onError = useCallback(() => {
    clearToken('The security check failed. Please retry; if it keeps failing, check your connection or contact support.')
  }, [clearToken])

  const onScriptError = useCallback(() => {
    setScriptFailed(true)
    clearToken('The security check could not load. Check your connection or content blocker, then retry to reload this page.')
  }, [clearToken])

  const runWithCaptcha = useCallback(async <T,>(request: (captchaToken: string | undefined) => Promise<T>): Promise<T> => {
    if (requestInFlight.current) throw new Error('A request is already in progress. Please wait.')
    const captchaToken = tokenRef.current
    if (siteKey && (!captchaToken || !widgetRef.current || widgetRef.current.isExpired())) {
      clearToken(verificationRequired)
      throw new Error(verificationRequired)
    }

    requestInFlight.current = true
    // Consume synchronously, so repeated submits (including Enter) cannot reuse it.
    clearToken()
    try {
      return await request(siteKey ? captchaToken : undefined)
    } finally {
      requestInFlight.current = false
      // Every attempted auth request consumes a token, including failed requests.
      reset()
    }
  }, [clearToken, reset])

  return {
    enabled: Boolean(siteKey), ready, error, attachWidget, widgetKey,
    onSuccess, onExpire, onError, onScriptError, reset, retry, runWithCaptcha,
  }
}

export function AuthCaptcha({ captcha: {
  enabled, widgetKey, attachWidget, onScriptError, onSuccess, onExpire, onError, error, retry,
}, appearance = 'dark' }: { captcha: ReturnType<typeof useAuthCaptcha>; appearance?: 'dark' | 'light' }) {
  if (!enabled) return null

  return (
    <div className="flex flex-col items-center gap-2">
      <Turnstile
        key={widgetKey}
        ref={attachWidget}
        siteKey={siteKey}
        options={{ theme: appearance, size: 'compact', refreshExpired: 'manual', retry: 'never', responseField: false }}
        scriptOptions={{ onError: onScriptError }}
        onSuccess={onSuccess}
        onExpire={onExpire}
        onError={onError}
        onTimeout={onExpire}
        onUnsupported={onError}
      />
      {error && <p role="alert" className={`${appearance === 'light' ? 'text-red-800' : 'text-red-400'} text-sm text-center`}>{error}</p>}
      <button type="button" onClick={retry} className={appearance === 'light' ? 'min-h-11 rounded-xl px-3 text-sm font-bold text-purple-600 underline underline-offset-4 hover:bg-purple-600/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-600 focus-visible:ring-offset-2 focus-visible:ring-offset-white' : 'text-slate-300 text-sm underline hover:text-white'}>
        Retry security check
      </button>
    </div>
  )
}
