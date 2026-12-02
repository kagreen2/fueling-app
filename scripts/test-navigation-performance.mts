import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const source = fs.readFileSync(new URL('../app/athlete/layout.tsx', import.meta.url), 'utf8')
const ast = ts.createSourceFile('layout.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
let effectSource = ''
function visit(node: ts.Node) {
  if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect') effectSource = node.arguments[0].getText(ast)
  ts.forEachChild(node, visit)
}
visit(ast)
assert.ok(effectSource)
const compiled = ts.transpileModule(`exports.effect = ${effectSource}`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() }

function harness(profile: Record<string, any> | null, options: { payment?: boolean; returnedFromPayment?: boolean; noUser?: boolean; delayedUser?: boolean } = {}) {
  const state = { authorized: false, checking: true, restored: false }
  const routes: string[] = []
  const selects: string[] = []
  const intervals: Array<{ callback: () => Promise<void>; cleared: boolean }> = []
  let finishAuth!: (value: any) => void
  const delayed = new Promise(resolve => { finishAuth = resolve })
  const deps = {
    isPaymentPage: !!options.payment,
    isOnboardingWithPayment: !!options.returnedFromPayment,
    restorePwaSession: async () => { state.restored = true },
    supabase: {
      auth: { getUser: async () => options.delayedUser ? delayed : { data: { user: options.noUser ? null : { id: 'user-1' } } } },
      from: () => {
        const builder: any = {
          select: (columns: string) => { selects.push(columns); return builder },
          eq: () => builder,
          single: async () => ({ data: profile }),
        }
        return builder
      },
    },
    router: { push: (url: string) => routes.push(url) },
    setAuthorized: (value: boolean) => { state.authorized = value },
    setChecking: (value: boolean) => { state.checking = value },
    setInterval: (callback: () => Promise<void>) => { const interval = { callback, cleared: false }; intervals.push(interval); return interval },
    clearInterval: (interval: { cleared: boolean } | undefined) => { if (interval) interval.cleared = true },
    setTimeout: (callback: () => void) => { callback(); return 1 },
  }
  const exports: any = {}
  new Function('exports', ...Object.keys(deps), compiled)(exports, ...Object.values(deps))
  const cleanup = exports.effect() as () => void
  return { state, routes, selects, intervals, cleanup, finishAuth }
}

for (const [role, destination] of [['admin', '/admin'], ['super_admin', '/admin'], ['coach', '/coach/dashboard'], ['parent', '/login']]) {
  const h = harness({ role, subscription_status: 'active' })
  await flush()
  assert.deepEqual(h.routes, [destination])
  assert.equal(h.state.authorized, false)
  h.cleanup()
}
const active = harness({ role: 'athlete', subscription_status: 'active' })
await flush()
assert.equal(active.state.authorized, true)
assert.equal(active.state.checking, false)
assert.equal(active.state.restored, true, 'PWA restoration is retained before identity validation')
assert.deepEqual(active.selects, ['role, subscription_status, challenge_access_until'])
active.cleanup()
const unpaid = harness({ role: 'athlete', subscription_status: 'unpaid' })
await flush()
assert.deepEqual(unpaid.routes, ['/athlete/payment-required'])
assert.equal(unpaid.state.authorized, false)
unpaid.cleanup()
const challenge = harness({ role: 'athlete', subscription_status: 'unpaid', challenge_access_until: '2999-12-31T00:00:00Z' })
await flush()
assert.equal(challenge.state.authorized, true)
challenge.cleanup()
const expired = harness({ role: 'athlete', subscription_status: 'unpaid', challenge_access_until: '2000-01-01T00:00:00Z' })
await flush()
assert.deepEqual(expired.routes, ['/athlete/payment-required'])
expired.cleanup()
const payment = harness({ role: 'athlete', subscription_status: 'unpaid' }, { payment: true })
await flush()
assert.equal(payment.state.authorized, true)
payment.cleanup()
const callback = harness({ role: 'athlete', subscription_status: 'unpaid' }, { returnedFromPayment: true })
await flush()
assert.equal(callback.state.authorized, true, 'existing Stripe onboarding grace remains intact')
assert.equal(callback.intervals.length, 1)
callback.cleanup()
assert.equal(callback.intervals[0].cleared, true, 'payment polling stops on route change/unmount')
const abandoned = harness({ role: 'athlete', subscription_status: 'active' }, { delayedUser: true })
await flush()
abandoned.cleanup()
abandoned.finishAuth({ data: { user: { id: 'user-1' } } })
await flush()
assert.equal(abandoned.state.authorized, false, 'stale access response cannot authorize an unmounted route')
assert.equal(abandoned.selects.length, 0)
const signedOut = harness(null, { noUser: true })
await flush()
assert.deepEqual(signedOut.routes, ['/login'])
signedOut.cleanup()
for (const route of ['athlete', 'coach', 'admin']) {
  const loading = fs.readFileSync(new URL(`../app/${route}/loading.tsx`, import.meta.url), 'utf8')
  assert.ok(loading.includes('@/components/ui/RouteLoading'))
}
const loading = fs.readFileSync(new URL('../components/ui/RouteLoading.tsx', import.meta.url), 'utf8')
assert.ok(loading.includes('role="status"'))
assert.ok(loading.includes('aria-busy="true"'))
assert.ok(!loading.includes('supabase') && !loading.includes('fetch('), 'loading shells never prefetch private athlete records')
console.log('Navigation guardrails passed: protected roles, subscriptions, challenge expiry, PWA restore, Stripe return, polling cleanup and immediate route-loading feedback.')
