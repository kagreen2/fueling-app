/* eslint-disable @typescript-eslint/no-explicit-any -- AST harness evaluates the actual component functions with offline dependencies. */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { setImmediate as nextTask } from 'node:timers/promises'
import ts from 'typescript'
import { createClient } from '@supabase/supabase-js'
import {
  HISTORY_COLUMNS, HISTORY_DAY_BATCH_SIZE, HISTORY_PAGE_SIZE,
  createHistoryRequestPool, formatHistoryDate, formatHistoryTime,
  groupHistoryMeals, historyPageFilter, historySearchFilter,
  isWithinLoadedHistory, loadCompleteHistoryPage, matchesHistorySearch, mergeHistoryRows,
  type HistoryRequest,
} from '../lib/performance/history-performance.ts'

function meal(id: string, date: string | null = '2026-12-02') {
  return {
    id, athlete_id: 'athlete-1', date, logged_at: '2026-12-02T12:00:00Z', created_at: '2026-12-02T12:00:00Z',
    meal_title: 'Rice bowl', description: '1 cup rice', photo_url: 'https://example.invalid/meal.jpg',
    calories: 500, protein: 30, carbs: 70, fat: 12, confidence: 'high',
    ai_feedback: 'Keep protein consistent', ai_next_step: 'Add vegetables', meal_type: 'lunch',
  }
}
function fixture(rows: ReturnType<typeof meal>[]) {
  const requests: HistoryRequest[] = []
  const batches: string[][] = []
  return {
    requests, batches,
    fetchRows: async (request: HistoryRequest) => {
      requests.push(request)
      let selected = rows
      if (request.boundary) selected = selected.filter(row => row.date === request.boundary!.date)
      else if (request.cursor) selected = selected.filter(row => row.date === null || row.date < request.cursor!.date!)
      const batch = selected.slice(request.offset, request.offset + request.limit)
      batches.push(batch.map(row => row.id))
      return batch
    },
  }
}

const largeDay = [
  ...Array.from({ length: 45 }, (_, i) => meal(`new-${i}`, '2026-12-02')),
  ...Array.from({ length: 1205 }, (_, i) => meal(`boundary-${i}`, '2026-12-01')),
  ...Array.from({ length: 10 }, (_, i) => meal(`old-${i}`, '2020-01-01')),
  ...Array.from({ length: 3 }, (_, i) => meal(`undated-${i}`, null)),
]
const dataset = fixture(largeDay)
const first = await loadCompleteHistoryPage(dataset.fetchRows)
assert.equal(first.rows.length, 1250, 'finish a day even if it exceeds the server default row cap')
assert.equal(first.rows.filter(row => row.date === '2026-12-01').length, 1205)
assert.ok(first.hasMore)
assert.equal(dataset.requests[0].limit, HISTORY_PAGE_SIZE + 1)
assert.equal(dataset.requests[1].offset, 6, 'do not refetch the boundary rows already in the first batch')
assert.ok(dataset.requests.every(request => request.limit <= HISTORY_DAY_BATCH_SIZE))
const firstIds = dataset.batches.flat()
assert.equal(new Set(firstIds).size, firstIds.length, 'no duplicate boundary requests')
const second = await loadCompleteHistoryPage(dataset.fetchRows, first.cursor)
assert.equal(second.rows.length, 13, 'keyset cursor reaches old dates and legacy null dates')
assert.equal(second.hasMore, false)
assert.equal(mergeHistoryRows(first.rows, second.rows).length, largeDay.length)

const ordinary = fixture(Array.from({ length: 52 }, (_, i) => meal(`${i}`, `2026-10-${String(31 - Math.floor(i / 2)).padStart(2, '0')}`)))
const ordinaryPage = await loadCompleteHistoryPage(ordinary.fetchRows)
assert.equal(ordinary.requests.length, 1, 'ordinary first page has one bounded query')
assert.equal(ordinaryPage.rows.length, 50)
assert.equal(ordinaryPage.hasMore, true)
const terminalNulls = fixture(Array.from({ length: 151 }, (_, i) => meal(`null-${i}`, null)))
const terminal = await loadCompleteHistoryPage(terminalNulls.fetchRows)
assert.equal(terminal.rows.length, 151)
assert.deepEqual(terminal.cursor, { date: null })
assert.equal(terminal.hasMore, false)
assert.deepEqual(await loadCompleteHistoryPage(terminalNulls.fetchRows, terminal.cursor), { rows: [], cursor: terminal.cursor, hasMore: false })
assert.equal((await loadCompleteHistoryPage(fixture([]).fetchRows)).hasMore, false)
assert.equal((await loadCompleteHistoryPage(fixture([meal('only')]).fetchRows)).rows.length, 1)
await assert.rejects(loadCompleteHistoryPage(async () => { throw new Error('offline') }), /offline/)
await assert.rejects(loadCompleteHistoryPage(async () => [], undefined, 0), /Invalid/)

