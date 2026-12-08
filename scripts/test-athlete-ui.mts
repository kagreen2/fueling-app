/** Offline tests of the actual athlete-only primitives; no services or application effects run. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const source = fs.readFileSync(path.join(root, 'components/athlete-ui.tsx'), 'utf8')
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
const module = { exports: {} as Record<string, any> }
new Function('require', 'module', 'exports', code)((name: string) => {
  assert.ok(['react', 'react/jsx-runtime', 'clsx', 'tailwind-merge'].includes(name), `No service dependency permitted: ${name}`)
  return require(name)
}, module, module.exports)
const ui = module.exports
let passed = 0
function check(name: string, fn: () => void) { fn(); passed++; console.log(`PASS ${name}`) }
function render(name: string, props: Record<string, any>) { return renderToStaticMarkup(React.createElement(ui[name], props)) }

check('athlete primary action uses lime with dark text, visible focus and touch size', () => {
  const element = ui.Button({ children: 'Save' })
  assert.match(element.props.className, /bg-\[#AAFF00\]/)
  assert.match(element.props.className, /text-slate-950/)
  assert.match(element.props.className, /min-h-11/)
  assert.match(element.props.className, /focus-visible:ring-2/)
})
check('button preserves native type, events, ARIA and data attributes', () => {
  const handler = () => {}
  const element = ui.Button({ children: 'Continue', type: 'button', onClick: handler, 'aria-label': 'Continue setup', 'data-flow': 'athlete' })
  assert.equal(element.props.onClick, handler)
  assert.equal(element.props.type, 'button')
  assert.equal(element.props['aria-label'], 'Continue setup')
  assert.equal(element.props['data-flow'], 'athlete')
})
check('pending and disabled actions remain unavailable, with explicit pending feedback', () => {
  assert.equal(ui.Button({ children: 'Save', isLoading: true }).props.disabled, true)
  assert.equal(ui.Button({ children: 'Save', disabled: true }).props.disabled, true)
  const html = render('Button', { children: 'Save', isLoading: true })
  assert.match(html, /aria-busy="true"/)
  assert.match(html, /role="status"/)
  assert.match(html, /Loading/)
})
check('all secondary and destructive button variants preserve their intended semantics', () => {
  assert.match(ui.Button({ children: 'Cancel', variant: 'secondary' }).props.className, /bg-white/)
  assert.match(ui.Button({ children: 'Back', variant: 'ghost' }).props.className, /text-purple-600/)
  assert.match(ui.Button({ children: 'Remove', variant: 'danger' }).props.className, /bg-red-700/)
})
check('className overrides merge predictably instead of leaving conflicting Tailwind styles', () => {
  const className = ui.Button({ children: 'Choose', className: 'bg-purple-600 text-white' }).props.className
  assert.match(className, /bg-purple-600/)
  assert.doesNotMatch(className, /bg-\[#AAFF00\]/)
  assert.doesNotMatch(className, /text-slate-950/)
})
check('white athlete card retains optional click callback and keyboard activation', () => {
  let calls = 0
  const element = ui.Card({ children: 'Open', onClick: () => { calls++ } })
  assert.match(element.props.className, /bg-white/)
  assert.equal(element.props.tabIndex, 0)
  assert.equal(element.props.role, 'button')
  let prevented = 0
  const target = {}
  element.props.onKeyDown({ key: 'Enter', target, currentTarget: target, preventDefault: () => { prevented++ } })
  element.props.onKeyDown({ key: ' ', target, currentTarget: target, preventDefault: () => { prevented++ } })
  element.props.onClick()
  assert.equal(calls, 3)
  assert.equal(prevented, 2)
  element.props.onKeyDown({ key: 'Enter', target: {}, currentTarget: target, preventDefault: () => {} })
  assert.equal(calls, 3, 'Nested controls do not trigger card activation')
})
check('noninteractive cards do not introduce a redundant tab stop', () => {
  const element = ui.Card({ children: 'Summary' })
  assert.equal(element.props.tabIndex, undefined)
  assert.equal(element.props.role, undefined)
  assert.equal(element.props.onKeyDown, undefined)
})
check('input label, error, optional field, bounds and native values stay connected', () => {
  const html = render('Input', { id: 'weight', label: 'Weight (optional)', error: 'Enter a valid value', type: 'number', min: 1, max: 999, step: 0.1, defaultValue: '155.5' })
  for (const expected of ['for="weight"', 'id="weight"', 'aria-invalid="true"', 'aria-describedby="weight-help"', 'role="alert"', 'value="155.5"', 'step="0.1"', 'min="1"', 'max="999"']) assert.ok(html.includes(expected), expected)
  assert.doesNotMatch(html, /required=/)
})
check('generated IDs link multiple form controls without collisions', () => {
  const html = renderToStaticMarkup(React.createElement('div', {}, React.createElement(ui.Input, { label: 'First' }), React.createElement(ui.Input, { label: 'Second' })))
  const labels = [...html.matchAll(/for="([^"]+)"/g)].map(match => match[1])
  assert.equal(new Set(labels).size, 2)
  labels.forEach(id => assert.ok(html.includes(`id="${id}"`)))
})
check('select keeps empty choice and submitted values rather than substituting labels', () => {
  const html = render('Select', { id: 'choice', label: 'Training type', defaultValue: 'lift', options: [{ value: 'lift', label: 'Strength training' }] })
  assert.match(html, /for="choice"/)
  assert.match(html, /value=""/)
  assert.match(html, /value="lift" selected=""/)
  assert.match(html, /Strength training/)
})
check('textarea supports native behavior and associated accessible errors', () => {
  const html = render('TextArea', { id: 'notes', label: 'Journal', error: 'Please review', maxLength: 1500, defaultValue: 'Original notes' })
  assert.match(html, /for="notes"/)
  assert.match(html, /aria-describedby="notes-error"/)
  assert.match(html, /maxLength="1500"/i)
  assert.match(html, /Original notes/)
})
check('stat card preserves real value, unit and semantic trend', () => {
  const html = render('StatCard', { label: 'Protein', value: 107, unit: 'g', trend: 'down', trendValue: '8 g', color: 'purple' })
  for (const text of ['Protein', '107', '8 g', 'text-purple-600', 'text-red-800']) assert.ok(html.includes(text), text)
})
check('ring displays actual value while safely limiting visual arc only', () => {
  const html = render('ProgressRing', { percentage: 150, value: 150, unit: '%', label: 'Daily hydration', size: 120, strokeWidth: 8 })
  assert.match(html, /stroke-dashoffset="0"/)
  assert.match(html, />150</)
  assert.match(html, /Daily hydration/)
  assert.match(html, /stroke="#e2e8f0"/)
})
check('coach/admin shared primitive defaults remain dark and opt-in athlete module has no global CSS', () => {
  for (const [file, expected] of [['Card.tsx', 'bg-slate-800'], ['Button.tsx', 'bg-purple-600'], ['Input.tsx', 'bg-slate-700'], ['ProgressRing.tsx', '#334155']]) {
    assert.ok(fs.readFileSync(path.join(root, 'components/ui', file), 'utf8').includes(expected), `${file} default remains unchanged`)
  }
  assert.doesNotMatch(source, /globals\.css|document\.|window\.|createClient|supabase|fetch\(/)
})
console.log(`\n${passed} athlete-only primitive checks passed.`)
