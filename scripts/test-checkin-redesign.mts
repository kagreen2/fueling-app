/**
 * Offline regression guardrails for the real check-in view and page handlers.
 * Run: node --experimental-strip-types scripts/test-checkin-redesign.mts
 * Only this script contains test data. No browser, credentials, effects, network,
 * application service imports, database connection, or production fixtures run.
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as actualJsx from 'react/jsx-runtime'
import { calculateCheckinScore, calculateFuelScore, getZoneInfo } from '../lib/fuel-score.ts'
import { getCyclePhase } from '../lib/cycle-tracker.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const viewPath = path.join(root, 'components/AthleteCheckinView.tsx')
const pagePath = path.join(root, 'app/athlete/checkin/page.tsx')
const require = createRequire(import.meta.url)
const compilerOptions = {
  target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
  jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
}
let passed = 0
let failed = 0
async function check(name: string, run: () => void | Promise<void>) {
  try { await run(); passed++; console.log(`PASS ${name}`) }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error instanceof Error ? error.stack : String(error)}`) }
}
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() }
const forbiddenNetwork = () => { throw new Error('Network is prohibited in offline check-in tests') }
// Defense in depth: local test doubles below are the only reporting transport.
const originalFetch = globalThis.fetch
globalThis.fetch = forbiddenNetwork as typeof fetch

// A finite, opt-in wait permits the independently-created UI to arrive. A
// missing view always fails rather than making an incomplete regression green.
const waitArgument = process.argv.find(value => value.startsWith('--wait-ui='))
const waitSeconds = Math.min(120, Math.max(0, Number(waitArgument?.split('=')[1]) || 0))
for (let elapsed = 0; !fs.existsSync(viewPath) && elapsed < waitSeconds; elapsed += 2) {
  console.log(`Waiting for check-in UI (${elapsed}/${waitSeconds}s); no application code is executing.`)
  await new Promise(resolve => setTimeout(resolve, 2000))
}

type Host = { tag: string; props: Record<string, any> }
type Form = {
  bodyWeight: string; sleep: number; soreness: number; energy: number
  hunger: number; stress: number; hydration: number; trainingTypes: string[]; notes: string
}
type Metric = 'sleep' | 'energy' | 'soreness' | 'hunger' | 'stress' | 'hydration'
const metrics: Array<{ field: Metric; label: RegExp; low: string; high: string; inverted: boolean }> = [
  { field: 'sleep', label: /rested|sleep/i, low: 'Barely slept', high: 'Fully recharged', inverted: false },
  { field: 'energy', label: /energy/i, low: 'Running on empty', high: 'Ready to go', inverted: false },
  { field: 'soreness', label: /soreness/i, low: 'No soreness', high: 'Everything hurts', inverted: true },
  { field: 'hunger', label: /hunger/i, low: 'Not hungry', high: 'Starving', inverted: true },
  { field: 'stress', label: /stress/i, low: 'Stress-free', high: 'Maxed out', inverted: true },
  { field: 'hydration', label: /hydration/i, low: 'Dehydrated', high: 'Well hydrated', inverted: false },
]
const baseForm: Form = {
  bodyWeight: '155.5', sleep: 7, soreness: 3, energy: 8,
  hunger: 5, stress: 4, hydration: 9, trainingTypes: ['practice', 'lift'],
  notes: 'Offline journal entry: energy improved after training.',
}
const athleteOptions = ['practice', 'game', 'lift', 'conditioning', 'recovery', 'rest']
const memberOptions = ['gym workout', 'cardio', 'yoga/pilates', 'sports/recreation', 'outdoor activity', 'rest/recovery']
const hooks = new Map<number, any>()
let hookIndex = 0
let hosts: Host[] = []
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
  useEffect() {}, useLayoutEffect() {}, useInsertionEffect() {},
  useRef: (value: any) => ({ current: value }),
  useCallback: (fn: any) => fn, useMemo: (fn: any) => fn(),
  useId: () => `offline-checkin-${hookIndex++}`,
}
const cache = new Map<string, any>()
function loadUi(filename: string): any {
  if (cache.has(filename)) return cache.get(filename)
  const source = fs.readFileSync(filename, 'utf8')
  const js = ts.transpileModule(source, { compilerOptions }).outputText
  const module = { exports: {} as any }
  cache.set(filename, module.exports)
  function localRequire(name: string): any {
    if (name === 'react') return safeReact
    if (name === 'react/jsx-runtime') return { ...actualJsx, jsx, jsxs }
    if (name === 'next/link') return {
      __esModule: true,
      default: ({ children, ...props }: any) => (Array.isArray(children) ? jsxs : jsx)('a', { ...props, children }),
    }
    if (name === '@/lib/organizations') return {
      useOrganization: () => ({ org: { name: 'Offline Organization', logo_url: null }, isDefault: true }),
    }
    if (name.startsWith('@/lib/') && !['@/lib/fuel-score', '@/lib/utils/date'].includes(name)) {
      throw new Error(`Blocked service/data import during offline SSR: ${name}`)
    }
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/') ? path.join(root, name.slice(2)) : path.resolve(path.dirname(filename), name)
      const resolved = [base, `${base}.tsx`, `${base}.ts`, path.join(base, 'index.tsx'), path.join(base, 'index.ts')]
        .find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile())
      assert.ok(resolved, `Cannot resolve UI import ${name}`)
      assert.ok(!/[/\\]lib[/\\]/.test(resolved) || /[/\\]lib[/\\](fuel-score|utils[/\\]date)\.ts$/.test(resolved),
        `Blocked relative service import: ${name}`)
      return loadUi(resolved)
    }
    assert.ok(['lucide-react', 'clsx', 'tailwind-merge'].includes(name), `Unexpected UI dependency: ${name}`)
    return require(name)
  }
  new Function('require', 'module', 'exports', 'fetch', 'setTimeout', 'setInterval', js)(
    localRequire, module, module.exports, forbiddenNetwork,
    () => { throw new Error('UI SSR must not schedule a timer') },
    () => { throw new Error('UI SSR must not schedule an interval') },
  )
  cache.set(filename, module.exports)
  return module.exports
}
function text(value: any): string {
  if (value == null || typeof value === 'boolean') return ''
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (Array.isArray(value)) return value.map(text).join(' ')
  return value.props ? text(value.props.children) : ''
}
function plain(html: string) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim()
}
function includesElement(value: any, target: Host): boolean {
  if (value == null || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some(child => includesElement(child, target))
  if (value.type === target.tag && value.props === target.props) return true
  return includesElement(value.props?.children, target)
}
function ancestors(result: { hosts: Host[] }, target: Host) {
  return result.hosts.filter(host => host !== target && includesElement(host.props.children, target))
    .sort((a, b) => text(a.props.children).length - text(b.props.children).length)
}
function accessibleName(result: { hosts: Host[] }, host: Host): string {
  const label = result.hosts.find(candidate => candidate.tag === 'label' && candidate.props.htmlFor && candidate.props.htmlFor === host.props.id)
  if (label) return text(label.props.children).trim()
  if (host.props['aria-labelledby']) return String(host.props['aria-labelledby']).split(/\s+/).map(id =>
    text(result.hosts.find(candidate => candidate.props.id === id)?.props.children)).join(' ').trim()
  return String(host.props['aria-label'] ?? '').trim()
}
function labelledControl(result: { hosts: Host[] }, tag: string, label: RegExp): Host {
  const matches = result.hosts.filter(host => host.tag === tag && label.test(accessibleName(result, host)))
  assert.equal(matches.length, 1, `Exactly one associated ${tag} control for ${label}`)
  return matches[0]
}
function rangeFor(result: { hosts: Host[] }, metric: typeof metrics[number]) {
  const range = labelledControl(result, 'input', metric.label)
  assert.equal(range.props.type, 'range', `${metric.field} remains a range`)
  return range
}
function buttonFor(result: { hosts: Host[] }, name: RegExp) {
  const button = result.hosts.find(host => host.tag === 'button' && name.test(text(host.props.children).trim()))
  assert.ok(button, `Button matching ${name}`)
  return button
}
function assertFocus(host: Host) {
  assert.notEqual(host.props.tabIndex, -1)
  assert.match(host.props.className ?? '', /focus(?:-visible)?:/, 'Keyboard controls retain a visible focus treatment')
}
const cycleInfo = {
  ...getCyclePhase('2026-11-18', 28),
  dayOfCycle: 20, daysUntilNextPeriod: 9, label: 'Offline Luteal',
  description: 'Cycle description from the supplied phase, not a design fixture.',
  nutritionTip: 'Nutrition tip supplied by the actual phase calculation contract.',
  recoveryTip: 'Recovery tip supplied by the actual phase calculation contract.',
  supplementTip: 'Supplement tip supplied by the actual phase calculation contract.',
  trainingInsight: 'Training insight supplied by the actual phase calculation contract.',
}
let View: any
const baseProps = {
  form: baseForm, userType: 'athlete', alreadyCheckedIn: false,
  cycleInfo: null, showCycleSection: false, periodStartedToday: false,
  loading: false, saved: false, error: null,
  onUpdate() {}, onToggleTraining() {}, onSubmit() {},
  onPeriodStart: async () => {}, onPeriodUndo: async () => {},
}
function render(overrides: Record<string, any> = {}, reset = true) {
  if (reset) hooks.clear()
  hookIndex = 0; hosts = []
  const html = renderToStaticMarkup(React.createElement(View, { ...baseProps, ...overrides }))
  return { html, hosts: [...hosts] }
}
function scoreContainer(result: { html: string; hosts: Host[] }) {
  const label = result.hosts.filter(host => /check.in score preview/i.test(text(host.props.children)))
    .sort((a, b) => text(a.props.children).length - text(b.props.children).length)[0]
  assert.ok(label, 'Preview is explicitly labelled as the check-in score preview')
  const containers = [label, ...ancestors(result, label)]
  const container = containers.find(host => /\b\d+\b/.test(text(host.props.children)) && /Locked In|On Track|Dial It In|Red Flag/.test(text(host.props.children)))
  assert.ok(container, 'Score and readiness label are associated with the preview')
  return text(container.props.children).replace(/\s+/g, ' ')
}

await check('real UI exists and only safe presentation dependencies evaluate', () => {
  assert.ok(fs.existsSync(viewPath), 'AthleteCheckinView.tsx must exist; use --wait-ui=120 while UI work is pending')
  View = loadUi(viewPath).default
  assert.equal(typeof View, 'function')
  const result = render()
  assert.ok(result.hosts.some(host => host.tag === 'main'), 'Check-in has a main landmark')
  assert.equal(result.hosts.filter(host => host.tag === 'h1').length, 1)
  assert.match(plain(result.html), /daily check.in/i)
  assert.ok(!/bg-slate-900(?:\s|\b)/.test(result.hosts.find(host => host.tag === 'main')?.props.className ?? ''), 'Main uses the new light dashboard surface')
})

if (View) {
  await check('all six associated ranges bind dynamic state with exact bounds, endpoints, and numeric callbacks', () => {
    const updates: unknown[][] = []
    const form: Form = { ...baseForm, sleep: 1, energy: 2, soreness: 4, hunger: 6, stress: 8, hydration: 10 }
    const result = render({ form, onUpdate: (...args: unknown[]) => updates.push(args) })
    assert.equal(result.hosts.filter(host => host.tag === 'input' && host.props.type === 'range').length, 6)
    for (const metric of metrics) {
      const input = rangeFor(result, metric)
      assert.equal(Number(input.props.min), 1); assert.equal(Number(input.props.max), 10); assert.equal(Number(input.props.step), 1)
      assert.equal(input.props.value, form[metric.field], `${metric.field} uses the supplied value`)
      assert.equal(typeof input.props.onChange, 'function')
      assertFocus(input)
      const localCopy = ancestors(result, input).find(host => text(host.props.children).includes(metric.low) && text(host.props.children).includes(metric.high))
      assert.ok(localCopy, `${metric.field} retains its own endpoint text`)
      const descriptionIds = String(input.props['aria-describedby'] ?? '').split(/\s+/)
      const description = result.hosts.filter(host => descriptionIds.includes(host.props.id)).map(host => text(host.props.children)).join(' ')
      assert.ok(description.includes(metric.low) && description.includes(metric.high), `${metric.field} endpoints are described to assistive technology`)
      const copy = text(localCopy.props.children)
      assert.ok(copy.indexOf(metric.low) < copy.indexOf(metric.high), `${metric.field} retains low-to-high direction`)
      input.props.onChange({ target: { value: '9' }, currentTarget: { value: '9' } })
      assert.deepEqual(updates.at(-1), [metric.field, 9], `${metric.field} emits a number, not an input string`)
    }
    assert.equal(updates.length, 6)
    const changed = render({ form: { ...form, sleep: 10, hydration: 1 } })
    assert.equal(rangeFor(changed, metrics[0]).props.value, 10)
    assert.equal(rangeFor(changed, metrics[5]).props.value, 1)
  })

  await check('positive and inverted slider readiness directions remain distinct at 1, 3, 4, 6, 7, and 10', () => {
    for (const value of [1, 3, 4, 6, 7, 10]) {
      const form = { ...baseForm, ...Object.fromEntries(metrics.map(metric => [metric.field, value])) }
      const result = render({ form })
      for (const metric of metrics) {
        const input = rangeFor(result, metric)
        const expected = value <= 3 ? (metric.inverted ? 'green' : 'red') : value <= 6 ? '(?:amber|yellow)' : (metric.inverted ? 'red' : 'green')
        const output = result.hosts.find(host => host.tag === 'output' && host.props.htmlFor === input.props.id)
        assert.ok(output, `${metric.field} has an associated live numeric output`)
        assert.equal(text(output.props.children).replace(/\s+/g, ''), `${value}/10`)
        assert.match(output.props.className, new RegExp(`text-${expected}-`), `${metric.field} at ${value} has the correct readiness color, not a neighboring control's color`)
      }
    }
    const favorable: Form = { ...baseForm, sleep: 10, energy: 10, hydration: 10, soreness: 1, hunger: 1, stress: 1 }
    assert.equal(calculateCheckinScore(favorable), 100)
    const unfavorable: Form = { ...baseForm, sleep: 1, energy: 1, hydration: 1, soreness: 10, hunger: 10, stress: 10 }
    assert.equal(calculateCheckinScore(unfavorable), 0)
    for (const metric of metrics) {
      const before = { ...baseForm, [metric.field]: 1 }
      const after = { ...baseForm, [metric.field]: 10 }
      assert.equal(calculateCheckinScore(after) > calculateCheckinScore(before), !metric.inverted, `${metric.field} score direction is unchanged`)
    }
  })

  await check('athlete/member training options are unchanged, pressed-state driven, and toggle only their supplied option', () => {
    for (const [userType, options] of [['athlete', athleteOptions], ['member', memberOptions]] as const) {
      const toggles: string[] = []
      const selected = [options[0], options[2]]
      const result = render({ userType, form: { ...baseForm, trainingTypes: selected }, onToggleTraining: (type: string) => toggles.push(type) })
      const training = result.hosts.filter(host => host.tag === 'button' && host.props['aria-pressed'] !== undefined)
      assert.deepEqual(training.map(host => text(host.props.children).trim()), options)
      for (const button of training) {
        const option = text(button.props.children).trim()
        assert.equal(button.props.type, 'button', 'Training does not accidentally submit the form')
        assert.equal(button.props['aria-pressed'], selected.includes(option))
        assertFocus(button)
        button.props.onClick()
        assert.equal(toggles.at(-1), option)
      }
      assert.equal(toggles.length, options.length)
      assert.match(plain(result.html), userType === 'member' ? /activity today/i : /training today/i)
      const rerendered = render({ userType, form: { ...baseForm, trainingTypes: [options[1]] } })
      assert.equal(buttonFor(rerendered, new RegExp(`^${options[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)).props['aria-pressed'], true)
    }
  })

  await check('optional decimal body weight and journal notes keep associated labels, dynamic values, and string callbacks', () => {
    const updates: unknown[][] = []
    const result = render({ onUpdate: (...args: unknown[]) => updates.push(args) })
    const weight = labelledControl(result, 'input', /weight/i)
    assert.equal(weight.props.type, 'number'); assert.equal(weight.props.value, baseForm.bodyWeight)
    assert.ok(!weight.props.required && weight.props['aria-required'] !== true, 'Weight remains optional')
    assert.ok(weight.props.step === 'any' || (Number(weight.props.step) > 0 && Number(weight.props.step) <= 0.1), 'Decimal weight is accepted by native form validation')
    assertFocus(weight)
    weight.props.onChange({ target: { value: '162.75' }, currentTarget: { value: '162.75' } })
    assert.deepEqual(updates.at(-1), ['bodyWeight', '162.75'])
    weight.props.onChange({ target: { value: '' }, currentTarget: { value: '' } })
    assert.deepEqual(updates.at(-1), ['bodyWeight', ''])
    const notes = labelledControl(result, 'textarea', /journal|notes|thoughts/i)
    assert.equal(notes.props.value, baseForm.notes)
    assert.ok(!notes.props.required && notes.props['aria-required'] !== true, 'Notes remain optional')
    assertFocus(notes)
    notes.props.onChange({ target: { value: 'Changed offline note' }, currentTarget: { value: 'Changed offline note' } })
    assert.deepEqual(updates.at(-1), ['notes', 'Changed offline note'])
    assert.match(plain(result.html), /optional/i)
    const empty = render({ form: { ...baseForm, bodyWeight: '', notes: '' } })
    assert.equal(labelledControl(empty, 'input', /weight/i).props.value, '')
    assert.equal(labelledControl(empty, 'textarea', /journal|notes|thoughts/i).props.value, '')
  })

  await check('preview uses the actual unchanged weighted calculation and all readiness-zone boundaries', () => {
    // Independent business invariant, not a stub of the production calculator.
    const expected = (form: Form) => Math.round(((form.sleep - 1) * 0.235 + (10 - form.stress) * 0.235 +
      (form.energy - 1) * 0.175 + (10 - form.soreness) * 0.175 + (form.hydration - 1) * 0.12 + (10 - form.hunger) * 0.06) / 9 * 100)
    const targetScores = new Set([0, 49, 50, 69, 70, 84, 85, 100])
    const expectedLabels: Record<number, string> = {
      0: 'Red Flag', 49: 'Red Flag', 50: 'Dial It In', 69: 'Dial It In',
      70: 'On Track', 84: 'On Track', 85: 'Locked In', 100: 'Locked In',
    }
    const examples = new Map<number, Form>()
    // Bounded deterministic enumeration of native slider values; no services.
    outer: for (let sleep = 1; sleep <= 10; sleep++) for (let stress = 1; stress <= 10; stress++)
      for (let energy = 1; energy <= 10; energy++) for (let soreness = 1; soreness <= 10; soreness++)
        for (let hydration = 1; hydration <= 10; hydration++) for (let hunger = 1; hunger <= 10; hunger++) {
          const form = { ...baseForm, sleep, stress, energy, soreness, hydration, hunger }
          const score = calculateCheckinScore(form)
          if (targetScores.has(score) && !examples.has(score)) examples.set(score, form)
          if (examples.size === targetScores.size) break outer
        }
    assert.equal(examples.size, targetScores.size, 'Every exact zone boundary has an attainable slider fixture')
    for (const [score, form] of [...examples, [calculateCheckinScore(baseForm), baseForm]] as Array<[number, Form]>) {
      assert.equal(calculateCheckinScore(form), expected(form), 'Existing six business weights are unchanged')
      if (expectedLabels[score]) assert.equal(getZoneInfo(score).label, expectedLabels[score], `Original readiness-zone boundary at ${score}`)
      const result = render({ form })
      const preview = scoreContainer(result)
      assert.match(preview, new RegExp(`\\b${score}\\b`))
      assert.ok(preview.includes(getZoneInfo(score).label), `Readiness label at ${score}`)
    }
    const result = render()
    const copy = plain(result.html)
    assert.ok(!/nutrition component added|consistency in tracking nutrition/i.test(copy), 'Preview copy must not incorrectly claim meal logging changes the current wellness score')
    assert.match(copy, /preview|check.in score/i)
    // A 14-day streak belongs to the dashboard calculation, not this preview.
    assert.equal(calculateFuelScore(baseForm, null, 14), Math.min(100, calculateCheckinScore(baseForm) + 5))
    assert.ok(!/today.s (?:final )?fuel score/i.test(scoreContainer(result)), 'Check-in preview is not presented as the final streak-adjusted dashboard score')
  })

  await check('cycle content requires both opt-in and phase; supplied tips, period start and undo callbacks remain intact', async () => {
    for (const [showCycleSection, info] of [[false, null], [false, cycleInfo], [true, null]] as const) {
      const result = render({ showCycleSection, cycleInfo: info })
      assert.ok(!/cycle tracker/i.test(plain(result.html)))
      assert.ok(!result.hosts.some(host => host.tag === 'button' && /period started today|undo/i.test(text(host.props.children))))
      assert.ok(!plain(result.html).includes(cycleInfo.nutritionTip))
    }
    let starts = 0; let undos = 0
    const overrides = {
      showCycleSection: true, cycleInfo,
      onPeriodStart: async () => { starts++ }, onPeriodUndo: async () => { undos++ },
    }
    const result = render(overrides)
    const copy = plain(result.html)
    for (const field of ['description', 'nutritionTip', 'recoveryTip', 'supplementTip', 'trainingInsight'] as const) assert.ok(copy.includes(cycleInfo[field]), `${field} is rendered unchanged from props`)
    assert.ok(copy.includes(cycleInfo.label)); assert.match(copy, /Day 20/i); assert.match(copy, /9\s*d(?:ays)? until next period/i)
    const start = buttonFor(result, /period started today/i)
    assert.equal(start.props.type, 'button'); assertFocus(start)
    assert.ok(!result.hosts.some(host => host.tag === 'button' && /undo/i.test(text(host.props.children))))
    await start.props.onClick(); assert.equal(starts, 1); assert.equal(undos, 0)
    const started = render({ ...overrides, periodStartedToday: true })
    const undo = buttonFor(started, /undo/i)
    assert.equal(undo.props.type, 'button'); assertFocus(undo)
    await undo.props.onClick(); assert.equal(undos, 1); assert.equal(starts, 1)
  })

  await check('native form prevents navigation and calls submit once; loading disables fieldset, button, and pending resubmission', async () => {
    let submits = 0
    const onSubmit = () => { submits++ }
    const result = render({ onSubmit })
    const form = result.hosts.find(host => host.tag === 'form')
    assert.ok(form); assert.equal(typeof form.props.onSubmit, 'function')
    const submit = result.hosts.filter(host => host.tag === 'button' && host.props.type === 'submit')
    assert.equal(submit.length, 1)
    assert.ok(!submit[0].props.onClick, 'One form submission path, not duplicate click and native-submit callbacks')
    assert.match(text(submit[0].props.children), /save check.in/i); assertFocus(submit[0])
    let prevented = 0
    await form.props.onSubmit({ preventDefault() { prevented++ } })
    assert.equal(prevented, 1); assert.equal(submits, 1)
    assert.match(text(buttonFor(render({ alreadyCheckedIn: true }), /update check.in/i).props.children), /update check.in/i)
    const loading = render({ loading: true, onSubmit })
    const pendingForm = loading.hosts.find(host => host.tag === 'form')!
    const fieldset = loading.hosts.find(host => host.tag === 'fieldset')
    assert.ok(fieldset?.props.disabled, 'All interactive fields are disabled together during submission')
    const pendingButton = loading.hosts.find(host => host.tag === 'button' && host.props.type === 'submit')
    assert.equal(pendingButton?.props.disabled, true)
    assert.ok(pendingForm.props['aria-busy'] === true || pendingButton?.props['aria-busy'] === true || fieldset.props['aria-busy'] === true,
      'Pending submission is exposed to assistive technology')
    await pendingForm.props.onSubmit({ preventDefault() { prevented++ } })
    await pendingForm.props.onSubmit({ preventDefault() { prevented++ } })
    assert.equal(prevented, 3, 'Pending events still prevent document navigation')
    assert.equal(submits, 1, 'No duplicate callback while the loading UI is pending')
    for (const control of loading.hosts.filter(host => ['input', 'textarea'].includes(host.tag))) {
      assert.ok(ancestors(loading, control).some(host => host.tag === 'fieldset' && host.props.disabled) || control.props.disabled,
        'Every editable field is covered by the disabled pending fieldset')
    }
  })

  await check('failure is an accessible alert, saved is distinct, and dashboard back navigation is a real link', () => {
    const message = 'Offline save failure: please retry.'
    const error = render({ error: message })
    const alert = error.hosts.find(host => host.props.role === 'alert')
    assert.ok(alert); assert.ok(text(alert.props.children).includes(message))
    assert.ok(!plain(render({ error: null }).html).includes(message))
    const saved = render({ saved: true })
    assert.match(plain(saved.html), /check.in saved/i)
    assert.ok(!saved.hosts.some(host => host.tag === 'button' && host.props.type === 'submit'), 'Saved state does not leave an active save form')
    const result = render()
    const link = result.hosts.find(host => host.tag === 'a' && host.props.href === '/athlete/dashboard' && /back|dashboard/i.test(host.props['aria-label'] ?? text(host.props.children)))
    assert.ok(link, 'Back control uses actual /athlete/dashboard href, not a placeholder or pointer-only button')
    assertFocus(link)
    assert.ok(fs.existsSync(path.join(root, 'app/athlete/dashboard/page.tsx')))
  })
}

const pageSource = fs.readFileSync(pagePath, 'utf8')
const pageAst = ts.createSourceFile('page.tsx', pageSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
function walk(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node); ts.forEachChild(node, child => walk(child, visit))
}
function functionSource(name: string): string {
  let found = ''
  walk(pageAst, node => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) found = node.getText(pageAst)
  })
  assert.ok(found, `Actual page function ${name} exists`)
  return found
}
await check('page renders the actual view with live form/state/callbacks rather than example data', () => {
  let view: ts.JsxSelfClosingElement | ts.JsxOpeningElement | undefined
  walk(pageAst, node => {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(pageAst) === 'AthleteCheckinView') view = node
  })
  assert.ok(view, 'Page must actually render AthleteCheckinView')
  const attributes = new Map<string, ts.Expression | undefined>()
  for (const attr of view.attributes.properties) if (ts.isJsxAttribute(attr)) {
    assert.ok(attr.initializer && ts.isJsxExpression(attr.initializer), `${attr.name.getText(pageAst)} is a real expression`)
    attributes.set(attr.name.getText(pageAst), attr.initializer.expression)
  }
  for (const prop of ['form', 'userType', 'alreadyCheckedIn', 'cycleInfo', 'showCycleSection', 'periodStartedToday', 'loading', 'saved', 'error']) {
    assert.equal(attributes.get(prop)?.getText(pageAst), prop, `${prop} comes from actual page state`)
  }
  for (const prop of ['onUpdate', 'onToggleTraining', 'onSubmit', 'onPeriodStart', 'onPeriodUndo']) {
    const expression = attributes.get(prop)
    assert.ok(expression && (ts.isIdentifier(expression) || ts.isArrowFunction(expression)), `${prop} is wired to a real page handler`)
    if (ts.isArrowFunction(expression)) {
      let calls = false
      walk(expression, node => { if (ts.isCallExpression(node)) calls = true })
      assert.ok(calls, `${prop} is not a no-op design callback`)
    }
  }
  for (const [prop, handler] of [
    ['onUpdate', 'update'], ['onToggleTraining', 'toggleTraining'],
    ['onPeriodStart', 'handlePeriodStart'], ['onPeriodUndo', 'handlePeriodUndo'],
  ]) assert.equal(attributes.get(prop)?.getText(pageAst), handler, `${prop} is wired to the actual tested handler`)
  const submit = attributes.get('onSubmit')!
  const compiled = ts.transpileModule(`exports.callback = ${submit.getText(pageAst)}`, { compilerOptions }).outputText
  const actions: unknown[] = []
  const exports: any = {}
  new Function('exports', 'setError', 'handleSubmit', compiled)(exports,
    (value: unknown) => actions.push(['clearError', value]), () => actions.push(['submit']))
  exports.callback()
  assert.deepEqual(actions, [['clearError', null], ['submit']], 'Submit clears the old error and invokes the preserved save handler exactly once')
  assert.match(functionSource('handleSubmit'), /calculateCheckinScore/)
  assert.match(pageSource, /setForm\(/, 'Actual form changes/prefill are retained')
})

await check('actual update and training-toggle handlers preserve unrelated form state and support repeated add/remove', () => {
  let state: Form = { ...baseForm, trainingTypes: [...baseForm.trainingTypes] }
  const setForm = (update: Form | ((form: Form) => Form)) => { state = typeof update === 'function' ? update(state) : update }
  const compiled = ts.transpileModule(`${functionSource('update')}\n${functionSource('toggleTraining')}\nexports.handlers = { update, toggleTraining }`, { compilerOptions }).outputText
  const exports: any = {}
  new Function('exports', 'setForm', compiled)(exports, setForm)
  exports.handlers.update('sleep', 10)
  assert.deepEqual(state, { ...baseForm, sleep: 10 })
  exports.handlers.update('bodyWeight', '162.75')
  exports.handlers.update('notes', '')
  assert.equal(state.bodyWeight, '162.75'); assert.equal(state.notes, '')
  const beforeToggle = { ...state }
  exports.handlers.toggleTraining('game')
  assert.deepEqual(state, { ...beforeToggle, trainingTypes: ['practice', 'lift', 'game'] })
  exports.handlers.toggleTraining('practice')
  assert.deepEqual(state.trainingTypes, ['lift', 'game'])
  exports.handlers.toggleTraining('game')
  exports.handlers.toggleTraining('game')
  assert.deepEqual(state.trainingTypes, ['lift', 'game'], 'Repeated toggles do not create duplicate options')
  assert.equal(state.sleep, 10); assert.equal(state.bodyWeight, '162.75')
})

function loadHarness(athlete: Record<string, any> | null, existing: Record<string, any> | null, noUser = false) {
  let effect = ''
  walk(pageAst, node => {
    if (ts.isCallExpression(node) && node.expression.getText(pageAst) === 'useEffect') effect = node.arguments[0].getText(pageAst)
  })
  assert.ok(effect, 'Actual initial loader effect exists')
  const compiled = ts.transpileModule(`exports.effect = ${effect}`, { compilerOptions }).outputText
  const selects: Array<{ table: string; columns: string }> = []
  const filters: Array<{ table: string; values: unknown[] }> = []
  const phases: unknown[][] = []
  const state = {
    form: null as Form | null, userType: 'athlete', alreadyCheckedIn: false,
    showCycleSection: false, previousPeriodStart: null as string | null, cycleInfo: null as any,
  }
  const deps = {
    supabase: {
      auth: { getUser: async () => ({ data: { user: noUser ? null : { id: 'offline-user' } } }) },
      from: (table: string) => {
        assert.ok(['athletes', 'daily_checkins'].includes(table))
        const builder: any = {
          select: (columns: string) => { selects.push({ table, columns }); return builder },
          eq: (...values: unknown[]) => { filters.push({ table, values }); return builder },
          single: async () => ({ data: table === 'athletes' ? athlete : existing }),
          update: () => { throw new Error('Initial loader must never mutate records') },
          upsert: () => { throw new Error('Initial loader must never create check-ins') },
        }
        return builder
      },
    },
    getLocalDateString: () => '2026-12-07',
    getCyclePhase: (date: string, length: number) => { phases.push([date, length]); return getCyclePhase(date, length) },
    setForm: (value: Form) => { state.form = value },
    setUserType: (value: string) => { state.userType = value },
    setAlreadyCheckedIn: (value: boolean) => { state.alreadyCheckedIn = value },
    setShowCycleSection: (value: boolean) => { state.showCycleSection = value },
    setPreviousPeriodStart: (value: string) => { state.previousPeriodStart = value },
    setCycleInfo: (value: any) => { state.cycleInfo = value },
    fetch: forbiddenNetwork,
  }
  const exports: any = {}
  new Function('exports', ...Object.keys(deps), compiled)(exports, ...Object.values(deps))
  exports.effect()
  return { state, selects, filters, phases }
}
await check('actual loader reads only the signed-in athlete and today, preserving all existing check-in prefills', async () => {
  const athlete = { id: 'offline-athlete', user_type: 'member', cycle_tracking_enabled: false }
  const existing = {
    body_weight_lbs: 162.75, sleep_quality: 8, sleep_hours: 4, soreness: 1, energy: 10,
    hunger: 2, stress: 9, hydration_status: 6, training_type: 'gym workout, yoga/pilates', notes: 'Existing offline note',
  }
  const harness = loadHarness(athlete, existing); await flush()
  assert.deepEqual(harness.selects, [
    { table: 'athletes', columns: 'id, user_type, sex, cycle_tracking_enabled, last_period_start, avg_cycle_length' },
    { table: 'daily_checkins', columns: '*' },
  ])
  assert.deepEqual(harness.filters, [
    { table: 'athletes', values: ['profile_id', 'offline-user'] },
    { table: 'daily_checkins', values: ['athlete_id', 'offline-athlete'] },
    { table: 'daily_checkins', values: ['date', '2026-12-07'] },
  ])
  assert.equal(harness.state.userType, 'member'); assert.equal(harness.state.alreadyCheckedIn, true)
  assert.deepEqual(harness.state.form, {
    bodyWeight: '162.75', sleep: 8, soreness: 1, energy: 10, hunger: 2, stress: 9,
    hydration: 6, trainingTypes: ['gym workout', 'yoga/pilates'], notes: 'Existing offline note',
  })
  for (const [sleep_hours, expectedSleep] of [[1, 1], [7, 7], [15, 10]]) {
    const legacy = loadHarness(athlete, { sleep_hours }); await flush()
    assert.deepEqual(legacy.state.form, {
      bodyWeight: '', sleep: expectedSleep, soreness: 5, energy: 5, hunger: 5,
      stress: 5, hydration: 5, trainingTypes: [], notes: '',
    }, 'Legacy sleep conversion is clamped and absent optional fields retain their defaults')
  }
  const absent = loadHarness(athlete, null); await flush()
  assert.equal(absent.state.alreadyCheckedIn, false); assert.equal(absent.state.form, null)
  const missing = loadHarness(null, existing); await flush()
  assert.equal(missing.selects.length, 1); assert.equal(missing.state.form, null)
  const anonymous = loadHarness(athlete, existing, true); await flush()
  assert.deepEqual(anonymous.selects, []); assert.equal(anonymous.state.form, null)
})
await check('actual cycle loader requires opt-in plus a start date and preserves supplied/default average cycle lengths', async () => {
  for (const values of [
    { cycle_tracking_enabled: false, last_period_start: '2026-11-18' },
    { cycle_tracking_enabled: true, last_period_start: null },
  ]) {
    const harness = loadHarness({ id: 'offline-athlete', ...values }, null); await flush()
    assert.equal(harness.state.showCycleSection, false); assert.equal(harness.state.cycleInfo, null)
    assert.deepEqual(harness.phases, [])
  }
  for (const [average, expectedLength] of [[31, 31], [null, 28]]) {
    const harness = loadHarness({
      id: 'offline-athlete', cycle_tracking_enabled: true, last_period_start: '2026-11-18', avg_cycle_length: average,
    }, null)
    await flush()
    assert.equal(harness.state.showCycleSection, true)
    assert.equal(harness.state.previousPeriodStart, '2026-11-18')
    assert.deepEqual(harness.phases, [['2026-11-18', expectedLength]])
    assert.ok(harness.state.cycleInfo?.nutritionTip && harness.state.cycleInfo?.recoveryTip)
  }
})

function periodHarness(options: { noUser?: boolean; noCycle?: boolean; alreadyStarted?: boolean; noPrevious?: boolean; dayOfCycle?: number } = {}) {
  const writes: Array<{ table: string; payload: unknown; filter: unknown[] }> = []
  const phases: unknown[][] = []
  const state = { cycleInfo: null as any, periodStartedToday: !!options.alreadyStarted }
  const deps = {
    cycleInfo: options.noCycle ? null : { ...cycleInfo, dayOfCycle: options.dayOfCycle ?? 6, daysUntilNextPeriod: 26 },
    periodStartedToday: !!options.alreadyStarted,
    previousPeriodStart: options.noPrevious ? null : '2026-11-18',
    supabase: {
      auth: { getUser: async () => ({ data: { user: options.noUser ? null : { id: 'offline-user' } } }) },
      from: (table: string) => ({ update: (payload: unknown) => ({ eq: async (...filter: unknown[]) => {
        writes.push({ table, payload, filter }); return { error: null }
      } }) }),
    },
    getLocalDateString: () => '2026-12-07',
    getCyclePhase: (date: string, length: number) => { phases.push([date, length]); return getCyclePhase(date, length) },
    setCycleInfo: (value: any) => { state.cycleInfo = value },
    setPeriodStartedToday: (value: boolean) => { state.periodStartedToday = value },
    fetch: forbiddenNetwork,
  }
  const compiled = ts.transpileModule(`${functionSource('handlePeriodStart')}\n${functionSource('handlePeriodUndo')}\nexports.handlers = { handlePeriodStart, handlePeriodUndo }`, { compilerOptions }).outputText
  const exports: any = {}
  new Function('exports', ...Object.keys(deps), compiled)(exports, ...Object.values(deps))
  return { ...exports.handlers, writes, phases, state }
}
await check('actual period start/undo only update the signed-in profile start date and retain the original cycle-length formula', async () => {
  const start = periodHarness()
  await start.handlePeriodStart()
  assert.deepEqual(start.writes, [{ table: 'athletes', payload: { last_period_start: '2026-12-07' }, filter: ['profile_id', 'offline-user'] }])
  assert.deepEqual(start.phases, [['2026-12-07', 31]])
  assert.equal(start.state.periodStartedToday, true); assert.ok(start.state.cycleInfo)
  const undo = periodHarness({ alreadyStarted: true })
  await undo.handlePeriodUndo()
  assert.deepEqual(undo.writes, [{ table: 'athletes', payload: { last_period_start: '2026-11-18' }, filter: ['profile_id', 'offline-user'] }])
  assert.deepEqual(undo.phases, [['2026-11-18', 31]])
  assert.equal(undo.state.periodStartedToday, false)
  const fallback = periodHarness({ dayOfCycle: 0 })
  await fallback.handlePeriodStart()
  assert.deepEqual(fallback.phases, [['2026-12-07', 28]])
  for (const options of [{ noUser: true }, { noCycle: true }]) {
    const harness = periodHarness(options)
    await harness.handlePeriodStart(); await harness.handlePeriodUndo()
    assert.deepEqual(harness.writes, []); assert.deepEqual(harness.phases, [])
  }
  const duplicate = periodHarness({ alreadyStarted: true }); await duplicate.handlePeriodStart()
  assert.deepEqual(duplicate.writes, [])
  const noPrevious = periodHarness({ noPrevious: true }); await noPrevious.handlePeriodUndo()
  assert.deepEqual(noPrevious.writes, [])
})

function saveHarness(formOverrides: Partial<Form> = {}, options: { noUser?: boolean; noAthlete?: boolean } = {}) {
  const handler = functionSource('handleSubmit')
  const compiled = ts.transpileModule(`${handler}\nexports.submit = handleSubmit`, { compilerOptions }).outputText
  const form: Form = { ...baseForm, ...formOverrides }
  const state = { loading: false, saved: false, error: null as string | null }
  const routes: string[] = []
  const selects: Array<{ table: string; columns: string }> = []
  const filters: unknown[][] = []
  const writes: Array<{ table: string; payload: Record<string, unknown>; options: unknown }> = []
  const reports: Array<{ url: string; init: any }> = []
  let finishWrite!: (value: { error: null | { code?: string; message?: string } }) => void
  const response = new Promise(resolve => { finishWrite = resolve })
  const deps = {
    form, loading: false,
    supabase: {
      auth: { getUser: async () => ({ data: { user: options.noUser ? null : { id: 'offline-user' } } }) },
      from: (table: string) => {
        assert.ok(['athletes', 'daily_checkins'].includes(table), `Unexpected table: ${table}`)
        const builder: any = {
          select: (columns: string) => { selects.push({ table, columns }); return builder },
          eq: (...values: unknown[]) => { filters.push(values); return builder },
          single: async () => ({ data: options.noAthlete ? null : { id: 'offline-athlete' } }),
          upsert: (payload: Record<string, unknown>, writeOptions: unknown) => {
            writes.push({ table, payload, options: writeOptions }); return response
          },
        }
        return builder
      },
    },
    router: { push: (url: string) => routes.push(url) },
    setLoading: (value: boolean) => { state.loading = value },
    setSaved: (value: boolean) => { state.saved = value },
    setError: (value: string | null) => { state.error = value },
    getLocalDateString: () => '2026-12-07',
    calculateCheckinScore,
    // Captured in memory: application error reporting never hits a real route.
    fetch: async (url: string, init: any) => { reports.push({ url, init }); return {} },
    setTimeout: () => { throw new Error('Save must not add artificial navigation timers') },
    window: Object.freeze({ location: Object.freeze({ href: '' }) }),
    console: { error() {} },
  }
  const exports: any = {}
  new Function('exports', ...Object.keys(deps), compiled)(exports, ...Object.values(deps))
  return { form, state, routes, selects, filters, writes, reports, finishWrite, submit: exports.submit as () => Promise<void> }
}
function expectedPayload(form: Form) {
  return {
    athlete_id: 'offline-athlete', date: '2026-12-07', body_weight_lbs: parseFloat(form.bodyWeight) || null,
    sleep_hours: Math.round((3 + (form.sleep - 1) * 0.67) * 10) / 10,
    sleep_quality: form.sleep, soreness: form.soreness, energy: form.energy, hunger: form.hunger,
    stress: form.stress, hydration_status: form.hydration,
    training_type: form.trainingTypes.length ? form.trainingTypes.join(', ') : null,
    notes: form.notes || null, wellness_score: calculateCheckinScore(form),
  }
}
await check('actual handleSubmit preserves the full athlete/date-scoped decimal-weight payload and waits for success', async () => {
  const harness = saveHarness()
  const pending = harness.submit()
  await flush()
  assert.equal(harness.state.loading, true); assert.equal(harness.state.saved, false)
  assert.deepEqual(harness.routes, [])
  assert.deepEqual(harness.selects, [{ table: 'athletes', columns: 'id' }])
  assert.deepEqual(harness.filters, [['profile_id', 'offline-user']])
  assert.equal(harness.writes.length, 1)
  assert.deepEqual(harness.writes[0], {
    table: 'daily_checkins', payload: expectedPayload(harness.form), options: { onConflict: 'athlete_id,date' },
  })
  assert.equal(harness.writes[0].payload.body_weight_lbs, 155.5)
  assert.equal(harness.writes[0].payload.wellness_score, calculateCheckinScore(baseForm), 'Real score, not the legacy test stub of 73')
  harness.finishWrite({ error: null }); await pending
  assert.equal(harness.state.saved, true); assert.equal(harness.state.loading, false)
  assert.deepEqual(harness.routes, ['/athlete/dashboard'])
  assert.deepEqual(harness.reports, [])
})
await check('actual optional blank fields stay null; all slider boundaries preserve sleep compatibility and genuine zero score', async () => {
  for (const sleep of [1, 2, 5, 7, 9, 10]) {
    const harness = saveHarness({ bodyWeight: '', notes: '', trainingTypes: [], sleep })
    const pending = harness.submit(); await flush()
    assert.deepEqual(harness.writes[0].payload, expectedPayload(harness.form))
    for (const field of ['body_weight_lbs', 'notes', 'training_type']) assert.equal(harness.writes[0].payload[field], null)
    harness.finishWrite({ error: null }); await pending
  }
  const zero = saveHarness({ sleep: 1, energy: 1, hydration: 1, soreness: 10, hunger: 10, stress: 10 })
  const pending = zero.submit(); await flush()
  assert.equal(zero.writes[0].payload.wellness_score, 0)
  zero.finishWrite({ error: null }); await pending
  assert.equal(zero.state.saved, true)
})
await check('actual submit has no writes without user/profile and never navigates to success on an upsert error', async () => {
  const anonymous = saveHarness({}, { noUser: true })
  await anonymous.submit()
  assert.deepEqual(anonymous.routes, ['/login']); assert.deepEqual(anonymous.writes, [])
  assert.deepEqual(anonymous.selects, [])
  const missing = saveHarness({}, { noAthlete: true })
  await missing.submit()
  assert.deepEqual(missing.routes, []); assert.deepEqual(missing.writes, [])
  assert.equal(missing.state.saved, false); assert.equal(missing.state.loading, false)
  assert.match(missing.state.error ?? '', /no athlete profile/i)
  for (const error of [
    { code: '42501', message: 'policy rejection' }, { code: '23503', message: 'foreign key failure' },
    { code: '23514', message: 'constraint failure' }, { code: 'OFFLINE', message: 'offline simulated failure' },
  ]) {
    const harness = saveHarness()
    const pending = harness.submit(); await flush()
    assert.equal(harness.state.loading, true); assert.deepEqual(harness.routes, [])
    harness.finishWrite({ error }); await pending
    assert.equal(harness.state.saved, false); assert.equal(harness.state.loading, false)
    assert.ok(harness.state.error); assert.deepEqual(harness.routes, [])
    assert.equal(harness.writes.length, 1)
    for (const report of harness.reports) assert.equal(report.url, '/api/error-report', 'Error reporting is only captured in local memory')
  }
})

globalThis.fetch = originalFetch
console.log(`Check-in redesign guardrails: ${passed} passed, ${failed} failed. Offline SSR and extracted handlers only; effects/services/network disabled.`)
if (failed) process.exitCode = 1