assert.equal(historySearchFilter('rice'), 'meal_title.ilike."%rice%",description.ilike."%rice%"')
const quotedPattern = (filter: string) => JSON.parse(filter.match(/"(?:\\.|[^"\\])*"/)![0]) as string
assert.equal(quotedPattern(historySearchFilter('50%_')), '%50\\%\\_%')
assert.equal(quotedPattern(historySearchFilter('a,b)"\\x')), '%a,b)"\\\\x%')
assert.equal(quotedPattern(historySearchFilter('a*b.[x]')), 'a\\*b\\.\\[x\\]')
assert.match(historySearchFilter('*'), /\.imatch\./, 'PostgREST must not reinterpret a literal star as a wildcard')
assert.equal(historyPageFilter('', undefined), null)
assert.equal(historyPageFilter('', { date: '2026-12-01' }), 'date.lt.2026-12-01,date.is.null')
assert.equal(historyPageFilter('rice', { date: '2026-12-01' }), 'and(or(meal_title.ilike."%rice%",description.ilike."%rice%"),or(date.lt.2026-12-01,date.is.null))')

const original = meal('original', '2024-01-02')
const copy = { ...original, id: 'copy', calories: 750, protein: 45, carbs: 105, fat: 18 }
const merged = mergeHistoryRows([original], [copy, copy])
assert.equal(merged.length, 2)
assert.equal(original.calories, 500, 'relogging never changes the source meal')
assert.deepEqual(groupHistoryMeals(merged, 'RICE')[0].totals, { calories: 1250, protein: 75, carbs: 175, fat: 30 })
assert.equal(groupHistoryMeals(merged, '1 CUP').length, 1)
assert.equal(groupHistoryMeals(merged, 'no match').length, 0)
assert.equal(groupHistoryMeals([meal('legacy', null)], '')[0].date, '2026-12-02')
assert.ok(matchesHistorySearch(original, 'rice'))
assert.ok(isWithinLoadedHistory('2026-12-02', { date: '2026-12-01' }, true))
assert.equal(isWithinLoadedHistory('2020-01-01', { date: '2026-12-01' }, true), false, 'old copies cannot create partial-day totals before their day is loaded')
assert.equal(isWithinLoadedHistory(null, { date: '2026-12-01' }, true), false)
assert.equal(isWithinLoadedHistory('2020-01-01', undefined, false), true)
assert.equal(formatHistoryDate('2026-12-02', '2026-12-02'), 'Today')
assert.equal(formatHistoryDate('2026-12-01', '2026-12-02'), 'Yesterday')
assert.equal(formatHistoryDate('2026-03-08', '2026-03-09'), 'Yesterday')
assert.equal(formatHistoryDate('2026-11-01', '2026-11-02'), 'Yesterday')
assert.equal(formatHistoryDate('Unknown', '2026-12-02'), 'Unknown')
assert.equal(formatHistoryTime('not a date'), '')

let release!: (value: number) => void
let calls = 0
const pool = createHistoryRequestPool()
const pending = pool.run('athlete-1:query:cursor', () => { calls++; return new Promise<number>(resolve => { release = resolve }) })
assert.equal(pool.run('athlete-1:query:cursor', async () => 99), pending)
await Promise.resolve()
assert.equal(calls, 1)
release(42)
assert.equal(await pending, 42)
assert.equal(await pool.run('athlete-1:query:cursor', async () => 43), 43, 'settled private rows are not cached')
await assert.rejects(pool.run('failure', async () => { throw new Error('offline') }), /offline/)
assert.equal(await pool.run('failure', async () => 1), 1)
assert.notEqual(createHistoryRequestPool().run('same', async () => 1), createHistoryRequestPool().run('same', async () => 1), 'mounts do not share private caches')

