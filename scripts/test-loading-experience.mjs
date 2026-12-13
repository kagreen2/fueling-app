import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const root = fileURLToPath(new URL('../', import.meta.url))
const source = file => fs.readFileSync(path.join(root, file), 'utf8')
const modules = new Map()
function load(file) {
  if (modules.has(file)) return modules.get(file)
  const fixtureModule = { exports: {} }
  const compiled = ts.transpileModule(source(file), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  const localRequire = name => name.startsWith('@/components/ui/') ? load(`${name.slice(2)}.tsx`) : require(name)
  vm.runInNewContext(compiled, { module: fixtureModule, exports: fixtureModule.exports, require: localRequire }, { filename: file })
  modules.set(file, fixtureModule.exports)
  return fixtureModule.exports
}
const RouteLoading = load('components/ui/RouteLoading.tsx').default
for (const props of [{}, { appearance: 'light' }, { compact: true }, { compact: true, label: 'Verifying access' }]) {
  const markup = renderToStaticMarkup(React.createElement(RouteLoading, props))
  assert.ok(markup.includes('bg-[#f6f7fa]'), 'loading defaults to the approved light background')
  assert.ok(!/bg-(?:slate-900|zinc-950|black)/.test(markup), 'active loading is never a black screen')
  assert.ok(markup.includes('role="status"') && markup.includes('aria-busy="true"'), 'loading is announced accessibly')
  assert.ok(markup.includes('motion-safe:animate-pulse'), 'animation honors reduced motion')
  assert.ok(markup.includes('58,0 10,90 45,90 42,160 90,65 55,65 58,0'), 'the official bolt is retained')
  assert.ok(markup.includes('var(--font-geist-sans)'), 'loading uses the app font')
  if (props.label) assert.ok(markup.includes(props.label))
}
const loading = source('components/ui/RouteLoading.tsx')
assert.ok(!/setTimeout|setInterval|useEffect|fetch\(|supabase/.test(loading), 'loading UI has no timers, private reads or deferred rendering')
const routes = ['app/loading.tsx', 'app/athlete/loading.tsx', 'app/coach/loading.tsx', 'app/admin/loading.tsx']
for (const file of routes) {
  const text = source(file)
  assert.ok(text.includes('@/components/ui/RouteLoading'), `${file} uses the shared immediate fallback`)
  assert.ok(!text.includes('appearance="dark"'), `${file} does not opt into the old dark variant`)
}
for (const file of ['app/athlete/dashboard/loading.tsx', 'app/athlete/checkin/loading.tsx']) {
  const markup = renderToStaticMarkup(React.createElement(load(file).default))
  assert.ok(markup.includes('bg-[#f6f7fa]') && markup.includes('role="status"'), `${file} keeps its dedicated accessible light skeleton`)
  assert.ok(!/bg-(?:slate-900|zinc-950|black)/.test(markup), `${file} never paints a black fallback`)
  assert.ok(!/setTimeout|setInterval|fetch\(|supabase/.test(source(file)), `${file} never delays or fetches private records`)
}
const manifest = JSON.parse(source('public/manifest.json'))
assert.equal(manifest.background_color, '#f6f7fa')
assert.equal(manifest.theme_color, '#f6f7fa')
assert.equal(manifest.start_url, '/', 'PWA launch routing stays unchanged')
const layout = source('app/layout.tsx')
assert.ok(layout.includes('themeColor: "#f6f7fa"'))
assert.ok(layout.includes('statusBarStyle: "default"'))
assert.match(source('app/globals.css'), /html,\s*body\s*\{[^}]*background-color:\s*#f6f7fa/s)
assert.ok(source('app/page.tsx').includes('return <RouteLoading compact />'), 'installed-app startup uses the light prompt')
assert.ok(!source('app/offline/page.tsx').includes('bg-slate-900'), 'network fallback stays light')
assert.ok(source('public/sw.js').includes('fuel-different-v2-light-loading'), 'the old app-shell cache is replaced on service-worker update')
let auditedBranches = 0
function scan(directory) {
  for (const entry of fs.readdirSync(path.join(root, directory), { withFileTypes: true })) {
    const file = `${directory}/${entry.name}`
    if (entry.isDirectory()) { scan(file); continue }
    if (!['page.tsx', 'layout.tsx', 'loading.tsx'].includes(entry.name)) continue
    const text = source(file)
    assert.ok(!/<RouteLoading\b[^>]*appearance=["']dark["']/.test(text), `${file} never requests a dark loading screen`)
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    function visit(node) {
      if (ts.isIfStatement(node) && /loading|checking|isPWA/i.test(node.expression.getText(tree))) {
        const branch = node.thenStatement
        const returns = ts.isBlock(branch) ? branch.statements.filter(ts.isReturnStatement) : ts.isReturnStatement(branch) ? [branch] : []
        for (const returned of returns) {
          let expression = returned.expression
          while (expression && ts.isParenthesizedExpression(expression)) expression = expression.expression
          if (!expression || (!ts.isJsxElement(expression) && !ts.isJsxSelfClosingElement(expression))) continue
          auditedBranches++
          assert.ok(!/(?:bg-(?:slate-900|slate-950|zinc-950|black)|from-slate-900)/.test(expression.getText(tree)), `${file} has no dark waiting-screen return`)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(tree)
  }
}
scan('app')
assert.ok(auditedBranches >= 20, 'active route loading branches were actually checked')
console.log(`Audited ${auditedBranches} active route loading returns; no dark waiting screens.`)
console.log('Loading experience guardrails passed: light route/startup defaults, official bolt, Geist, status announcements, reduced motion, no UI wait timers, splash colors, and app-shell cache refresh. No live services or accounts used.')
