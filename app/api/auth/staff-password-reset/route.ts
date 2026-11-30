import { NextRequest, NextResponse } from 'next/server'
import { canStaffAccessAthlete, getAthleteForUser, getAuthenticatedContext } from '@/lib/resources/access'
import {
  buildStaffRecoveryUrl,
  buildStaffResetEmail,
  canRequestStaffPasswordReset,
  getStaffResetAppOrigin,
  getStaffResetIdempotencyKey,
  hasStaffPasswordResetRole,
  parseStaffPasswordResetRequest,
} from '@/lib/auth/staff-password-reset'

const RESPONSE_HEADERS = { 'Cache-Control': 'no-store' }
const ACCEPTED_MESSAGE = 'If the account is eligible, a password reset email has been requested.'

function accepted() {
  return NextResponse.json({ success: true, message: ACCEPTED_MESSAGE }, { headers: RESPONSE_HEADERS })
}

function failure(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: RESPONSE_HEADERS })
}

export async function POST(req: NextRequest) {
  try {
    // Verified cookie session + server-side role lookup; no public CAPTCHA bypass.
    const context = await getAuthenticatedContext()
    if (!context) return failure('Please sign in to request a password reset.', 401)
    const { user, profile, admin } = context
    if (!hasStaffPasswordResetRole(profile.role)) return failure('Staff access is required.', 403)
    if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return failure('Send a JSON request containing only profileId.', 400)
    }

    let body: unknown
    try {
      body = await req.json()
    } catch {
      return failure('Invalid password reset request.', 400)
    }
    const profileId = parseStaffPasswordResetRequest(body)
    if (!profileId) return failure('A valid profileId is required; no other fields are accepted.', 400)

    const { data: targetProfile, error: profileError } = await admin
      .from('profiles')
      .select('id, role')
      .eq('id', profileId)
      .maybeSingle()
    if (profileError) return failure('Unable to request a password reset. Please try again.', 503)
    // Same neutral response for missing, inaccessible, and ineligible targets; never return an email.
    if (!targetProfile) return accepted()

    let hasAthleteAccess = false
    if (profile.role === 'coach') {
      // An athlete row alone must not permit a coach to reset another staff member.
      if (targetProfile.role !== 'athlete') return accepted()
      const athlete = await getAthleteForUser(admin, profileId)
      if (!athlete) return accepted()
      hasAthleteAccess = await canStaffAccessAthlete(admin, profile, athlete.id)
    }
    if (!canRequestStaffPasswordReset(profile.role, targetProfile.role, hasAthleteAccess)) return accepted()

    // Auth is canonical: editable profiles.email must never control delivery.
    const { data: targetAuth, error: targetAuthError } = await admin.auth.admin.getUserById(profileId)
    if (targetAuthError) {
      if (targetAuthError.status === 404) return accepted()
      return failure('Unable to request a password reset. Please try again.', 503)
    }
    if (!targetAuth.user?.email || targetAuth.user.id !== profileId) return accepted()

    const resendKey = process.env.RESEND_API_KEY
    if (!resendKey) return failure('Password reset email is temporarily unavailable. Please try again later.', 503)
    const appOrigin = getStaffResetAppOrigin(process.env.NEXT_PUBLIC_APP_URL)
    const { data: link, error: linkError } = await admin.auth.admin.generateLink({
      type: 'recovery',
      email: targetAuth.user.email,
      options: { redirectTo: `${appOrigin}/reset-password` },
    })
    if (linkError || !link.properties?.hashed_token || link.user?.id !== profileId) {
      return failure('Unable to request a password reset. Please try again.', 503)
    }

    const email = buildStaffResetEmail(buildStaffRecoveryUrl(appOrigin, link.properties.hashed_token))
    // Resend's persisted idempotency protects duplicate deliveries in a fixed 60-second bucket.
    // It does NOT throttle generateLink, and new tokens can yield an idempotency conflict.
    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': getStaffResetIdempotencyKey(user.id, profileId),
      },
      body: JSON.stringify({
        from: 'Fuel Different <notifications@fueldifferent.app>',
        to: targetAuth.user.email,
        subject: 'Reset your Fuel Different password',
        ...email,
      }),
      signal: AbortSignal.timeout(15_000),
    })
    if (emailResponse.status === 409) {
      return failure('A reset was recently requested. Please wait a minute before trying again.', 429)
    }
    if (!emailResponse.ok) return failure('Unable to send the reset email. Please try again later.', 503)
    return accepted()
  } catch {
    // Never log SDK/provider objects, recovery links, tokens, or provider response bodies.
    return failure('Unable to request a password reset. Please try again later.', 503)
  }
}