// Execute the actual route functions against an offline Supabase transport, not a duplicate model.
const source = fs.readFileSync(new URL('../app/athlete/meals/history/page.tsx', import.meta.url), 'utf8')
const ast = ts.createSourceFile('history.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
const functionSources = new Map<string, string>()
function visit(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name) functionSources.set(node.name.text, node.getText(ast))
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isCallExpression(node.initializer) && node.initializer.expression.getText(ast) === 'useCallback') {
    functionSources.set(node.name.text, `const ${node.name.text} = ${node.initializer.arguments[0].getText(ast)}`)
  }
  ts.forEachChild(node, visit)
}
visit(ast)
function getFunction(name: string, dependencies: Record<string, any>) {
  const fn = functionSources.get(name)
  assert.ok(fn, `actual route function ${name} is present`)
  const compiled = ts.transpileModule(`${fn}\nexports.result = ${name}`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const exports: any = {}
  new Function('exports', ...Object.keys(dependencies), compiled)(exports, ...Object.values(dependencies))
  return exports.result
}
function harness() {
  const reads: URL[] = []
  const writes: { method: string; url: URL; body: any }[] = []
  let authCalls = 0
  let athleteCalls = 0
  let failure = false
  let writeGate: Promise<void> | undefined
  let readGate: Promise<void> | undefined
  let noUser = false
  let noAthlete = false
  const client = createClient('https://offline.example.invalid', 'offline-test-only', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (input, init) => {
      const url = new URL(String(input))
      if (init?.method && init.method !== 'GET') {
        const body = init.body ? JSON.parse(String(init.body)) : null
        writes.push({ method: init.method, url, body })
        if (writeGate) await writeGate
        return new Response(init.method === 'POST' && url.pathname.endsWith('/meal_logs') ? JSON.stringify({ ...meal('new-copy', body.date), ...body }) : null, { status: init.method === 'POST' && url.pathname.endsWith('/meal_logs') ? 201 : 204 })
      }
      if (url.pathname.endsWith('/athletes')) {
        athleteCalls++
        return new Response(JSON.stringify(noAthlete ? null : { id: 'athlete-1' }), { status: 200 })
      }
      reads.push(url)
      if (readGate) await readGate
      if (failure) return new Response(JSON.stringify({ message: 'offline', code: 'test' }), { status: 400 })
      return new Response(JSON.stringify([original]), { status: 200 })
    } },
  })
  client.auth.getUser = (async () => { authCalls++; return { data: { user: noUser ? null : { id: 'user-1' } }, error: null } }) as any
  const state: Record<string, any> = { meals: [original] }
  const identity = { current: null }
  const identityEpoch = { current: 0 }
  const loadGeneration = { current: 1 }
  const history = { current: { initialized: true, query: '', cursor: { date: '2024-01-01' }, hasMore: true } }
  const changedRows = { current: new Map() }
  const deletedRows = { current: new Set() }
  const dependencies: Record<string, any> = {
    supabase: client, requests: createHistoryRequestPool(), identity, identityEpoch,
    history, changedRows, deletedRows, mutationVersion: { current: 0 }, pendingWrites: { current: new Set() },
    loadGeneration, morePending: { current: null }, searching: false, query: '', search: '', active: true, generation: 1,
    meals: state.meals, router: { push: (path: string) => { state.redirect = path } },
    getLocalDateString: () => '2026-12-02',
    relogForm: { meal_title: ' Larger bowl ', description: '2 cups rice', date: '2024-01-02', meal_type: 'dinner', calories: '750', protein: '45', carbs: '105', fat: '18' },
    editForm: { meal_title: 'Adjusted bowl', description: '0.5 cups rice', meal_type: 'lunch', calories: '250', protein: '15', carbs: '35', fat: '6' },
    console: { error: () => {} }, setTimeout: () => 0,
    HISTORY_COLUMNS, historyPageFilter, loadCompleteHistoryPage, mergeHistoryRows, matchesHistorySearch, isWithinLoadedHistory,
  }
  for (const name of ['Meals', 'LoggedSuccess', 'RelogPicker', 'LoggingAgain', 'Deleting', 'ConfirmDelete', 'SavingTemplate', 'SavedTemplate', 'Saving', 'EditingMeal', 'LoadingMore', 'LoadError', 'HasMore', 'Loading', 'Searching', 'ExpandedDays']) {
    const key = name[0].toLowerCase() + name.slice(1)
    dependencies[`set${name}`] = (value: any) => { state[key] = typeof value === 'function' ? value(state[key]) : value }
  }
  const resolveAthlete = getFunction('resolveAthlete', dependencies)
  dependencies.resolveAthlete = resolveAthlete
  dependencies.rememberMeal = getFunction('rememberMeal', dependencies)
  dependencies.fetchPage = getFunction('fetchPage', dependencies)
  dependencies.reconcileRows = getFunction('reconcileRows', dependencies)
  return {
    state, reads, writes, identityEpoch, history, changedRows, deletedRows, loadGeneration,
    authCalls: () => authCalls, athleteCalls: () => athleteCalls,
    resolveAthlete, fetchPage: dependencies.fetchPage, reconcileRows: dependencies.reconcileRows,
    saveRelog: getFunction('saveRelog', dependencies), saveEdit: getFunction('saveEdit', dependencies),
    saveTemplate: getFunction('saveMealAsTemplate', dependencies), deleteMeal: getFunction('deleteMeal', dependencies),
    loadMore: getFunction('loadMore', dependencies), loadMeals: getFunction('loadMeals', dependencies),
    setFailure: (value: boolean) => { failure = value },
    setWriteGate: (value: Promise<void>) => { writeGate = value },
    setReadGate: (value: Promise<void>) => { readGate = value },
    setNoUser: () => { noUser = true }, setNoAthlete: () => { noAthlete = true },
  }
}

