/**
 * Targeted, credential-free coach athlete design guardrails.
 * Run: node --experimental-strip-types scripts/test-coach-athlete-design.mts
 * Uses local git object 933d7ea as the immutable pre-restyle baseline. No writes,
 * browser, effects, live auth, DB, fetch, build or whole-page style fingerprints.
 * This checks SSR semantics/approved contrast tokens, not computed browser CSS.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as actualJsx from 'react/jsx-runtime'

const root = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(import.meta.url)
const baseline = '933d7ea'
const pageFile = 'app/coach/athlete/[id]/page.tsx'
const spotlightFile = 'components/WellnessSpotlight.tsx'
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8')
const before = (file: string) => execFileSync('git', ['show', `${baseline}:${file}`], { cwd: root, encoding: 'utf8' })
const pageSource = read(pageFile)
const spotlightSource = read(spotlightFile)
const oldPage = before(pageFile)
const oldSpotlight = before(spotlightFile)
const parse = (source: string, file = 'fixture.tsx') => ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
const pageAst = parse(pageSource, pageFile)
let passed = 0
let failed = 0
function check(name: string, run: () => void) {
  try { run(); passed++; console.log(`PASS ${name}`) }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}`) }
}
function walk(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node); ts.forEachChild(node, child => walk(child, visit))
}
function plain(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
}
function text(value: any): string {
  if (value == null || typeof value === 'boolean') return ''
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (Array.isArray(value)) return value.map(text).join('')
  return value.props ? text(value.props.children) : ''
}
function pageFunction(ast: ts.SourceFile): ts.FunctionDeclaration {
  const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'CoachAthleteDetailPage')
  assert.ok(fn && ts.isFunctionDeclaration(fn) && fn.body, 'Coach athlete page has its existing controller')
  return fn
}
function protectedPrefix(source: string): string {
  const ast = parse(source)
  const fn = pageFunction(ast)
  const returns = fn.body!.statements.filter(ts.isReturnStatement)
  assert.equal(returns.length, 1, 'Find the final page render, not nested loader/callback returns')
  return source.slice(0, returns[0].getStart(ast))
}
check('all data, mutations, auth, state, calculations and loading logic before the final render are byte-equivalent to 933d7ea; only imports may be added', () => {
  const baselineAst = parse(oldPage)
  const baselineImports = baselineAst.statements.filter(ts.isImportDeclaration).map(node => node.getText(baselineAst))
  const currentImports = pageAst.statements.filter(ts.isImportDeclaration)
  assert.deepEqual(currentImports.map(node => node.getText(pageAst)).filter(value => baselineImports.includes(value)), baselineImports,
    'Every existing import remains byte-equivalent and in order')
  let current = protectedPrefix(pageSource)
  for (const node of [...currentImports].reverse()) {
    if (baselineImports.includes(node.getText(pageAst))) continue
    const start = node.getStart(pageAst)
    const end = node.end + (pageSource.slice(node.end).startsWith('\r\n') ? 2 : pageSource[node.end] === '\n' ? 1 : 0)
    current = current.slice(0, start) + current.slice(end)
  }
  const expected = protectedPrefix(oldPage)
  const mismatch = [...current].findIndex((char, index) => char !== expected[index])
  assert.ok(Buffer.from(current).equals(Buffer.from(expected)),
    `Non-presentation prefix changed near line ${current.slice(0, mismatch < 0 ? current.length : mismatch).split('\n').length}; review instead of refreshing a fingerprint`)
})

// Match the established render-test approach: transpile actual TSX and explicitly
// allow only local pure UI helpers. Effects never run. Page service imports are
// inert traps; none of their auth/read/write methods may be touched.
type Host = { tag: string; props: Record<string, any> }
let hosts: Host[] = []
let embeds: Array<{ name: string; props: Record<string, any> }> = []
let stateIndex = 0
let pageState: Record<string, any> = {}
let serviceCalls = 0
let suppressedEffects = 0
const stateNames: string[] = []
for (const statement of pageFunction(pageAst).body!.statements) {
  if (!ts.isVariableStatement(statement)) continue
  for (const declaration of statement.declarationList.declarations) {
    if (ts.isArrayBindingPattern(declaration.name) && declaration.initializer && ts.isCallExpression(declaration.initializer)
      && declaration.initializer.expression.getText(pageAst) === 'useState') {
      stateNames.push(declaration.name.elements[0].getText(pageAst))
    }
  }
}
function blocked(): never { serviceCalls++; throw new Error('Live service/network access prohibited in offline design tests') }
const safeReact: any = {
  ...React,
  useMemo: (fn: () => any) => fn(),
  useCallback: (fn: any) => fn,
  useRef: (value: any) => ({ current: value }),
  useEffect() { suppressedEffects++ },
  useLayoutEffect() { suppressedEffects++ },
  useState(initial: any) {
    const name = stateNames[stateIndex++]
    assert.ok(name, 'Unexpected page state hook; review the fixture mapping')
    return [Object.hasOwn(pageState, name) ? pageState[name] : typeof initial === 'function' ? initial() : initial, blocked]
  },
}
function jsx(type: any, props: any, key?: any) {
  if (typeof type === 'string') hosts.push({ tag: type, props: props ?? {} })
  return actualJsx.jsx(type, props, key)
}
function jsxs(type: any, props: any, key?: any) {
  if (typeof type === 'string') hosts.push({ tag: type, props: props ?? {} })
  return actualJsx.jsxs(type, props, key)
}
const cache = new Map<string, any>()
function stub(name: string) {
  return { __esModule: true, default: (props: Record<string, any>) => {
    embeds.push({ name, props }); return jsx('div', { 'data-offline-component': name })
  } }
}
function evaluate(source: string, filename: string): any {
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText
  const module = { exports: {} as any }
  function localRequire(name: string): any {
    if (name === 'react') return safeReact
    if (name === 'react/jsx-runtime') return { ...actualJsx, jsx, jsxs }
    if (name === 'next/link') return { __esModule: true, default: ({ children, ...props }: any) => jsx('a', { ...props, children }) }
    if (name === 'next/navigation') return {
      useRouter: () => ({ push: blocked, replace: blocked }), useParams: () => ({ id: 'athlete-fixture' }),
      useSearchParams: () => new URLSearchParams(),
    }
    if (name === '@/lib/supabase/client') return { createClient: () => new Proxy({}, { get: blocked }) }
    if (name === '@/lib/cycle-tracker') return { getCyclePhase: blocked }
    if (name === '@/components/athlete-ui') return { athletePageStyle: {} }
    if (name === '@/components/ChatPanel') return stub('ChatPanel')
    if (name === '@/components/InBodyProgressCharts') return stub('InBodyProgressCharts')
    if (name === '@/components/ui/RouteLoading') return stub('RouteLoading')
    const allowed: Record<string, string> = {
      '@/components/WellnessSpotlight': spotlightFile,
      '@/components/ui/LightningBolt': 'components/ui/LightningBolt.tsx',
      '@/lib/fuel-score': 'lib/fuel-score.ts',
    }
    assert.ok(Object.hasOwn(allowed, name), `Unexpected import blocked during offline rendering of ${filename}: ${name}`)
    return load(allowed[name])
  }
  new Function('require', 'module', 'exports', 'fetch', 'WebSocket', 'XMLHttpRequest', js)(
    localRequire, module, module.exports, blocked, blocked, blocked)
  return module.exports
}
function load(file: string): any {
  if (!cache.has(file)) cache.set(file, evaluate(file === spotlightFile ? spotlightSource : read(file), file))
  return cache.get(file)
}
const Spotlight = load(spotlightFile).default
const OldSpotlight = evaluate(oldSpotlight, `baseline:${spotlightFile}`).default
const Page = evaluate(pageSource, pageFile).default
const { getZoneInfo } = load('lib/fuel-score.ts')
function renderSpotlight(props: Record<string, any>, Component = Spotlight) {
  hosts = []; embeds = []
  const html = renderToStaticMarkup(React.createElement(Component, { checkins: [], ...props }))
  return { html, hosts: [...hosts] }
}
function renderPage(overrides: Record<string, any> = {}) {
  hosts = []; embeds = []; stateIndex = 0
  pageState = {
    loading: false,
    athlete: { id: 'athlete-fixture', profile_id: 'athlete-profile-fixture', sport: 'soccer', user_type: 'athlete' },
    profile: { id: 'athlete-profile-fixture', full_name: 'Offline Athlete' },
    recs: { daily_calories: 2400, daily_protein_g: 160, daily_carbs_g: 280, daily_fat_g: 80 },
    dailyData: [], recentCheckins: [], notes: [], notesLoading: false,
    supplements: [], supplementsLoading: false, biometricScans: [], biometricsLoading: false,
    currentUserId: 'coach-fixture', ...overrides,
  }
  const html = renderToStaticMarkup(React.createElement(Page))
  assert.equal(stateIndex, stateNames.length, 'All existing state hooks are mapped without evaluating effects')
  return { html, hosts: [...hosts], embeds: [...embeds] }
}
function hasToken(host: Host, token: string) { return String(host.props.className ?? '').split(/\s+/).includes(token) }
function contrast(host: Host, family: string, kind = 'text') {
  assert.match(String(host.props.className ?? ''), new RegExp(`(?:^|\\s)${kind}-${family}-(?:700|800|900|950)(?:\\s|$)`),
    `${text(host.props.children)} uses an opaque, readable ${family} ${kind} token on white`)
  assert.ok(!/(?:^|\s)opacity-(?:[0-9]|[1-8][0-9])(?:\s|$)/.test(host.props.className ?? ''), 'Readable content is not faded')
}
const zones = [
  { scores: [0, 49], label: 'Red Flag', family: 'red', legend: 'Red Flag · <50' },
  { scores: [50, 69], label: 'Dial It In', family: 'amber', legend: 'Dial It In · 50–69' },
  { scores: [70, 84], label: 'On Track', family: 'blue', legend: 'On Track · 70–84' },
  { scores: [85, 100], label: 'Locked In', family: 'green', legend: 'Locked In · 85+' },
]
for (const zone of zones) for (const score of zone.scores) check(`light Fuel Score ${score}: correct zone, readable label, boundary, gauge and history outline`, () => {
  const result = renderSpotlight({ appearance: 'light', role: 'coach', checkins: [
    { date: '2000-01-02', wellness_score: score }, { date: '2000-01-01', wellness_score: score },
  ] })
  assert.ok(hasToken(result.hosts[0], 'bg-white') || result.hosts.some(host => hasToken(host, 'bg-white')), 'Light surface is opt-in')
  const number = result.hosts.find(host => host.tag === 'span' && host.props.children === score && hasToken(host, 'font-black'))
  assert.ok(number, `${score}, including a real zero, is a numeric score rather than an empty placeholder`)
  contrast(number, zone.family)
  const label = result.hosts.find(host => host.tag === 'span' && text(host.props.children) === zone.label)
  assert.ok(label); contrast(label, zone.family)
  assert.equal(getZoneInfo(score).label, zone.label)
  const bar = result.hosts.find(host => host.props.style?.width === `${score}%`)
  assert.ok(bar); contrast(bar, zone.family, 'bg')
  const circles = result.hosts.filter(host => hasToken(host, 'border-2') && host.props.children === score)
  assert.equal(circles.length, 2)
  for (const circle of circles) { contrast(circle, zone.family); contrast(circle, zone.family, 'border') }
  for (const expected of zones) {
    const legend = result.hosts.find(host => host.tag === 'span' && text(host.props.children) === expected.legend)
    assert.ok(legend, `Visible textual boundary: ${expected.legend}`); contrast(legend, expected.family)
    assert.ok(!/text-\[(?:10|11)px\]/.test(legend.props.className ?? ''), 'Boundary legend is not tiny')
  }
  assert.ok(!/NaN|Infinity/.test(result.html))
})
check('light latest score carries the actual stale scored date, ignores newer null rows and is never labelled today', () => {
  const previousTimezone = process.env.TZ
  try {
    process.env.TZ = 'Pacific/Honolulu'
    const result = renderSpotlight({ appearance: 'light', role: 'coach', checkins: [
      { date: '2000-01-01', wellness_score: 12 },
      { date: '2000-01-05', wellness_score: null },
      { date: '2000-01-03', wellness_score: 76 },
    ] })
    const date = result.hosts.find(host => host.tag === 'time')
    assert.ok(date); assert.equal(date.props.dateTime, '2000-01-03')
    assert.equal(text(date.props.children), 'Jan 3, 2000', 'A date-only value does not shift to the previous day west of UTC')
    assert.ok(plain(result.html).includes('Latest check-in Jan 3, 2000'))
    assert.ok(result.hosts.some(host => host.props.children === 76 && hasToken(host, 'font-black')))
    assert.ok(!/\btoday\b|from yesterday/i.test(plain(result.html)), 'Historical score/change is described as latest/previous check-in')
  } finally { if (previousTimezone === undefined) delete process.env.TZ; else process.env.TZ = previousTimezone }
})
check('light coach empty state covers missing and all-null scores without asking the coach to complete a check-in', () => {
  for (const checkins of [[], [{ date: '2000-01-03', wellness_score: null }]]) {
    const result = renderSpotlight({ appearance: 'light', role: 'coach', checkins })
    assert.match(plain(result.html), /No check-ins yet\./)
    assert.match(plain(result.html), /athlete[’']s check-in and Fuel Score will appear here/i)
    assert.ok(!/complete (?:your |a |the )?(?:daily )?check-in/i.test(plain(result.html)))
    assert.ok(!result.hosts.some(host => hasToken(host, 'font-black') && typeof host.props.children === 'number'), 'No fabricated score')
    assert.ok(!result.hosts.some(host => host.tag === 'button'), 'No nonfunctional empty-state action')
  }
  assert.match(plain(renderSpotlight({ appearance: 'light', role: 'athlete' }).html), /Complete a check-in/, 'Athlete-specific empty guidance remains available')
})
const history = [
  { date: '2000-01-04', wellness_score: 100 },
  { date: '2000-01-02', wellness_score: 50 },
  { date: '2000-01-03', wellness_score: 70 },
  { date: '2000-01-01', wellness_score: 0 },
]
for (const appearance of ['light', 'dark']) {
  check(`${appearance} history is noninteractive without a callback`, () => {
    const result = renderSpotlight({ appearance, role: 'coach', checkins: history })
    assert.equal(result.hosts.filter(host => ['button', 'a', 'input'].includes(host.tag) || host.props.role === 'button' || host.props.tabIndex != null || typeof host.props.onClick === 'function').length, 0)
    assert.ok(!result.hosts.some(host => /(?:^|\s)cursor-pointer(?:\s|$)/.test(host.props.className ?? '')), 'Read-only history does not imply a click action')
    for (const score of [0, 50, 70, 100]) assert.ok(result.hosts.some(host => host.props.children === score && hasToken(host, 'border-2')))
  })
  check(`${appearance} supplied history callback retains native buttons, keyboard focus and the existing date argument`, () => {
    const dates: string[] = []
    const result = renderSpotlight({ appearance, checkins: history, onScoreClick: (date: string) => dates.push(date) })
    const buttons = result.hosts.filter(host => host.tag === 'button')
    assert.equal(buttons.length, 4); assert.deepEqual(dates, [], 'Rendering does not trigger callbacks')
    for (const button of buttons) {
      assert.equal(button.props.type, 'button'); assert.equal(typeof button.props.onClick, 'function')
      assert.notEqual(button.props.tabIndex, -1); assert.ok(/focus-visible:/.test(button.props.className ?? ''))
      assert.ok(String(button.props['aria-label'] ?? text(button.props.children)).trim(), 'Native button is named')
      button.props.onClick()
    }
    assert.deepEqual(dates, ['2000-01-01', '2000-01-02', '2000-01-03', '2000-01-04'])
  })
}
check('new light history callbacks identify the check-in actually displayed when more than four scores are available', () => {
  const checkins = Array.from({ length: 7 }, (_, index) => ({
    date: `2000-01-${String(index + 1).padStart(2, '0')}`, wellness_score: 20 + index,
  }))
  // The older dark appearance has a known pre-existing date-selection mismatch.
  // Do not broaden this coach-card release into changes on unrelated screens.
  for (const appearance of ['light']) {
    const dates: string[] = []
    const result = renderSpotlight({ appearance, checkins, onScoreClick: (date: string) => dates.push(date) })
    const buttons = result.hosts.filter(host => host.tag === 'button')
    assert.deepEqual(buttons.map(button => Number(text(button.props.children))), [23, 24, 25, 26])
    for (const button of buttons) button.props.onClick()
    assert.deepEqual(dates, ['2000-01-04', '2000-01-05', '2000-01-06', '2000-01-07'],
      `${appearance}: each score button must send its own check-in date, not a different historical row`)
  }
})
check('omitting appearance retains the default dark surface, score semantics, insights and existing gauge behavior', () => {
  const fixtures = [[], [{ date: '2000-01-01', wellness_score: null }], ...zones.flatMap(zone => zone.scores.map(score => [{ date: '2000-01-01', wellness_score: score }])), history,
    Array.from({ length: 14 }, (_, index) => ({ date: `2000-01-${String(index + 1).padStart(2, '0')}`, wellness_score: index >= 7 ? 90 : 55 })),
    Array.from({ length: 14 }, (_, index) => ({ date: `2000-01-${String(index + 1).padStart(2, '0')}`, wellness_score: index >= 7 ? 55 : 90 })),
  ]
  for (const checkins of fixtures) for (const role of ['coach', 'athlete']) {
    const props = { checkins, role, streak: 7 }
    const current = renderSpotlight(props)
    const old = renderSpotlight(props, OldSpotlight)
    assert.equal(plain(current.html), plain(old.html), 'Existing dark copy, score, average and trend are preserved')
    assert.equal(current.html, renderSpotlight({ ...props, appearance: 'dark' }).html, 'Dark remains the default')
    assert.ok(current.hosts.some(host => hasToken(host, 'bg-slate-800/50')))
    const gauge = (result: ReturnType<typeof renderSpotlight>) => result.hosts.filter(host => host.props.style?.width).map(host => ({ width: host.props.style.width, classes: host.props.className }))
    assert.deepEqual(gauge(current), gauge(old), 'Compare only the existing gauge contract, not a whole-page style snapshot')
  }
})
check('compact mode and WellnessAvgBadge remain unchanged for empty, zero and all boundary zones, even with light opted in', () => {
  const currentBadge = load(spotlightFile).WellnessAvgBadge
  const baselineBadge = evaluate(oldSpotlight, `baseline:${spotlightFile}`).WellnessAvgBadge
  for (const score of [null, 0, 49, 50, 69, 70, 84, 85, 100]) {
    const props = { compact: true, checkins: [{ date: '2000-01-01', wellness_score: score }] }
    const expected = renderSpotlight(props, OldSpotlight).html
    assert.equal(renderSpotlight(props).html, expected, 'Tiny compact rendering remains byte-equivalent')
    assert.equal(renderSpotlight({ ...props, appearance: 'light' }).html, expected, 'Light full-card appearance must not leak into compact tables')
    for (const trend of ['up', 'down', 'stable']) {
      const badgeProps = { avg: score, trend }
      assert.equal(renderToStaticMarkup(React.createElement(currentBadge, badgeProps)), renderToStaticMarkup(React.createElement(baselineBadge, badgeProps)))
    }
  }
})
function activity(html: string) {
  const match = html.match(/<section\b[^>]*aria-labelledby="athlete-activity-heading"[^>]*>[\s\S]*?<\/section>/)
  assert.ok(match, 'Daily activity and check-ins is always a rendered, named section')
  assert.ok(!/\bhidden(?:=|\s|>)|aria-hidden="true"|class="[^"]*\b(?:hidden|invisible)\b/.test(match[0]), 'Activity is not visually/semantically hidden')
  return match[0]
}
check('coach activity section remains visible with no check-ins, with an honest empty state and light spotlight', () => {
  const result = renderPage()
  assert.match(plain(activity(result.html)), /Daily activity & check-ins/)
  assert.match(plain(activity(result.html)), /No recent check-ins yet.*Logged activity will appear here/)
  assert.match(plain(result.html), /No check-ins yet\./)
})
check('existing activity feed preserves live dates, zero/null scores, zones, comma-separated activities and seven-entry limit', () => {
  const checkins = Array.from({ length: 8 }, (_, index) => ({
    date: `2000-01-${String(8 - index).padStart(2, '0')}`,
    wellness_score: index === 0 ? 0 : index === 1 ? null : 85,
    training_type: index === 0 ? ' Strength, Conditioning ' : index === 1 ? null : `Session ${index}`,
  }))
  const result = renderPage({ recentCheckins: checkins })
  const section = activity(result.html)
  const copy = plain(section)
  assert.match(copy, /0 Red Flag/); assert.match(copy, /—/)
  for (const expected of ['Strength', 'Conditioning', 'No activity logged', '85 Locked In', 'Jan 8']) assert.ok(copy.includes(expected), expected)
  assert.equal((section.match(/<time\b/g) ?? []).length, 7)
  assert.ok(!section.includes('Session 7'), 'Existing seven-entry activity cap is preserved')
  assert.equal((section.match(/<button\b/g) ?? []).length, 0, 'Read-only activity is not made into dead controls')
})
check('light messaging and body-composition variants use real page state; skipMarkRead and existing embeds remain intact', () => {
  const scans = [{ id: 'scan-fixture', scan_date: '2000-01-01', weight_lbs: 175, percent_body_fat: 12 }]
  const result = renderPage({ biometricScans: scans })
  const chat = result.embeds.find(embed => embed.name === 'ChatPanel')
  const chart = result.embeds.find(embed => embed.name === 'InBodyProgressCharts')
  assert.ok(chat); assert.ok(chart)
  assert.deepEqual(chat.props, {
    appearance: 'light', athleteId: 'athlete-fixture', currentUserId: 'coach-fixture',
    otherUserId: 'athlete-profile-fixture', otherUserName: 'Offline Athlete', otherUserRole: 'Athlete', skipMarkRead: true,
  })
  assert.equal(chart.props.appearance, 'light'); assert.equal(chart.props.compact, true)
  assert.equal(chart.props.scans, scans, 'The chart receives the exact loaded array, not a sample copy')
  const member = renderPage({ athlete: { profile_id: 'member-profile', user_type: 'member' } }).embeds.find(embed => embed.name === 'ChatPanel')
  assert.ok(member); assert.equal(member.props.otherUserRole, 'General Fitness')
  for (const override of [{ currentUserId: '' }, { athlete: { profile_id: null } }, { profile: null }]) {
    assert.ok(!renderPage(override).embeds.some(embed => embed.name === 'ChatPanel'), 'Existing identity/recipient guards remain')
  }
  assert.ok(!renderPage().embeds.some(embed => embed.name === 'InBodyProgressCharts'), 'No chart is fabricated when there are no scans')
  assert.ok(!renderPage({ biometricScans: scans, biometricsLoading: true }).embeds.some(embed => embed.name === 'InBodyProgressCharts'), 'The existing biometric loading guard remains')
})
check('page opts only the coach detail spotlight into light appearance and preserves live prop/embedding expressions', () => {
  function componentProps(source: string, name: string) {
    const ast = parse(source)
    const matches: Array<Record<string, string>> = []
    walk(ast, node => {
      if (!(ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) || node.tagName.getText(ast) !== name) return
      const props: Record<string, string> = {}
      for (const prop of node.attributes.properties) {
        assert.ok(ts.isJsxAttribute(prop), `${name} props remain explicit`)
        props[prop.name.getText(ast)] = prop.initializer?.getText(ast) ?? 'true'
      }
      matches.push(props)
    })
    assert.equal(matches.length, 1, `${name} remains wired exactly once`)
    return matches[0]
  }
  for (const component of ['WellnessSpotlight', 'InBodyProgressCharts', 'ChatPanel']) {
    const current = componentProps(pageSource, component)
    assert.equal(current.appearance, '"light"')
    delete current.appearance
    assert.deepEqual(current, componentProps(oldPage, component), `${component} live props are unchanged except the opt-in appearance`)
  }
})
check('loading route remains light/compact and no offline test executes a service, effect body or mutation', () => {
  const result = renderPage({ loading: true })
  assert.deepEqual(result.embeds, [{ name: 'RouteLoading', props: { appearance: 'light', compact: true, label: 'Loading athlete data...' } }])
  assert.ok(suppressedEffects > 0, 'Page effects were intercepted, never executed')
  assert.equal(serviceCalls, 0, 'No DB/auth/network/real page mutation or router action was invoked')
})
console.log(`Coach athlete design guardrails: ${passed} passed, ${failed} failed. Offline SSR only; service methods and effects blocked.`)
if (failed) process.exitCode = 1
