import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { adminTabUrl, getAdminTab, prioritizeAdminAlerts, visibleAdminAlerts, type AdminAlert } from '../lib/admin-workspace.ts'

for (const tab of ['overview', 'teams', 'users', 'nutrition', 'billing', 'settings']) assert.equal(getAdminTab(tab), tab)
for (const value of [null, '', 'delete-users', '/coach/dashboard', '<script>']) assert.equal(getAdminTab(value), 'overview')
assert.equal(adminTabUrl('https://app.fueldifferent.app/admin?tab=users&source=test#notes', 'teams'), '/admin?tab=teams&source=test#notes')
assert.equal(adminTabUrl('/admin?tab=users', 'overview'), '/admin')
const alerts: AdminAlert[] = [
  { id: 'welcome', type: 'info', message: 'New member' },
  { id: 'payment_1', type: 'danger', message: 'Past due', tab: 'billing' },
  { id: 'review', type: 'warning', message: 'Review pending' },
  { id: 'payment_2', type: 'danger', message: 'Another payment', tab: 'billing' },
  { id: 'missed', type: 'warning', message: 'Missed check-in' },
  { id: 'assign', type: 'info', message: 'Assign coach' },
]
const prioritized = prioritizeAdminAlerts(alerts, new Set(['welcome', 'payment_1']))
assert.deepEqual(prioritized.map(a => a.id), ['payment_1', 'payment_2', 'review', 'missed', 'assign'])
assert.equal(alerts[0].id, 'welcome', 'priority calculation never mutates source alerts')
assert.deepEqual(visibleAdminAlerts(prioritized, false).map(a => a.id), ['payment_1', 'payment_2', 'review', 'missed'])
assert.deepEqual(visibleAdminAlerts(prioritized, true), prioritized)
assert.deepEqual(visibleAdminAlerts([], false), [])

const source = fs.readFileSync(new URL('../app/admin/page.tsx', import.meta.url), 'utf8')
const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
function namedFunction(name: string) {
  let text = ''
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) text = node.getText(ast)
    ts.forEachChild(node, visit)
  }
  visit(ast)
  assert.ok(text, `${name} exists in real dashboard`)
  return text
}
function gate() {
  let resolve!: (value: any) => void
  let reject!: (error: Error) => void
  const promise = new Promise<any>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() }
