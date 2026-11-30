import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import {
  SIGNUP_NAME_MIN_LENGTH,
  SIGNUP_NAME_MAX_LENGTH,
  validateSignupName,
  validateSignupInput,
} from '../lib/auth/signup-validation.mjs'

let checks = 0
function accepted(input, normalized = input) {
  const result = validateSignupName(input)
  assert.equal(result.valid, true, `Expected legitimate name: ${JSON.stringify(input)}; ${result.error}`)
  assert.equal(result.name, normalized)
  assert.equal(result.error, '')
  checks++
}
function rejected(input) {
  const result = validateSignupName(input)
  assert.equal(result.valid, false, `Expected rejection: ${JSON.stringify(input)}`)
  assert.equal(result.name, '')
  assert.ok(result.error)
  checks++
}

assert.equal(SIGNUP_NAME_MIN_LENGTH, 2)
assert.equal(SIGNUP_NAME_MAX_LENGTH, 100)
for (const name of [
  'Kelly', 'Jared', 'Chris', 'Kelly Smith', 'Jared Johnson', 'Chris Jones',
  "O'Connor", 'O’Connor', 'OʼConnor', 'Anne-Marie', 'Jean‐Luc', 'Mary‑Jane',
  "'t Hooft", "'Abd al-Rahman",
  'J. R. Smith', 'J.R. Smith', 'St. John', 'Dr. Kelly', 'Smith Jr.',
  'José Álvarez', 'Élodie Dufour', 'François Dupont', 'Søren Kierkegaard', 'Łukasz Żółć',
  'İpek Yılmaz', 'Алексей Иванов', 'محمد علي', 'דניאל כהן',
  'आशा शर्मा', '李明', '山田 太郎', '김민수', 'สมชาย ใจดี', 'Αλέξανδρος Παπαδόπουλος',
]) accepted(name)
accepted('  Kelly   Smith  ', 'Kelly Smith')
accepted('Jose\u0301 A\u0301lvarez', 'José Álvarez')
accepted('\u00a0Kelly\u2003Smith\u00a0', 'Kelly Smith')
accepted('Li')
accepted('A'.repeat(100))

const exactAttack = '🎈70.000 TL ucretsiz bakaye! Kap bunu! https://bit.ly/4hvuEhs 🎈'
for (const name of [
  exactAttack,
  '70.000 TL ucretsiz bakaye Kap bunu https://bit.ly/4hvuEhs',
  '70.000 TL ucretsiz bakaye Kap bunu', 'Kelly https://bit.ly/4hvuEhs',
  'Kelly HTTP://example.com', 'Kelly hTtPs:example.com', 'Kelly www.example.com',
  'bit.ly', 'example.com', 'Kelly example.com', 'Kelly promo.ru', 'Kelly example.com.',
  'Kelly example.рф', 'Kelly salavat@ya.ru', '<script>alert</script>', '<b>Kelly</b>',
  'St.bit.ly', 'Dr.example.com', 'Kelly st.bit.ly',
  'Kelly🎈', 'Kelly 😀', 'Kelly 🇹🇷', 'Kelly\ufe0f', 'Kelly\u20e3',
  'Kelly 70000', 'Kelly ７００００', 'Kelly ٧٠٠٠٠', 'Kelly १२३',
  'Kelly\nSmith', 'Kelly\rSmith', 'Kelly\tSmith', '\nKelly', 'Kelly\u0000',
  'Kelly\u007f', 'Kelly\u0085', 'Kelly\u2028Smith', 'Kelly\u2029Smith',
  'Kelly\u202eSmith', 'Kelly\u202dSmith', 'Kelly\u2066Smith', 'Kelly\u2069Smith',
  'Kelly\u200bSmith', 'Kelly\u200fSmith', 'Kelly\ufeffSmith', 'Kelly\ud800',
  '', '   ', 'A', 'A'.repeat(101), '...', '--', "''", 'A.', '\u0301\u0301',
  null, undefined, 42, {},
]) rejected(name)

assert.equal(validateSignupInput({ fullName: 'Kelly', website: '' }).valid, true)
assert.equal(validateSignupInput({ fullName: 'Kelly' }).valid, true)
for (const website of ['https://spam.example', 'filled', ' ', '\t', null, 42]) {
  assert.equal(validateSignupInput({ fullName: 'Kelly', website }).valid, false)
  checks++
}
assert.equal(validateSignupInput({ fullName: exactAttack, website: '' }).valid, false)
console.log(`Name/honeypot validation: ${checks} cases passed.`)

// Exercise the actual hook without a browser, network, email or added test
// dependency. TypeScript is already a project devDependency. React/Turnstile are
// replaced only inside this isolated VM with tiny state and widget test doubles.
const require = createRequire(import.meta.url)
const ts = require('typescript')
const captchaSource = readFileSync(new URL('../components/AuthCaptcha.tsx', import.meta.url), 'utf8')
const compiled = ts.transpileModule(captchaSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
}).outputText

function captchaHarness(key) {
  let cursor = 0
  const slots = []
  let resetCount = 0
  let reloadCount = 0
  let expired = false
  const fakeReact = {
    useRef(initial) {
      const index = cursor++
      if (!(index in slots)) slots[index] = { current: initial }
      return slots[index]
    },
    useState(initial) {
      const index = cursor++
      if (!(index in slots)) slots[index] = initial
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value }]
    },
    useCallback: callback => callback,
  }
  const testModule = { exports: {} }
  vm.runInNewContext(compiled, {
    module: testModule, exports: testModule.exports,
    process: { env: { NEXT_PUBLIC_TURNSTILE_SITE_KEY: key } },
    window: { location: { reload: () => reloadCount++ } },
    require(name) {
      if (name === 'react') return fakeReact
      if (name === '@marsidev/react-turnstile') return { Turnstile: () => null }
      if (name === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null }
      throw new Error(`Unexpected import: ${name}`)
    },
  })
  function current() {
    cursor = 0
    return testModule.exports.useAuthCaptcha()
  }
  current().attachWidget({ reset: () => resetCount++, isExpired: () => expired })
  return {
    current, widget: testModule.exports.AuthCaptcha,
    get resets() { return resetCount },
    get reloads() { return reloadCount },
    setExpired(value) { expired = value },
  }
}

