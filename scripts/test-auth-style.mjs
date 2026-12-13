import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import vm from 'node:vm'

const root = path.resolve(new URL('..', import.meta.url).pathname)
const require = createRequire(path.join(root, 'package.json'))
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const source = file => readFileSync(path.join(root, file), 'utf8')
const baseline = file => execFileSync('git', ['show', `c6bfad1588b48033369f55c6ff9df2484a9544db:${file}`], { cwd: root, encoding: 'utf8' })
const hook = text => text.split('export function useAuthCaptcha()')[1].split('export function AuthCaptcha')[0]
assert.equal(hook(source('components/AuthCaptcha.tsx')), hook(baseline('components/AuthCaptcha.tsx')), 'CAPTCHA verification, consumption and retry hook must remain unchanged')
assert.equal(source('components/ui/LightningBolt.tsx'), baseline('components/ui/LightningBolt.tsx'), 'The official brand bolt must not be replaced or redrawn')

let org = { name: 'Fuel Different', logo_url: null }
const cache = new Map()
function load(file) {
  if (cache.has(file)) return cache.get(file)
  const compiled = ts.transpileModule(source(file), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText
  const testModule = { exports: {} }
  const localRequire = name => {
    if (name === '@/lib/organizations') return { useOrganization: () => ({ org, isDefault: !org.logo_url }) }
    if (name === '@marsidev/react-turnstile') return { Turnstile: props => React.createElement('div', { 'data-theme': props.options.theme, 'data-size': props.options.size, 'data-refresh': props.options.refreshExpired, 'data-retry': props.options.retry, 'data-response-field': String(props.options.responseField) }) }
    if (name.startsWith('@/')) {
      const stem = name.slice(2)
      return load(stem === 'components/athlete-ui' ? `${stem}.tsx` : `${stem}.tsx`)
    }
    return require(name)
  }
  vm.runInNewContext(compiled, { module: testModule, exports: testModule.exports, require: localRequire, process: { env: { NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'offline-public-key' } } }, { filename: file })
  cache.set(file, testModule.exports)
  return testModule.exports
}
const { AuthCaptcha } = load('components/AuthCaptcha.tsx')
const captcha = { enabled: true, widgetKey: 0, error: 'Offline sample security error', retry() {}, attachWidget() {}, onScriptError() {}, onSuccess() {}, onExpire() {}, onError() {} }
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props))
assert.equal(render(AuthCaptcha, { captcha: { ...captcha, enabled: false } }), '')
const dark = render(AuthCaptcha, { captcha })
const light = render(AuthCaptcha, { captcha, appearance: 'light' })
assert.ok(dark.includes('data-theme="dark"') && dark.includes('text-red-400'))
assert.ok(light.includes('data-theme="light"') && light.includes('text-red-800') && light.includes('min-h-11'))
for (const html of [dark, light]) {
  assert.ok(html.includes('data-size="compact"'))
  assert.ok(html.includes('data-refresh="manual"'))
  assert.ok(html.includes('data-retry="never"'))
  assert.ok(html.includes('data-response-field="false"'))
  assert.ok(html.includes('Retry security check'))
}
const OrgBrand = load('components/OrgBrand.tsx').default
assert.ok(render(OrgBrand, {}).includes('font-bold text-white'))
const brand = render(OrgBrand, { appearance: 'light' })
assert.ok(brand.includes('font-black tracking-tight text-slate-950'))
assert.ok(brand.includes('58,0 10,90 45,90 42,160 90,65 55,65 58,0'))
org = { name: 'Sample Academy', logo_url: '/sample-logo.svg' }
const custom = render(OrgBrand, { appearance: 'light' })
assert.ok(custom.includes('Sample Academy logo') && custom.includes('/sample-logo.svg'))
assert.ok(!custom.includes('<polygon'))
org = { name: 'Fuel Different', logo_url: null }
const Shell = load('components/AuthPageShell.tsx').default
const shell = render(Shell, { title: 'Welcome back', subtitle: 'Sign in to your account', children: React.createElement('form', null, 'Sample form') })
assert.ok(shell.includes('bg-[#f6f7fa]') && shell.includes('--font-geist-sans') && shell.includes('color-scheme:light'))
assert.ok(shell.includes('font-black') && shell.includes('FUEL DIFFERENT') && shell.includes('Sample form'))
console.log('Auth presentation regressions passed: official bolt unchanged; dark defaults preserved; light branding, CAPTCHA appearance and shared shell verified; CAPTCHA controller unchanged. No external requests or authentication actions executed.')