const h = harness()
await Promise.all([h.resolveAthlete(), h.resolveAthlete()])
assert.equal(h.authCalls(), 1)
assert.equal(h.athleteCalls(), 1)
await Promise.all([h.fetchPage('athlete-1', 'rice', { date: '2026-12-01' }), h.fetchPage('athlete-1', 'rice', { date: '2026-12-01' })])
assert.equal(h.reads.length, 1, 'identical concurrent route requests are coalesced')
const url = h.reads[0]
assert.equal(url.searchParams.get('select'), HISTORY_COLUMNS)
assert.equal(url.searchParams.get('athlete_id'), 'eq.athlete-1')
assert.equal(url.searchParams.get('limit'), '51')
assert.equal(url.searchParams.get('order'), 'date.desc.nullslast,logged_at.desc.nullslast,id.desc')
assert.equal(url.searchParams.getAll('or').length, 1)
assert.match(url.searchParams.get('or')!, /and\(or\(meal_title\.ilike/)
assert.match(url.searchParams.get('or')!, /date\.lt\.2026-12-01,date\.is\.null/)
h.setFailure(true)
await assert.rejects(h.fetchPage('athlete-1', 'failure'))
h.setFailure(false)
await h.fetchPage('athlete-1', 'failure')

const before = JSON.stringify(original)
const readsBeforeCopy = h.reads.length
let unlock!: () => void
h.setWriteGate(new Promise<void>(resolve => { unlock = resolve }))
const copyTask = h.saveRelog(original)
await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
const duplicateTask = h.saveRelog(original)
unlock()
await Promise.all([copyTask, duplicateTask])
assert.equal(h.writes.length, 1, 'double click submits one relog insert')
assert.equal(h.writes[0].method, 'POST')
assert.equal(h.writes[0].body.id, undefined)
assert.equal(h.writes[0].body.meal_title, 'Larger bowl')
assert.equal(h.writes[0].body.date, '2024-01-02', 'historical copy date is preserved')
assert.equal(h.writes[0].body.calories, 750)
assert.equal(h.writes[0].body.ai_feedback, original.ai_feedback)
assert.equal(h.writes[0].body.ai_next_step, original.ai_next_step)
assert.equal(h.reads.length, readsBeforeCopy, 'relog success does not refetch history')
assert.equal(JSON.stringify(original), before)
assert.equal(h.state.meals.find((row: any) => row.id === 'original').calories, 500)
assert.equal(h.state.meals.find((row: any) => row.id === 'new-copy').calories, 750)
assert.equal(h.authCalls(), 1, 'actions reuse mount-local resolved identity')
await h.saveTemplate(copy)
assert.equal(h.writes[1].url.pathname, '/rest/v1/meal_templates')
assert.equal(h.writes[1].body.calories, 750)
assert.equal(h.writes[1].body.source, 'corrected_ai')
await h.saveEdit(original.id)
assert.equal(h.writes[2].method, 'PATCH')
assert.equal(h.writes[2].url.searchParams.get('id'), 'eq.original')
assert.equal(h.writes[2].url.searchParams.get('athlete_id'), 'eq.athlete-1')
assert.equal(h.state.meals.find((row: any) => row.id === original.id).calories, 250)
assert.equal(h.reconcileRows([original], '', { date: '2024-01-01' }, true).find((row: any) => row.id === original.id).calories, 250, 'late reads cannot overwrite local edits')
await h.deleteMeal(original.id)
assert.equal(h.writes[3].method, 'DELETE')
assert.equal(h.writes[3].url.searchParams.get('athlete_id'), 'eq.athlete-1')
assert.ok(!h.reconcileRows([original], '', { date: '2024-01-01' }, true).some((row: any) => row.id === original.id), 'late reads cannot resurrect deletes')

const loading = harness()
let finishRead!: () => void
loading.setReadGate(new Promise<void>(resolve => { finishRead = resolve }))
const initialTask = loading.loadMeals()
for (let i = 0; i < 20 && loading.reads.length === 0; i++) await nextTask()
assert.equal(loading.reads.length, 1, 'initial history needs no optional data reads')
assert.notEqual(loading.state.loading, false)
finishRead()
await initialTask
assert.equal(loading.state.loading, false)
assert.equal(loading.state.loadError, null)
const more = harness()
await Promise.all([more.loadMore(), more.loadMore()])
assert.equal(more.reads.length, 1, 'duplicate older-page clicks start one request')
assert.equal(more.state.loadingMore, false)
const failed = harness()
failed.setFailure(true)
await failed.loadMeals()
assert.match(failed.state.loadError, /Could not load meal history/)
assert.equal(failed.state.loading, false)
const signedOut = harness()
signedOut.setNoUser()
await signedOut.loadMeals()
assert.equal(signedOut.state.redirect, '/login')
assert.equal(signedOut.athleteCalls(), 0)
assert.equal(signedOut.reads.length, 0)
const onboarding = harness()
onboarding.setNoAthlete()
await onboarding.loadMeals()
assert.equal(onboarding.state.redirect, '/athlete/onboarding')
assert.equal(onboarding.reads.length, 0)

const oldCopy = harness()
oldCopy.history.current.cursor = { date: '2026-12-01' }
await oldCopy.saveRelog(original)
assert.equal(oldCopy.state.meals.length, 1, 'copy into an unloaded old day stays reachable through older-history pagination, not a partial day')
assert.ok(oldCopy.changedRows.current.has('new-copy'))
const stale = harness()
let releaseStale!: () => void
stale.setReadGate(new Promise<void>(resolve => { releaseStale = resolve }))
const staleLoad = stale.loadMeals()
for (let i = 0; i < 20 && stale.reads.length === 0; i++) await nextTask()
assert.equal(stale.reads.length, 1)
stale.loadGeneration.current += 1
stale.identityEpoch.current += 1
releaseStale()
await staleLoad
assert.equal(stale.state.hasMore, undefined, 'old account/query responses never publish new state')
assert.equal(stale.state.loading, undefined)
assert.ok(!source.includes(".select('*')"), 'history never requests unused columns')
assert.ok(source.includes('Load older meals'))
assert.ok(source.includes('useDeferredValue(search)'))
assert.ok(source.includes('subscription.unsubscribe()'))
assert.ok(source.includes('setRelogForm') && source.includes('editForm.calories') && source.includes('relogForm.date'))
assert.ok(!source.includes('setRelogEditingMeal') && !source.includes('group.label'), 'no stale intermediate references')
console.log('History performance guardrails passed: complete-day bounded pagination, null/old dates, literal search, pending-only deduplication, actual scoped Supabase query shape, insert-only editable relogs, macros, templates, late-read reconciliation, and local updates without full refetch.')
