/** Credential-free SSR of the actual view/navigation; effects never run. No browser. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as actualJsx from 'react/jsx-runtime'
import { getLocalDateString } from '../lib/utils/date.ts'
import { getZoneInfo } from '../lib/fuel-score.ts'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const viewPath = path.join(root, 'components/AthleteDashboardView.tsx')
let passed = 0
let failed = 0
async function check(name: string, run: () => void | Promise<void>) {
  try { await run(); passed++; console.log(`PASS ${name}`) }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}`) }
}
if (!fs.existsSync(viewPath)) {
  console.log('PENDING UI: dashboard view is not available yet.')
  process.exit(process.argv.includes('--require-ui') ? 1 : 0)
}
const navigationPath = path.join(root, 'components/AthleteDashboardNavigation.tsx')
if (!fs.existsSync(navigationPath)) {
  console.log('PENDING UI: dashboard navigation is not available yet.')
  process.exit(process.argv.includes('--require-ui') ? 1 : 0)
}

// Only UI modules are evaluated. Any unanticipated service import fails closed.
// React effects are disabled, so organization lookup, realtime, fetch and dialog
// DOM effects cannot execute. Local callbacks only update in-memory test state.
const hooks = new Map<number, any>()
let hookIndex = 0
let hosts: Array<{ tag: string; props: Record<string, any> }> = []
function jsx(type: any, props: any, key?: any) {
  if (typeof type === 'string') hosts.push({ tag: type, props: props ?? {} })
  return actualJsx.jsx(type, props, key)
}
function jsxs(type: any, props: any, key?: any) {
  if (typeof type === 'string') hosts.push({ tag: type, props: props ?? {} })
  return actualJsx.jsxs(type, props, key)
}
const safeReact: any = {
  ...React,
  useState(initial: any) {
    const index = hookIndex++
    const value = hooks.has(index) ? hooks.get(index) : typeof initial === 'function' ? initial() : initial
    return [value, (update: any) => hooks.set(index, typeof update === 'function' ? update(hooks.get(index) ?? value) : update)]
  },
  useEffect() {}, useLayoutEffect() {}, useRef: (value: any) => ({ current: value }),
  useCallback: (fn: any) => fn, useMemo: (fn: any) => fn(),
}
const cache = new Map<string, any>()
function loadUi(filename: string): any {
  if (cache.has(filename)) return cache.get(filename)
  const source = fs.readFileSync(filename, 'utf8')
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText
  const module = { exports: {} as any }
  cache.set(filename, module.exports)
  function localRequire(name: string): any {
    if (name === 'react') return safeReact
    if (name === 'react/jsx-runtime') return { ...actualJsx, jsx, jsxs }
    if (name === 'next/link') return { __esModule: true, default: ({ children, ...props }: any) => (Array.isArray(children) ? jsxs : jsx)('a', { ...props, children }) }
    if (name === 'next/navigation') return { useRouter: () => ({ push() {}, replace() {} }), usePathname: () => '/athlete/dashboard' }
    if (name === '@/lib/organizations') return { useOrganization: () => ({ org: { name: 'Test Organization', logo_url: null }, isDefault: true }) }
    if (name.startsWith('@/lib/') && name !== '@/lib/fuel-score' && name !== '@/lib/utils/date') throw new Error(`Blocked service/data import during offline SSR: ${name}`)
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/') ? path.join(root, name.slice(2)) : path.resolve(path.dirname(filename), name)
      const resolved = [base, `${base}.tsx`, `${base}.ts`, path.join(base, 'index.tsx'), path.join(base, 'index.ts')].find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile())
      assert.ok(resolved, `Cannot resolve local UI import ${name}`)
      return loadUi(resolved)
    }
    assert.ok(['lucide-react', 'clsx', 'tailwind-merge'].includes(name), `Unexpected UI dependency: ${name}`)
    return require(name)
  }
  new Function('require', 'module', 'exports', 'fetch', js)(localRequire, module, module.exports,
    () => { throw new Error('Network calls are prohibited during offline SSR') })
  cache.set(filename, module.exports)
  return module.exports
}
const View = loadUi(viewPath).default
assert.equal(typeof View, 'function', 'New view exports a renderable component')
const today = getLocalDateString()
const baseStats = {
  todayCalories: 690, todayProtein: 54, todayCarbs: 74, todayFat: 21,
  calorieGoal: 2345, proteinGoal: 167, carbsGoal: 289, fatGoal: 73,
}
let messageOpens = 0
let signOuts = 0
const baseProps = {
  fullName: 'Test Athlete', stats: baseStats,
  todayCheckin: { date: today, wellness_score: 76 }, checkinStreak: 2,
  summariesLoading: false, refreshing: false, unreadMessageCount: 3,
  coachAvailable: true, showCheckinReminder: false,
  onDismissCheckinReminder() {}, onRefresh() {},
  onOpenChat: () => { messageOpens++ }, onSignOut: async () => { signOuts++ },
}
function render(overrides: Record<string, any> = {}, reset = true) {
  if (reset) hooks.clear()
  hookIndex = 0; hosts = []
  const html = renderToStaticMarkup(React.createElement(View, { ...baseProps, ...overrides }))
  return { html, hosts: [...hosts] }
}
function text(value: any): string {
  if (value == null || typeof value === 'boolean') return ''
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (Array.isArray(value)) return value.map(text).join(' ')
  return value.props ? text(value.props.children) : ''
}
function plain(html: string) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
}
function cards(html: string) {
  return [...html.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/g)].map(match => ({
    html: match[0], title: plain(match[1].match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? ''),
  }))
}
function scoreCard(html: string) {
  const card = cards(html).find(card => /fuel score/i.test(card.title))
  assert.ok(card, 'Fuel Score remains a named semantic section')
  return card.html
}
function accessible(host: { tag: string; props: any }, name: string) {
  assert.ok(['a', 'button'].includes(host.tag), `${name} is a native keyboard control`)
  assert.notEqual(host.props.tabIndex, -1, `${name} remains in the keyboard tab order`)
  assert.ok(String(host.props['aria-label'] ?? text(host.props.children)).trim(), `${name} has an accessible name`)
  assert.ok(/focus(?:-visible)?:/.test(host.props.className ?? ''), `${name} has a visible focus treatment`)
  if (host.tag === 'a') assert.ok(host.props.href, `${name} is a real destination, not a pointer-only handler`)
  if (host.tag === 'button') assert.equal(typeof host.props.onClick, 'function', `${name} supports native Enter/Space activation`)
}

await check('approved heading, three named cards, exact Coach\'s Corner copy and real assistant route', () => {
  const { html, hosts } = render()
  const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map(match => plain(match[1]))
  assert.deepEqual(headings, ['Fuel Your Next Level'])
  assert.ok(plain(html).includes('Your wellness and nutrition at a glance'))
  assert.deepEqual(cards(html).map(card => card.title), ['YOUR FUEL SCORE', "Today's nutrition", "Coach's Corner"])
  const corner = cards(html).find(card => card.title === "Coach's Corner")!
  for (const expected of ['Keep it simple today.', 'Plan your meals around your schedule.', 'Plan my meals', 'AI meal assistant']) assert.ok(plain(corner.html).includes(expected), `Approved copy: ${expected}`)
  const mealPlan = hosts.find(host => host.tag === 'a' && text(host.props.children).trim() === 'Plan my meals')
  assert.ok(mealPlan); assert.equal(mealPlan.props.href, '/athlete/meal-assistant'); accessible(mealPlan, 'Plan my meals')
  assert.ok(hosts.some(host => host.tag === 'a' && host.props.href === '/athlete/meals' && /log a meal/i.test(text(host.props.children))))
})
await check('all four nutrition values and goals remain dynamic, with missing-target state', () => {
  const nutrition = cards(render().html).find(card => /nutrition/i.test(card.title))!
  const copy = plain(nutrition.html)
  for (const value of ['690', '54', '74', '21', '2,345', '167', '289', '73']) assert.ok(copy.includes(value), `Live value/target ${value}`)
  const empty = render({ stats: { ...baseStats, todayCalories: 0, todayProtein: 0, todayCarbs: 0, todayFat: 0, calorieGoal: 0, proteinGoal: 0, carbsGoal: 0, fatGoal: 0 } }).html
  const emptyCard = cards(empty).find(card => /nutrition/i.test(card.title))!
  assert.equal((plain(emptyCard.html).match(/Target not set/g) ?? []).length, 4)
  assert.ok(!plain(emptyCard.html).includes('2,345'), 'Design example goals are not substituted for absent recommendations')
  assert.ok(!/NaN|Infinity/.test(emptyCard.html), 'Missing targets never produce invalid display/progress values')
  const changed = cards(render({ stats: { ...baseStats, todayProtein: 91, proteinGoal: 183 } }).html).find(card => /nutrition/i.test(card.title))!
  assert.ok(plain(changed.html).includes('91') && plain(changed.html).includes('183'), 'Values change when actual props change')
})
await check('no check-in and null score do not fabricate today\'s score; genuine zero survives', () => {
  const missing = scoreCard(render({ todayCheckin: null }).html)
  assert.ok(/no score yet today|not checked in/i.test(plain(missing)))
  assert.ok(!plain(missing).includes('76') && !plain(missing).includes('/100'))
  const updating = scoreCard(render({ todayCheckin: { date: today, wellness_score: null }, summariesLoading: true }).html)
  assert.ok(/score updating|loading|pending/i.test(plain(updating)))
  assert.ok(!plain(updating).includes('/100'), 'null is not converted to a readiness value')
  const unavailable = plain(scoreCard(render({ todayCheckin: { date: today, wellness_score: null }, summariesLoading: false }).html))
  assert.ok(unavailable.includes('Score unavailable') && unavailable.includes('Refresh to load your score'), 'a failed summary has a clear retry state')
  assert.ok(!/updating|loading|0-day streak|\/100/i.test(unavailable), 'failure must not leave an endless spinner or imply an authoritative score/streak')
  const zero = plain(scoreCard(render({ todayCheckin: { date: today, wellness_score: 0 } }).html))
  assert.ok(zero.includes('/100')); assert.ok(zero.includes('Red Flag'), 'A valid zero is not treated as missing')
})
await check('a stale/latest check-in must not be labelled as today\'s Fuel Score', () => {
  const stale = scoreCard(render({ todayCheckin: { date: '2000-01-01', wellness_score: 99 } }).html)
  assert.ok(!/\b99\b/.test(plain(stale)), 'Yesterday/latest historical score must not render as today\'s number')
  assert.ok(!plain(stale).includes("Today's Fuel Score"), 'Historical score is not given a today label')
})
const snapshotArgument = process.argv.find(argument => argument.startsWith('--loader-snapshots='))
if (snapshotArgument) {
  const snapshots = JSON.parse(snapshotArgument.slice('--loader-snapshots='.length)) as Array<Record<string, any>>
  for (const snapshot of snapshots) await check(`actual loader ${snapshot.name} never displays a stale stored score`, () => {
    // The loader fixture uses a fixed calendar for deterministic query tests;
    // realign only its date to the SSR clock to exercise a same-day score.
    const { expectedScore, name, ...props } = snapshot
    if (props.todayCheckin) props.todayCheckin = { ...props.todayCheckin, date: today }
    const card = plain(scoreCard(render(props).html))
    if (card.includes('/100')) assert.ok(new RegExp(`\\b${expectedScore}\\b`).test(card),
      `Stored score ${props.todayCheckin?.wellness_score} must be recalculated or hidden before being labelled as today's score; expected ${expectedScore}`)
  })
}
await check('score zones retain readiness labels and semantic color families on the light surface', () => {
  for (const score of [49, 50, 69, 70, 84, 85, 100]) {
    const card = scoreCard(render({ todayCheckin: { date: today, wellness_score: score } }).html)
    const zone = getZoneInfo(score)
    assert.ok(plain(card).includes(zone.label))
    const family = zone.color.match(/text-([a-z]+)-/)?.[1]
    assert.ok(new RegExp(`text-${family}-\\d+`).test(card), `${zone.label} is not replaced with a generic purple readiness color`)
  }
})
await check('mobile More opens native dialog with keyboard destinations, coach messages and sign out', async () => {
  const first = render()
  const mobileNav = first.html.match(/<nav\b[^>]*aria-label="Mobile athlete navigation"[^>]*>([\s\S]*?)<\/nav>/)?.[1]
  assert.ok(mobileNav, 'Mobile navigation is exposed as a labelled landmark')
  for (const destination of ['/athlete/dashboard', '/athlete/checkin', '/athlete/meals']) assert.ok(mobileNav.includes(`href="${destination}"`))
  const more = first.hosts.findLast(host => host.tag === 'button' && host.props['aria-haspopup'] === 'dialog')
  assert.ok(more); accessible(more, 'Mobile More'); assert.equal(more.props['aria-expanded'], false)
  more.props.onClick()
  const opened = render({}, false)
  const dialog = opened.hosts.find(host => host.tag === 'dialog')
  assert.ok(dialog, 'More opens a native modal-capable dialog')
  assert.equal(dialog.props['aria-modal'], 'true'); assert.ok(dialog.props['aria-labelledby'])
  const navigationAst = ts.createSourceFile('navigation.tsx', fs.readFileSync(navigationPath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  let callsShowModal = false
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'showModal') callsShowModal = true
    ts.forEachChild(node, visit)
  }
  visit(navigationAst)
  assert.ok(callsShowModal, 'Native showModal activates keyboard focus trapping, not just dialog styling')
  assert.equal(typeof dialog.props.onCancel, 'function', 'Native Escape/cancel is supported')
  const features = opened.html.match(/<nav\b[^>]*aria-label="More athlete features"[^>]*>([\s\S]*?)<\/nav>/)?.[1]
  assert.ok(features)
  for (const [name, destination] of [
    ['Hydration', '/athlete/hydration'], ['Supplements', '/athlete/supplements'], ['Body comp', '/athlete/biometrics'],
    ['Progress', '/athlete/progress'], ['Resources', '/athlete/resources'], ['Fuel Journal', '/athlete/fuel-journal'],
    ['Challenge', '/athlete/challenge'],
  ]) {
    assert.ok(features.includes(`href="${destination}"`), `${name} is reachable from mobile More`)
    const link = opened.hosts.findLast(host => host.tag === 'a' && host.props.href === destination)
    assert.ok(link); accessible(link, name)
    assert.ok(fs.existsSync(path.join(root, 'app', destination.slice(1), 'page.tsx')), `${name} destination exists`)
  }
  const messages = opened.hosts.findLast(host => host.tag === 'button' && /coach messages/i.test(host.props['aria-label'] ?? ''))
  assert.ok(messages); accessible(messages, 'Coach messages')
  const signout = opened.hosts.find(host => host.tag === 'button' && /^sign out$/i.test(text(host.props.children).trim()))
  assert.ok(signout); accessible(signout, 'Sign out')
  assert.equal(signOuts, 0, 'SSR does not sign out the real user')
  messages.props.onClick(); assert.equal(messageOpens, 1, 'Messages activates only the supplied local test callback')
  assert.ok(!render({}, false).hosts.some(host => host.tag === 'dialog'), 'Opening messages closes More')
  render(); more.props.onClick()
  const reopened = render({}, false).hosts.find(host => host.tag === 'dialog')!
  let prevented = false
  reopened.props.onCancel({ preventDefault() { prevented = true } })
  assert.ok(prevented); assert.ok(!render({}, false).hosts.some(host => host.tag === 'dialog'), 'Escape/cancel closes More')
})

const pageSource = fs.readFileSync(path.join(root, 'app/athlete/dashboard/page.tsx'), 'utf8')
if (!pageSource.includes('AthleteDashboardView')) {
  console.log('PENDING INTEGRATION: view exists but dashboard page is not wired to it yet; rerun after parent integration.')
  if (process.argv.includes('--require-ui')) failed++
} else await check('dashboard page uses the real view with live loader state', () => {
  const ast = ts.createSourceFile('page.tsx', pageSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  let liveView: ts.JsxSelfClosingElement | ts.JsxOpeningElement | undefined
  function visit(node: ts.Node) {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(ast) === 'AthleteDashboardView') liveView = node
    ts.forEachChild(node, visit)
  }
  visit(ast); assert.ok(liveView, 'View is rendered rather than only imported')
  for (const prop of ['stats', 'todayCheckin']) {
    const attribute = liveView.attributes.properties.find(attribute => ts.isJsxAttribute(attribute) && attribute.name.getText(ast) === prop) as ts.JsxAttribute | undefined
    assert.ok(attribute?.initializer && ts.isJsxExpression(attribute.initializer), `${prop} is actual loader state, not a static UI fixture`)
    const expression = attribute.initializer.expression
    assert.ok(expression && (ts.isIdentifier(expression) || ts.isPropertyAccessExpression(expression)), `${prop} references live state rather than an inline sample object`)
  }
})
console.log(`Dashboard SSR guardrails: ${passed} passed, ${failed} failed. Effects/services were disabled; no browser or live credentials used.`)
if (failed) process.exitCode = 1
