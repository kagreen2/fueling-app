import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

// Admin-generated recovery links use token_hash instead of a browser-bound PKCE
// verifier. Only recovery is accepted and the redirect is fixed, never supplied.
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get('token_hash')
  const type = request.nextUrl.searchParams.get('type')
  const failure = new URL('/login', request.nextUrl.origin)
  failure.searchParams.set('error', 'Your password reset link is invalid or expired. Please request a new one.')

  if (type !== 'recovery' || !tokenHash || tokenHash.length > 512) {
    return NextResponse.redirect(failure)
  }

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' })
    if (!error) {
      const response = NextResponse.redirect(new URL('/reset-password', request.nextUrl.origin))
      response.headers.set('Cache-Control', 'private, no-store')
      response.headers.set('Referrer-Policy', 'no-referrer')
      return response
    }
  } catch {
    // Never log credential-bearing request URLs or reset tokens.
  }

  const response = NextResponse.redirect(failure)
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}