function harness(role: string | null = 'super_admin', authError = false) {
  const core = gate()
  const insights = gate()
  const state: Record<string, any> = { loading: true, profile: null }
  const calls: string[] = []
  const filters: unknown[][] = []
  const controllerRef = { current: null as AbortController | null }
  const deps: Record<string, any> = {
    activeLoad: controllerRef,
    activeIdentity: { current: null },
    AbortController,
    supabase: {
      auth: { getUser: async () => ({ data: { user: role === null ? null : { id: 'staff-1' } }, error: authError ? new Error('auth') : null }) },
      from(table: string) {
        assert.equal(table, 'profiles', 'parent validates identity before broad admin reads')
        const builder: any = {
          select: () => builder,
          eq: (...args: unknown[]) => { filters.push(args); return builder },
          abortSignal: () => builder,
          single: async () => ({ data: { id: 'staff-1', role, full_name: 'Test Admin' }, error: null }),
        }
        return builder
      },
    },
    router: { push: (path: string) => calls.push(path) },
    loadAdminCore: () => { calls.push('core'); return core.promise },
    loadAdminInsights: () => { calls.push('insights'); return insights.promise },
    console: { error: () => {} },
  }
  for (const key of ['LoadError', 'InsightsLoading', 'InsightsErrors', 'InsightsReady', 'CheckinsReady', 'Profile', 'NutritionRecs', 'MealLogs', 'Checkins', 'PendingSupplements', 'PastDueSubscriptions', 'AllowCoachAdjustments', 'Profiles', 'Teams', 'TeamMembers', 'Athletes', 'CoachAssignments', 'Loading']) {
    deps[`set${key}`] = (value: unknown) => { state[key[0].toLowerCase() + key.slice(1)] = value }
  }
  const compiled = ts.transpileModule(`${namedFunction('loadData')}\nexports.load = loadData`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText
  const exports: any = {}
  new Function('exports', ...Object.keys(deps), compiled)(exports, ...Object.values(deps))
  return { load: exports.load as () => Promise<void>, state, calls, filters, core, insights, controllerRef }
}
const coreData = {
  profiles: [{ id: 'profile-1', role: 'athlete' }, { id: 'profile-2', role: 'admin' }],
  teams: [{ id: 'team-1' }], teamMembers: [],
  athletes: [{ id: 'athlete-1', profile_id: 'profile-1' }, { id: 'athlete-2', profile_id: 'profile-2' }],
  coachAssignments: [],
}
const insightData = { nutritionRecs: [], mealLogs: [], checkins: [], settings: [], pendingSupplements: [], pastDueSubscriptions: [{ id: 'payment-1' }], failedSections: [] }
for (const role of ['admin', 'super_admin']) {
  const h = harness(role)
  const loading = h.load()
  await flush()
  assert.deepEqual(h.filters, [['id', 'staff-1']])
  assert.deepEqual(h.calls, ['insights', 'core'])
  h.core.resolve(coreData)
  await loading
  assert.equal(h.state.loading, false, 'admin navigation renders before delayed optional reads')
  assert.equal(h.state.insightsLoading, true)
  assert.deepEqual(h.state.athletes, [coreData.athletes[0]], 'staff athlete records stay excluded')
  h.insights.resolve(insightData)
  await flush()
  assert.equal(h.state.insightsLoading, false)
  assert.equal(h.state.insightsReady, true)
  assert.equal(h.state.checkinsReady, true)
  assert.deepEqual(h.state.pastDueSubscriptions, insightData.pastDueSubscriptions)
}
for (const role of [null, 'athlete', 'coach', 'member']) {
  const h = harness(role)
  await h.load()
  assert.deepEqual(h.calls, [role === null ? '/login' : '/athlete/dashboard'])
  assert.equal(h.state.profile, null)
}
const authFailure = harness('admin', true)
await authFailure.load()
assert.deepEqual(authFailure.calls, ['/login'])
const failure = harness()
const failedLoad = failure.load()
await flush()
failure.core.reject(new Error('Network unavailable'))
await failedLoad
assert.equal(failure.state.loadError, true)
assert.equal(failure.state.loading, false)
failure.insights.resolve(insightData)
await flush()
const optionalFailure = harness()
const partialLoad = optionalFailure.load()
await flush()
optionalFailure.core.resolve(coreData)
await partialLoad
optionalFailure.insights.resolve({ ...insightData, mealLogs: null, failedSections: ['mealLogs'] })
await flush()
assert.equal(optionalFailure.state.insightsReady, false, 'failed meal counts are not presented as zero')
assert.equal(optionalFailure.state.checkinsReady, true, 'wellness alerts do not depend on successful meal reads')
assert.deepEqual(optionalFailure.state.insightsErrors, ['mealLogs'])
const stale = harness()
const staleLoad = stale.load()
await flush()
stale.controllerRef.current!.abort()
stale.core.resolve(coreData)
stale.insights.resolve(insightData)
await staleLoad
await flush()
assert.equal(stale.state.loading, true)
assert.equal(stale.state.profiles, undefined)
assert.equal(stale.state.pastDueSubscriptions, undefined)

// Execute the actual navigation handler, not a parallel implementation.
const historyCalls: string[] = []
const selected: string[] = []
const scrolls: Array<string | null> = []
const navDeps = {
  setActiveTab: (tab: string) => selected.push(tab),
  setPendingScroll: (id: string | null) => scrolls.push(id),
  adminTabUrl,
  window: { location: { href: 'https://app.fueldifferent.app/admin', pathname: '/admin', search: '', hash: '' }, history: { pushState: (_state: unknown, _unused: string, url: string) => historyCalls.push(url) } },
}
const navExports: any = {}
const navJs = ts.transpileModule(`${namedFunction('selectTab')}\nexports.select = selectTab`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText
new Function('exports', ...Object.keys(navDeps), navJs)(navExports, ...Object.values(navDeps))
navExports.select('teams', 'team-1')
assert.deepEqual(selected, ['teams'])
assert.deepEqual(scrolls, ['team-1'])
assert.deepEqual(historyCalls, ['/admin?tab=teams'])
assert.ok(source.includes("window.addEventListener('popstate', syncTab)"))
assert.ok(source.includes("window.removeEventListener('popstate', syncTab)"))
assert.ok(source.includes('subscription.unsubscribe()'))
assert.ok(source.includes('controller.signal.aborted'))
assert.ok(!source.includes('setTimeout'), 'admin tab navigation no longer waits for a fixed timer')
assert.ok(!source.includes('window.location.href ='), 'admin navigation never reloads the document')
assert.ok(source.includes('if (loading) return <RouteLoading />'))
assert.ok(!source.includes('Loading admin dashboard...'))
const alertComponent = fs.readFileSync(new URL('../components/admin/AdminAlerts.tsx', import.meta.url), 'utf8')
assert.ok(alertComponent.includes('!critical &&'), 'unresolved payment alerts have no dismissal control')
assert.ok(alertComponent.includes('aria-expanded={expanded}'))
const navigation = fs.readFileSync(new URL('../components/admin/AdminNavigation.tsx', import.meta.url), 'utf8')
assert.ok(navigation.includes("role === 'super_admin' ? 'Super Admin' : 'Admin'"), 'role label is not hard-coded')
assert.ok(navigation.includes('aria-current={selected'))
const overview = fs.readFileSync(new URL('../components/admin/AdminOverview.tsx', import.meta.url), 'utf8')
for (const route of ['/coach/dashboard?view=messages', '/coach/dashboard?view=leaderboard', '/admin/fuel42', '/admin/organizations']) assert.ok(overview.includes(route))
assert.ok(!overview.includes('All Time'), 'a capped activity sample is not labeled all-time')
for (const route of ['organizations', 'fuel42', 'fuel42/scans', 'user/[id]']) {
  const subpage = fs.readFileSync(new URL(`../app/admin/${route}/page.tsx`, import.meta.url), 'utf8')
  assert.ok(subpage.includes('@/components/ui/RouteLoading'), `${route} uses the same branded loading state`)
}
assert.ok(source.includes('style={athletePageStyle}'), 'admin uses the same explicit Geist/light shell as the current athlete pages')
assert.ok(source.includes('bg-[#f6f7fa]'), 'admin canvas matches the current light athlete standard')
assert.ok(source.includes('sectionPending') && source.includes('sectionUnavailable'), 'dependent sections do not show empty defaults while reads are unresolved')
for (const component of [navigation, overview, alertComponent]) {
  assert.ok(!/bg-slate-(?:800|900)/.test(component), 'admin presentation components have no old dark surfaces')
  assert.ok(component.includes('text-purple-600') || component === alertComponent, 'brand accents retain organization-aware purple')
}
assert.ok(navigation.includes('bg-[#AAFF00]'), 'primary admin action follows the approved lime accent')
console.log('Admin workspace guardrails passed: direct sections/history, critical alert priority, role gates, progressive reads, failure/stale safety, accessible navigation and consistent loading.')