for (const key of ['', '   ', undefined]) {
  const harness = captchaHarness(key)
  assert.equal(harness.current().enabled, false)
  assert.equal(harness.widget({ captcha: harness.current() }), null)
  let token = 'not-called'
  assert.equal(await harness.current().runWithCaptcha(async value => { token = value; return 'ok' }), 'ok')
  assert.equal(token, undefined)
}

const harness = captchaHarness('public-test-key')
assert.equal(harness.current().enabled, true)
let requests = 0
const request = async token => { requests++; assert.equal(token, 'valid-token'); return 'ok' }
await assert.rejects(harness.current().runWithCaptcha(request), /complete the security check/)
assert.equal(requests, 0, 'Missing token must block before auth, independent of button/Enter behavior')
harness.current().onSuccess('valid-token')
assert.equal(harness.current().ready, true)
assert.equal(await harness.current().runWithCaptcha(request), 'ok')
assert.equal(requests, 1)
assert.equal(harness.resets, 1)
assert.equal(harness.current().ready, false)
await assert.rejects(harness.current().runWithCaptcha(request), /complete the security check/)
assert.equal(requests, 1, 'A consumed token cannot be reused')

harness.current().onSuccess('valid-token')
await assert.rejects(harness.current().runWithCaptcha(async () => { throw new Error('Auth/network failure') }), /Auth\/network failure/)
assert.equal(harness.resets, 2, 'Thrown request failure must also reset widget')
assert.equal(harness.current().ready, false)
harness.current().onSuccess('valid-token')
await harness.current().runWithCaptcha(async () => ({ error: { message: 'Rejected by Supabase' } }))
assert.equal(harness.resets, 3, 'Returned Supabase errors must also reset widget')
assert.equal(harness.current().ready, false)

for (const callback of ['onExpire', 'onError', 'onScriptError']) {
  harness.current().onSuccess('valid-token')
  harness.current()[callback]()
  assert.equal(harness.current().ready, false)
  assert.ok(harness.current().error)
  await assert.rejects(harness.current().runWithCaptcha(request), /complete the security check/)
}
harness.current().retry()
assert.equal(harness.reloads, 1, 'Script-load failure exposes an explicit page-reload retry')

const expiryHarness = captchaHarness('public-test-key')
expiryHarness.current().onSuccess('valid-token')
expiryHarness.setExpired(true)
await assert.rejects(expiryHarness.current().runWithCaptcha(request), /complete the security check/)
assert.equal(expiryHarness.current().ready, false)

const retryHarness = captchaHarness('public-test-key')
retryHarness.current().onSuccess('valid-token')
retryHarness.current().retry()
assert.equal(retryHarness.current().ready, false)
assert.equal(retryHarness.current().widgetKey, 1)
assert.equal(retryHarness.current().error, '')

const concurrent = captchaHarness('public-test-key')
concurrent.current().onSuccess('valid-token')
let release
const pending = concurrent.current().runWithCaptcha(() => new Promise(resolve => { release = resolve }))
await assert.rejects(concurrent.current().runWithCaptcha(request), /already in progress/)
concurrent.current().onSuccess('late-token')
assert.equal(concurrent.current().ready, false, 'Ignore late success during an auth request')
release('done')
assert.equal(await pending, 'done')
assert.equal(concurrent.resets, 1)
assert.equal(concurrent.current().ready, false)
console.log('CAPTCHA hook: disabled-key compatibility, token requirement, single-use, failures, expiry, retry and duplicate-submit checks passed.')

// Check wiring without invoking any Supabase methods or sending test emails.
const signup = readFileSync(new URL('../app/signup/page.tsx', import.meta.url), 'utf8')
const login = readFileSync(new URL('../app/login/page.tsx', import.meta.url), 'utf8')
assert.ok(signup.indexOf('validateSignupInput({') < signup.indexOf('supabase.auth.signUp('))
assert.ok(signup.includes('captcha.runWithCaptcha(captchaToken => supabase.auth.signUp('))
assert.ok(signup.includes("data: { full_name: fullName, signup_role: form.role === 'coach' ? 'coach' : 'athlete' }"))
assert.ok(signup.includes('full_name: fullName'))
assert.ok(signup.includes('fullName,'))
const confirmationStart = signup.indexOf('if (!data.session)')
const profileStart = signup.indexOf('// Wait for profile')
assert.ok(confirmationStart > 0 && confirmationStart < profileStart)
assert.ok(signup.slice(confirmationStart, profileStart).includes('setConfirmationEmail(form.email)'))
assert.ok(signup.slice(confirmationStart, profileStart).includes('return'))
assert.ok(signup.includes('<div hidden aria-hidden="true">'))
assert.ok(signup.includes('tabIndex={-1}') && signup.includes('autoComplete="off"'))
assert.ok(login.includes('loginCaptcha.runWithCaptcha(captchaToken => supabase.auth.signInWithPassword('))
assert.ok(login.includes('options: { captchaToken }'))
assert.ok(login.includes('recoveryCaptcha.runWithCaptcha(captchaToken => supabase.auth.resetPasswordForEmail('))
assert.ok(login.includes('...(captchaToken ? { captchaToken } : {})'))
console.log('Auth form wiring checks passed. No live signup, login, reset requests or browser tests were performed.')
