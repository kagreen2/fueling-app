import assert from 'node:assert/strict'
import {
  buildStaffRecoveryUrl,
  buildStaffResetEmail,
  canRequestStaffPasswordReset,
  escapeResetEmailHtml,
  getStaffResetAppOrigin,
  getStaffResetIdempotencyKey,
  hasStaffPasswordResetRole,
  parseStaffPasswordResetRequest,
} from '../lib/auth/staff-password-reset.ts'

// All tests are pure and offline: no account changes, token generation, or email delivery.
const requesterId = 'd94aa19f-e125-42ac-9c3e-a625c49d0d64'
const targetId = '2b8f94b7-1f31-44d7-b592-757ab5ad48aa'
assert.equal(parseStaffPasswordResetRequest({ profileId: targetId }), targetId)
assert.equal(parseStaffPasswordResetRequest({ profileId: targetId.toUpperCase() }), targetId)
for (const body of [
  null, [], targetId, {}, { profileId: 42 }, { profileId: ` ${targetId}` },
  { profileId: 'not-a-uuid' }, { profileId: '00000000-0000-0000-0000-000000000000' },
  { profileId: targetId, email: 'attacker@example.test' },
  { profileId: targetId, redirectTo: 'https://attacker.example.test' },
]) {
  assert.equal(parseStaffPasswordResetRequest(body), null)
}

for (const role of ['athlete', 'user', 'anonymous', '', 'Coach']) {
  assert.equal(hasStaffPasswordResetRole(role), false)
  assert.equal(canRequestStaffPasswordReset(role, 'athlete', true), false)
}
for (const role of ['admin', 'super_admin']) {
  assert.equal(hasStaffPasswordResetRole(role), true)
  for (const targetRole of ['athlete', 'coach', 'admin', 'super_admin']) {
    assert.equal(canRequestStaffPasswordReset(role, targetRole, false), true)
  }
}
assert.equal(hasStaffPasswordResetRole('coach'), true)
assert.equal(canRequestStaffPasswordReset('coach', 'athlete', true), true)
assert.equal(canRequestStaffPasswordReset('coach', 'athlete', false), false)
for (const targetRole of ['coach', 'admin', 'super_admin', '', 'user']) {
  assert.equal(canRequestStaffPasswordReset('coach', targetRole, true), false)
}

const productionOrigin = 'https://app.fueldifferent.app'
for (const invalidUrl of [
  undefined, '', 'not-a-url', 'javascript:alert(1)', '//attacker.example.test',
  'http://app.example.test', 'https://user:password@app.example.test',
  'https://app.example.test/redirect', 'https://app.example.test?redirect=attacker',
  'https://app.example.test/#attacker',
]) {
  assert.equal(getStaffResetAppOrigin(invalidUrl), productionOrigin)
}
assert.equal(getStaffResetAppOrigin('https://preview.example.test/'), 'https://preview.example.test')
const fakeToken = 'OFFLINE_FAKE_TOKEN<&"?=not-a-real-token'
const recoveryUrl = buildStaffRecoveryUrl(productionOrigin, fakeToken)
const parsedUrl = new URL(recoveryUrl)
assert.equal(parsedUrl.origin, productionOrigin)
assert.equal(parsedUrl.pathname, '/auth/confirm')
assert.equal(parsedUrl.searchParams.get('token_hash'), fakeToken)
assert.equal(parsedUrl.searchParams.get('type'), 'recovery')
assert.equal(parsedUrl.searchParams.get('next'), '/reset-password')
assert.equal(parsedUrl.searchParams.size, 3)
assert.equal(parsedUrl.hash, '')
assert.equal(escapeResetEmailHtml('&<>"\''), '&amp;&lt;&gt;&quot;&#39;')
const email = buildStaffResetEmail(recoveryUrl)
assert.ok(email.html.includes('Your coach/admin requested a password reset'))
assert.ok(email.html.includes('ignore this email'))
assert.ok(email.html.includes('&amp;type=recovery&amp;next='))
assert.ok(email.text.includes(recoveryUrl))
assert.ok(!email.html.includes(fakeToken))

const firstKey = getStaffResetIdempotencyKey(requesterId, targetId, 120_000)
assert.equal(firstKey, getStaffResetIdempotencyKey(requesterId.toUpperCase(), targetId.toUpperCase(), 179_999))
assert.notEqual(firstKey, getStaffResetIdempotencyKey(requesterId, targetId, 180_000))
assert.notEqual(firstKey, getStaffResetIdempotencyKey(targetId, targetId, 120_000))
assert.notEqual(firstKey, getStaffResetIdempotencyKey(requesterId, requesterId, 120_000))
console.log('Staff password reset offline guardrails passed.')
