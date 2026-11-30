const PRODUCTION_APP_ORIGIN = 'https://app.fueldifferent.app'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function parseStaffPasswordResetRequest(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const values = body as Record<string, unknown>
  // The caller supplies a profile ID only, never an email or redirect URL.
  if (Object.keys(values).length !== 1 || typeof values.profileId !== 'string') return null
  return UUID_PATTERN.test(values.profileId) ? values.profileId.toLowerCase() : null
}

export function hasStaffPasswordResetRole(role: string): boolean {
  return ['admin', 'super_admin', 'coach'].includes(role)
}

export function canRequestStaffPasswordReset(
  requesterRole: string,
  targetRole: string,
  hasAthleteAccess = false,
): boolean {
  if (['admin', 'super_admin'].includes(requesterRole)) return Boolean(targetRole)
  return requesterRole === 'coach' && targetRole === 'athlete' && hasAthleteAccess
}

export function getStaffResetAppOrigin(configuredUrl: string | undefined): string {
  if (!configuredUrl) return PRODUCTION_APP_ORIGIN
  try {
    const url = new URL(configuredUrl)
    // Trust only server configuration, never request Origin/Host. Require a clean HTTPS origin.
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
      return PRODUCTION_APP_ORIGIN
    }
    return url.origin
  } catch {
    return PRODUCTION_APP_ORIGIN
  }
}

export function buildStaffRecoveryUrl(appOrigin: string, hashedToken: string): string {
  const url = new URL('/auth/confirm', appOrigin)
  url.searchParams.set('token_hash', hashedToken)
  url.searchParams.set('type', 'recovery')
  url.searchParams.set('next', '/reset-password')
  return url.toString()
}

export function getStaffResetIdempotencyKey(requesterId: string, targetId: string, now = Date.now()): string {
  // Fixed 60-second buckets deduplicate Resend deliveries, not Supabase token generation.
  return `staff-password-reset/${requesterId.toLowerCase()}/${targetId.toLowerCase()}/${Math.floor(now / 60_000)}`
}

export function escapeResetEmailHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!)
}

export function buildStaffResetEmail(recoveryUrl: string): { html: string; text: string } {
  const message = 'Your coach/admin requested a password reset for your Fuel Different account.'
  const disclaimer = 'If you did not expect this request, ignore this email. Your password will not change unless you reset it.'
  return {
    html: `<p>${message}</p><p><a href="${escapeResetEmailHtml(recoveryUrl)}">Reset your password</a></p><p>${disclaimer}</p>`,
    text: `${message}\n\nReset your password: ${recoveryUrl}\n\n${disclaimer}`,
  }
}
