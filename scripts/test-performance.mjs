import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const suites = ['athlete-dashboard', 'chat', 'coach', 'history', 'navigation']
for (const suite of suites) {
  const file = `scripts/test-${suite}-performance.mts`
  console.log(`\nRunning ${file}`)
  const result = spawnSync(process.execPath, ['--experimental-strip-types', file], {
    cwd: projectRoot,
    stdio: 'inherit',
    env: { ...process.env, TZ: process.env.TZ || 'America/Chicago' },
  })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status || 1)
}
console.log('\nAll performance guardrails passed.')
