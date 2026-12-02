import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import type { SupabaseClient } from '@supabase/supabase-js'
import * as performance from '../lib/performance/chat-panel-performance.ts'
import type { ChatMessage } from '../lib/performance/chat-panel-performance.ts'

// Entirely offline: fake Supabase queries, realtime, React hooks, timers and fetch.
// No credentials, DB calls, real messages or notifications are used.
const { CHAT_PAGE_SIZE, CHAT_MESSAGE_COLUMNS, fetchChatMessagePage, fetchChatUnreadCount,
  markChatThreadRead, mergeChatMessages, singleFlight, requestChatNotifications } = performance
const makeMessage = (index: number, changes: Partial<ChatMessage> = {}): ChatMessage => ({
  id: String(index).padStart(8, '0'), athlete_id: 'athlete-a', sender_id: 'coach-a',
  receiver_id: 'viewer-a', message: `Offline fixture ${index}`, read: false,
  // Deliberately use identical timestamps to exercise the ID cursor tie-break.
  created_at: '2026-11-01T12:00:00.000000+00:00', ...changes,
})
type Call = [string, ...unknown[]]
type Result = { data: unknown; error: unknown; count?: number | null }

class FakeDatabase {
  rows: ChatMessage[]
  queries: Call[][] = []
  channels: FakeChannel[] = []
  removedChannels = 0
  failNext = false
  nextInsert = 9000
  constructor(rows: ChatMessage[]) { this.rows = rows.map(row => ({ ...row })) }
  from(table: string) { assert.equal(table, 'chat_messages'); return new FakeQuery(this) }
  channel(name: string) { const channel = new FakeChannel(name); this.channels.push(channel); return channel }
  async removeChannel(channel: FakeChannel) { channel.removed = true; this.removedChannels++ }
  get client() { return this as unknown as SupabaseClient }
}
class FakeChannel {
  callback?: (payload: unknown) => void
  status?: (status: string) => void
  removed = false
  filter?: Record<string, unknown>
  name: string
  constructor(name: string) { this.name = name }
  on(event: string, filter: Record<string, unknown>, callback: (payload: unknown) => void) {
    assert.equal(event, 'postgres_changes'); this.filter = filter; this.callback = callback; return this
  }
  subscribe(status: (status: string) => void) { this.status = status; return this }
  emit(eventType: string, row: ChatMessage) {
    if (!this.removed) this.callback?.({ eventType, new: row, old: { id: row.id } })
  }
}
class FakeQuery implements PromiseLike<Result> {
  calls: Call[] = []
  private database: FakeDatabase
  constructor(database: FakeDatabase) { this.database = database }
  select(columns: string, options?: unknown) { this.calls.push(['select', columns, options]); return this }
  eq(column: string, value: unknown) { this.calls.push(['eq', column, value]); return this }
  in(column: string, values: unknown[]) { this.calls.push(['in', column, values]); return this }
  or(filter: string) { this.calls.push(['or', filter]); return this }
  order(column: string, options: { ascending: boolean }) { this.calls.push(['order', column, options]); return this }
  limit(value: number) { this.calls.push(['limit', value]); return this }
  update(value: unknown) { this.calls.push(['update', value]); return this }
  insert(value: unknown) { this.calls.push(['insert', value]); return this }
  single() { this.calls.push(['single']); return this }
  execute(): Result {
    this.database.queries.push(this.calls)
    if (this.database.failNext) {
      this.database.failNext = false
      return { data: null, error: new Error('Offline simulated error') }
    }
    const insert = this.calls.find(call => call[0] === 'insert')
    if (insert) {
      const row = makeMessage(this.database.nextInsert++, insert[1] as Partial<ChatMessage>)
      this.database.rows.push(row)
      return { data: { ...row }, error: null }
    }
    let rows = this.database.rows.slice()
    for (const [name, column, value] of this.calls) {
      if (name === 'eq') rows = rows.filter(row => row[column as keyof ChatMessage] === value)
      if (name === 'in') rows = rows.filter(row => (value as unknown[]).includes(row[column as keyof ChatMessage]))
      if (name === 'or') {
        const match = String(column).match(/^created_at\.(lt|gt)\.([^,]+),and\(created_at\.eq\.([^,]+),id\.(lt|gt|lte)\.([^)]+)\)$/)
        assert.ok(match, `Unexpected cursor: ${column}`)
        const [, comparison, timestamp, sameTimestamp, idComparison, id] = match
        assert.equal(timestamp, sameTimestamp)
        rows = rows.filter(row => (comparison === 'lt' ? row.created_at < timestamp : row.created_at > timestamp) ||
          (row.created_at === timestamp && (idComparison === 'gt' ? row.id > id : idComparison === 'lte' ? row.id <= id : row.id < id)))
      }
    }
    const update = this.calls.find(call => call[0] === 'update')
    if (update) { for (const row of rows) Object.assign(row, update[1]); return { data: null, error: null } }
    const order = this.calls.filter(call => call[0] === 'order')
    rows.sort((a, b) => {
      for (const [, column, options] of order) {
        const comparison = String(a[column as keyof ChatMessage]).localeCompare(String(b[column as keyof ChatMessage]))
        if (comparison) return (options as { ascending: boolean }).ascending ? comparison : -comparison
      }
      return 0
    })
    const select = this.calls.find(call => call[0] === 'select')
    const count = rows.length
    if ((select?.[2] as { head?: boolean } | undefined)?.head) return { data: null, error: null, count }
    const limit = this.calls.find(call => call[0] === 'limit')
    if (limit) rows = rows.slice(0, Number(limit[1]))
    const columns = String(select?.[1]).split(',')
    assert.notEqual(select?.[1], '*', 'Chat queries must never select *')
    return { data: rows.map(row => Object.fromEntries(columns.map(column => [column, row[column as keyof ChatMessage]]))), error: null, count }
  }
  then<TResult1 = Result, TResult2 = never>(
    resolve?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    reject?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> { return Promise.resolve().then(() => this.execute()).then(resolve, reject) }
}

// Bounded recent window, all historical pages, and counts independent of that window.
const database = new FakeDatabase([
  ...Array.from({ length: 237 }, (_, index) => makeMessage(index)),
  makeMessage(500, { athlete_id: 'athlete-b' }),
  makeMessage(501, { receiver_id: 'different-viewer' }),
])
let page = await fetchChatMessagePage(database.client, 'athlete-a')
assert.equal(page.messages.length, CHAT_PAGE_SIZE)
assert.equal(page.messages.at(-1)?.id, makeMessage(501).id)
assert.equal(page.hasMore, true)
assert.equal(await fetchChatUnreadCount(database.client, 'athlete-a', 'viewer-a'), 237)
let allHistory = page.messages
while (page.hasMore) {
  page = await fetchChatMessagePage(database.client, 'athlete-a', 'older', page.cursor)
  allHistory = mergeChatMessages(allHistory, page.messages)
}
assert.equal(allHistory.length, 238)
assert.equal(allHistory[0].id, makeMessage(0).id)
assert.equal(new Set(allHistory.map(row => row.id)).size, 238)
for (const query of database.queries.filter(query => query.some(call => call[0] === 'order'))) {
  assert.ok(query.some(call => call[0] === 'limit' && call[1] === CHAT_PAGE_SIZE + 1))
  assert.ok(query.some(call => call[0] === 'eq' && call[1] === 'athlete_id' && call[2] === 'athlete-a'))
  assert.equal(query.filter(call => call[0] === 'order').length, 2)
}
const newerRows = Array.from({ length: 223 }, (_, index) => makeMessage(1000 + index))
database.rows.push(...newerRows)
let cursor = allHistory.at(-1)
const caughtUp: ChatMessage[] = []
do {
  page = await fetchChatMessagePage(database.client, 'athlete-a', 'newer', cursor)
  caughtUp.push(...page.messages)
  cursor = page.cursor
} while (page.hasMore)
assert.deepEqual(caughtUp.map(row => row.id), newerRows.map(row => row.id))
await markChatThreadRead(database.client, 'athlete-a', 'viewer-a', makeMessage(236))
assert.equal(await fetchChatUnreadCount(database.client, 'athlete-a', 'viewer-a'), 223)
assert.equal(database.rows.find(row => row.athlete_id === 'athlete-b')?.read, false)
assert.equal(database.rows.find(row => row.receiver_id === 'different-viewer')?.read, false)
assert.ok(database.rows.filter(row => row.id <= makeMessage(236).id && row.athlete_id === 'athlete-a').every(row => row.read))
const updateQuery = database.queries.find(query => query.some(call => call[0] === 'update'))!
for (const column of ['athlete_id', 'receiver_id', 'read']) assert.ok(updateQuery.some(call => call[0] === 'eq' && call[1] === column))
await assert.rejects(() => fetchChatMessagePage(database.client, 'athlete-a', 'older'))
database.failNext = true
await assert.rejects(() => fetchChatMessagePage(database.client, 'athlete-a'))

// Deduplication, preservation of concurrent inserts, monotonic read status and stable references.
const confirmed = [makeMessage(2, { read: true })]
assert.equal(mergeChatMessages(confirmed, [makeMessage(2)]), confirmed)
const merged = mergeChatMessages(confirmed, [makeMessage(3), makeMessage(1), makeMessage(3)])
assert.deepEqual(merged.map(row => row.id), [1, 2, 3].map(index => makeMessage(index).id))
assert.equal(merged[1].read, true)
assert.equal(performance.isChatMessage({ id: 'partial' }), false)
assert.equal(performance.isChatMessage(makeMessage(2)), true)
let requests = 0
let resolveRequest!: (value: string) => void
const flight = singleFlight(() => { requests++; return new Promise<string>(resolve => { resolveRequest = resolve }) })
const flightA = flight()
assert.equal(flightA, flight())
await Promise.resolve()
assert.equal(requests, 1)
resolveRequest('ready')
assert.equal(await flightA, 'ready')
const flightB = flight()
await Promise.resolve()
resolveRequest('again')
await flightB
assert.equal(requests, 2)
let attempts = 0
const failingFlight = singleFlight(async () => { attempts++; throw new Error('offline') })
await assert.rejects(failingFlight)
await assert.rejects(failingFlight)
assert.equal(attempts, 2)

// Both routes receive only the saved message ID; failures are isolated and nonblocking.
const notificationCalls: Array<{ endpoint: string; init?: RequestInit }> = []
requestChatNotifications('offline-saved-id', (async (endpoint, init) => {
  notificationCalls.push({ endpoint: String(endpoint), init })
  return { ok: true } as Response
}) as typeof fetch)
await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
assert.deepEqual(notificationCalls.map(call => call.endpoint), ['/api/chat/notify', '/api/chat/notify-athlete'])
for (const call of notificationCalls) {
  assert.deepEqual(JSON.parse(String(call.init?.body)), { messageId: 'offline-saved-id' })
  assert.equal(call.init?.keepalive, true)
}

// A tiny hook runner evaluates the actual TSX component with fake React/Supabase,
// exercising integration without installing a browser or reaching the network.
type Element = { type: unknown; props: Record<string, unknown> }
type Hook = { value?: unknown; dependencies?: unknown[]; cleanup?: () => void }
class HookRunner {
  hooks: Hook[] = []
  index = 0
  dirty = true
  effects: Array<() => void> = []
  output?: Element
  renderComponent?: (props: Record<string, unknown>) => Element
  props: Record<string, unknown> = {}
  hook() { return this.hooks[this.index++] ?? (this.hooks[this.index - 1] = {}) }
  react = {
    useState: (initial: unknown) => {
      const hook = this.hook()
      if (!('value' in hook)) hook.value = typeof initial === 'function' ? initial() : initial
      return [hook.value, (value: unknown) => {
        const next = typeof value === 'function' ? value(hook.value) : value
        if (!Object.is(next, hook.value)) { hook.value = next; this.dirty = true }
      }]
    },
    useRef: (initial: unknown) => {
      const hook = this.hook()
      if (!hook.value) hook.value = { current: initial }
      return hook.value
    },
    useMemo: (factory: () => unknown, dependencies: unknown[]) => {
      const hook = this.hook()
      if (!hook.dependencies || dependencies.some((value, index) => !Object.is(value, hook.dependencies?.[index]))) {
        hook.value = factory(); hook.dependencies = dependencies
      }
      return hook.value
    },
    useCallback: (callback: unknown, dependencies: unknown[]) => this.react.useMemo(() => callback, dependencies),
    useEffect: (effect: () => void | (() => void), dependencies: unknown[]) => this.effect(effect, dependencies),
    useLayoutEffect: (effect: () => void | (() => void), dependencies: unknown[]) => this.effect(effect, dependencies),
  }
  effect(effect: () => void | (() => void), dependencies: unknown[]) {
    const hook = this.hook()
    if (!hook.dependencies || dependencies.some((value, index) => !Object.is(value, hook.dependencies?.[index]))) {
      hook.dependencies = dependencies
      this.effects.push(() => { hook.cleanup?.(); hook.cleanup = effect() || undefined })
    }
  }
  render() {
    this.dirty = false; this.index = 0
    this.output = this.renderComponent!(this.props)
    this.effects.splice(0).forEach(effect => effect())
  }
  async flush() {
    for (let round = 0; round < 100; round++) {
      if (this.dirty) this.render()
      await Promise.resolve()
    }
    if (this.dirty) this.render()
  }
  unmount() { for (const hook of this.hooks) hook.cleanup?.() }
}
const timers = new Map<number, { action: () => void; delay: number }>()
const intervals = new Map<number, () => void>()
let timerId = 0
const fakeSetTimeout = (action: () => void, delay: number) => { const id = ++timerId; timers.set(id, { action, delay }); return id }
const fakeClearTimeout = (id: number) => timers.delete(id)
const fakeSetInterval = (action: () => void) => { const id = ++timerId; intervals.set(id, action); return id }
const documentListeners = new Map<string, () => void>()
const fakeDocument = {
  visibilityState: 'visible',
  addEventListener: (name: string, callback: () => void) => documentListeners.set(name, callback),
  removeEventListener: (name: string) => documentListeners.delete(name),
}
let activeRunner = new HookRunner()
let liveDatabase = new FakeDatabase(Array.from({ length: 137 }, (_, index) => makeMessage(index)))
const integrationNotifications: string[] = []
const componentModule = { exports: {} as { default: (props: Record<string, unknown>) => Element } }
const source = readFileSync(new URL('../components/ChatPanel.tsx', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText
vm.runInNewContext(compiled, {
  module: componentModule, exports: componentModule.exports,
  require: (name: string) => {
    if (name === 'react') return Object.fromEntries(Object.keys(activeRunner.react).map(key => [key,
      (...args: unknown[]) => (activeRunner.react[key as keyof typeof activeRunner.react] as (...args: unknown[]) => unknown)(...args)]))
    if (name === 'react/jsx-runtime') return { jsx: (type: unknown, props: Record<string, unknown>) => ({ type, props }), jsxs: (type: unknown, props: Record<string, unknown>) => ({ type, props }) }
    if (name === '@/lib/supabase/client') return { createClient: () => liveDatabase.client }
    if (name === '@/lib/performance/chat-panel-performance') return {
      ...performance,
      requestChatNotifications: (messageId: string) => integrationNotifications.push(messageId),
    }
    throw new Error(`Unexpected dependency: ${name}`)
  },
  console, document: fakeDocument,
  window: { setInterval: fakeSetInterval, clearInterval: (id: number) => intervals.delete(id), addEventListener() {}, removeEventListener() {} },
  setTimeout: fakeSetTimeout, clearTimeout: fakeClearTimeout,
})
function mount(props: Record<string, unknown>) {
  activeRunner = new HookRunner()
  const element = componentModule.exports.default(props)
  activeRunner.renderComponent = element.type as (props: Record<string, unknown>) => Element
  activeRunner.props = props
  return activeRunner
}
function elements(element: unknown): Element[] {
  if (Array.isArray(element)) return element.flatMap(elements)
  if (!element || typeof element !== 'object' || !('props' in element)) return []
  const value = element as Element
  return [value, ...elements(value.props.children)]
}
function text(element: unknown): string {
  if (typeof element === 'string' || typeof element === 'number') return String(element)
  if (Array.isArray(element)) return element.map(text).join(' ')
  if (element && typeof element === 'object' && 'props' in element) return text((element as Element).props.children)
  return ''
}
function button(runner: HookRunner, label: string) {
  const result = elements(runner.output).find(element => element.type === 'button' && text(element.props.children).includes(label))
  assert.ok(result, `Missing button: ${label}`)
  return result
}
async function runTimers(delay?: number) {
  for (const [id, timer] of [...timers]) {
    if (delay !== undefined && timer.delay !== delay) continue
    timers.delete(id); timer.action()
  }
  await activeRunner.flush()
}
const baseProps = { athleteId: 'athlete-a', currentUserId: 'viewer-a', otherUserId: 'coach-a', otherUserName: 'Offline coach' }
let readCallbacks = 0
let runner = mount({ ...baseProps, onMessagesRead: () => readCallbacks++ })
await runner.flush()
assert.equal(liveDatabase.channels.length, 1)
assert.deepEqual(JSON.parse(JSON.stringify(liveDatabase.channels[0].filter)), { event: '*', schema: 'public', table: 'chat_messages', filter: 'athlete_id=eq.athlete-a' })
assert.equal(liveDatabase.queries.filter(query => query.some(call => call[0] === 'select' && call[1] === CHAT_MESSAGE_COLUMNS)).length, 1)
assert.ok(liveDatabase.rows.every(row => row.read), 'Opening recent page must also read older hidden messages')
assert.equal(readCallbacks, 1)
assert.ok(text(runner.output).includes('Load older messages'))
assert.ok(!text(runner.output).includes('Offline fixture 0 '))
// Old-row read updates must not hydrate old history or reload the snapshot.
const queriesBeforeUpdate = liveDatabase.queries.length
liveDatabase.channels[0].emit('UPDATE', { ...makeMessage(0), read: true })
await runner.flush()
assert.equal(liveDatabase.queries.length, queriesBeforeUpdate)
assert.ok(!text(runner.output).includes('Offline fixture 0 '))
// Parent callback churn does not reconnect, query, or touch the read state.
const beforeRerender = liveDatabase.queries.length
runner.props = { ...runner.props, onMessagesRead: () => readCallbacks++ }
runner.dirty = true
await runner.flush()
assert.equal(liveDatabase.channels.length, 1)
assert.equal(liveDatabase.queries.length, beforeRerender)
// INSERT merges immediately without refetching a page; another athlete is ignored.
const incoming = makeMessage(200)
liveDatabase.rows.push(incoming)
liveDatabase.channels[0].emit('INSERT', incoming)
await runner.flush()
assert.ok(text(runner.output).includes('Offline fixture 200'))
const pageQueries = () => liveDatabase.queries.filter(query => query.some(call => call[0] === 'order')).length
assert.equal(pageQueries(), 1)
const unrelatedCount = liveDatabase.queries.length
liveDatabase.channels[0].emit('INSERT', makeMessage(201, { athlete_id: 'athlete-b' }))
await runner.flush()
assert.equal(liveDatabase.queries.length, unrelatedCount)
// Multiple old history pages are explicitly reachable, with no silent cap.
;(button(runner, 'Load older messages').props.onClick as () => void)()
await runner.flush()
;(button(runner, 'Load older messages').props.onClick as () => void)()
await runner.flush()
assert.ok(text(runner.output).includes('Offline fixture 0'))
assert.ok(!text(runner.output).includes('Load older messages'))
// Fallback catches every missed row across more than four pages.
liveDatabase.rows.push(...Array.from({ length: 223 }, (_, index) => makeMessage(1000 + index)))
for (const interval of intervals.values()) interval()
await runner.flush()
await runTimers(50)
await runner.flush()
assert.ok(text(runner.output).includes('Offline fixture 1222'))
assert.ok(text(runner.output).includes('Offline fixture 1000'))
assert.ok(liveDatabase.queries.some(query => query.some(call => call[0] === 'or' && String(call[1]).includes('created_at.gt.'))))
// Sending uses its returned row, unlocks without waiting for notifications and has no snapshot refetch.
const textarea = elements(runner.output).find(element => element.type === 'textarea')!
;(textarea.props.onChange as (event: unknown) => void)({ target: { value: 'Offline send only' } })
await runner.flush()
const beforeSendPages = pageQueries()
;(button(runner, 'Send').props.onClick as () => void)()
;(button(runner, 'Send').props.onClick as () => void)()
await runner.flush()
assert.equal(liveDatabase.rows.filter(row => row.message === 'Offline send only').length, 1)
assert.equal(integrationNotifications.length, 1)
assert.equal(pageQueries(), beforeSendPages)
assert.ok(text(runner.output).includes('Offline send only'))
assert.equal(button(runner, 'Send').props.disabled, true)
// Live outgoing read-receipt update merges without a page query.
const sent = liveDatabase.rows.find(row => row.message === 'Offline send only')!
liveDatabase.channels[0].emit('UPDATE', { ...sent, read: true })
await runner.flush()
assert.ok(text(runner.output).includes('✓'))
assert.equal(pageQueries(), beforeSendPages)
runner.unmount()
assert.equal(liveDatabase.removedChannels, 1)
assert.equal(intervals.size, 0)
assert.equal(timers.size, 0)
assert.equal(documentListeners.size, 0)

// Closed compact cards fetch only a HEAD unread count; opening loads recent history.
liveDatabase = new FakeDatabase(Array.from({ length: 137 }, (_, index) => makeMessage(index)))
runner = mount({ ...baseProps, compact: true, skipMarkRead: true })
await runner.flush()
assert.equal(liveDatabase.queries.length, 1)
assert.ok(text(runner.output).includes('137'))
;(elements(runner.output).find(element => element.type === 'button')!.props.onClick as () => void)()
await runner.flush()
assert.equal(liveDatabase.channels.length, 1)
assert.ok(text(runner.output).includes('Offline fixture 136'))
assert.ok(liveDatabase.rows.every(row => !row.read), 'skipMarkRead remains authoritative')
const pendingSent = makeMessage(200, { sender_id: 'viewer-a', receiver_id: 'coach-a' })
liveDatabase.rows.push(pendingSent)
liveDatabase.channels[0].emit('INSERT', pendingSent)
await runner.flush()
pendingSent.read = true
for (const interval of intervals.values()) interval()
await runner.flush()
assert.ok(text(runner.output).includes('✓'), 'Fallback must recover missed outgoing read receipts')
assert.ok(liveDatabase.queries.some(query => query.some(call => call[0] === 'select' && call[1] === 'id,read')))
// Hidden tabs do no fallback work.
const queriesBeforeHidden = liveDatabase.queries.length
fakeDocument.visibilityState = 'hidden'
for (const interval of intervals.values()) interval()
await runner.flush()
assert.equal(liveDatabase.queries.length, queriesBeforeHidden)
runner.unmount()
fakeDocument.visibilityState = 'visible'

// Identity changes key the private subtree by viewer + athlete + participant.
const viewerOne = componentModule.exports.default(baseProps)
const viewerTwo = componentModule.exports.default({ ...baseProps, currentUserId: 'viewer-b' })
// JSX's key is emitted as the runtime's third argument, verified in actual source.
assert.match(source, /key=\{`\$\{props.currentUserId\}:\$\{props.athleteId\}:\$\{props.otherUserId\}`\}/)
assert.equal(viewerOne.type, viewerTwo.type)
const workspace = readFileSync(new URL('../components/CoachMessagesWorkspace.tsx', import.meta.url), 'utf8')
assert.ok(workspace.includes('Show more conversations'))
assert.ok(workspace.includes('Open full scheduled-message composer and history'))
assert.ok(workspace.includes("router.push('/coach/scheduled-messages')"))
assert.ok(workspace.includes("'Restore to inbox' : 'Archive'"))
assert.ok(workspace.includes('unreadCount > 0'))

// A failed insert leaves the draft intact and never dispatches notifications.
liveDatabase = new FakeDatabase([])
runner = mount({ ...baseProps, skipMarkRead: true })
await runner.flush()
const failedDraft = elements(runner.output).find(element => element.type === 'textarea')!
;(failedDraft.props.onChange as (event: unknown) => void)({ target: { value: 'Keep this offline draft' } })
await runner.flush()
liveDatabase.failNext = true
const notificationsBeforeFailure = integrationNotifications.length
;(button(runner, 'Send').props.onClick as () => void)()
await runner.flush()
assert.equal(integrationNotifications.length, notificationsBeforeFailure)
assert.equal(elements(runner.output).find(element => element.type === 'textarea')!.props.value, 'Keep this offline draft')
assert.ok(text(runner.output).includes('Message could not be sent'))
assert.equal(button(runner, 'Send').props.disabled, false)
runner.unmount()

// Reject an UPDATE explicitly: do not falsely mark local rows or clear the badge.
let failedReadCallbacks = 0
const rejectReadDatabase = new FakeDatabase([makeMessage(0)])
const originalFrom = rejectReadDatabase.from.bind(rejectReadDatabase)
rejectReadDatabase.from = (table: string) => {
  const query = originalFrom(table)
  const execute = query.execute.bind(query)
  query.execute = () => query.calls.some(call => call[0] === 'update')
    ? { data: null, error: new Error('Offline denied update') } : execute()
  return query
}
liveDatabase = rejectReadDatabase
runner = mount({ ...baseProps, onMessagesRead: () => failedReadCallbacks++ })
await runner.flush()
assert.equal(rejectReadDatabase.rows[0].read, false)
assert.equal(failedReadCallbacks, 0)
assert.ok(text(runner.output).includes('Unable to mark messages as read'))
runner.unmount()

// Live messages can arrive in a background tab, but must remain unread there.
liveDatabase = new FakeDatabase([makeMessage(0)])
runner = mount(baseProps)
await runner.flush()
fakeDocument.visibilityState = 'hidden'
const backgroundMessage = makeMessage(2)
liveDatabase.rows.push(backgroundMessage)
liveDatabase.channels[0].emit('INSERT', backgroundMessage)
await runner.flush()
await runTimers(150)
assert.equal(backgroundMessage.read, false)
fakeDocument.visibilityState = 'visible'
documentListeners.get('visibilitychange')?.()
await runner.flush()
assert.equal(backgroundMessage.read, true)
runner.unmount()

// Strict Mode-style cleanup/remount discards old private closures and listeners.
liveDatabase = new FakeDatabase([makeMessage(0)])
runner = mount({ ...baseProps, skipMarkRead: true })
runner.render()
runner.hooks.forEach(hook => { hook.cleanup?.(); if (hook.cleanup) hook.dependencies = undefined })
runner.dirty = true
await runner.flush()
assert.equal(liveDatabase.channels.filter(channel => !channel.removed).length, 1)
assert.ok(text(runner.output).includes('Offline fixture 0'))
runner.unmount()
assert.equal(intervals.size, 0)
assert.equal(timers.size, 0)

// The actual workspace renders only a first batch, but every conversation and
// archived thread is reachable without introducing another database request.
activeRunner = new HookRunner()
const archiveStorage = new Map<string, string>()
const navigations: string[] = []
const workspaceModule = { exports: {} as { default: (props: Record<string, unknown>) => Element } }
vm.runInNewContext(ts.transpileModule(workspace, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  module: workspaceModule, exports: workspaceModule.exports, console,
  window: {},
  localStorage: { getItem: (key: string) => archiveStorage.get(key), setItem: (key: string, value: string) => archiveStorage.set(key, value) },
  require: (name: string) => {
    if (name === 'react') return Object.fromEntries(Object.keys(activeRunner.react).map(key => [key,
      (...args: unknown[]) => (activeRunner.react[key as keyof typeof activeRunner.react] as (...args: unknown[]) => unknown)(...args)]))
    if (name === 'react/jsx-runtime') return { jsx: (type: unknown, props: Record<string, unknown>) => ({ type, props }), jsxs: (type: unknown, props: Record<string, unknown>) => ({ type, props }) }
    if (name === 'next/navigation') return { useRouter: () => ({ push: (url: string) => navigations.push(url) }) }
    throw new Error(`Unexpected workspace dependency: ${name}`)
  },
})
const conversations = Array.from({ length: 65 }, (_, index) => ({
  athlete_id: `athlete-${index}`, athlete_name: `Offline athlete ${index}`,
  last_message: `Thread preview ${index}`, last_message_time: '2026-11-01T12:00:00Z',
  unread_count: 1, total_count: 100,
}))
activeRunner.renderComponent = workspaceModule.exports.default
activeRunner.props = {
  conversations, unreadCount: 65, athletes: [], selectedTeam: 'Team & One',
  scheduledMessages: [{ id: 'canceled-only', message: 'Canceled but preserved', status: 'canceled', recurrence: 'once',
    next_send_at: '2026-11-01T12:00:00Z', scheduled_for: '2026-11-01T12:00:00Z', audience_label: null, recipients: [] }],
}
runner = activeRunner
await runner.flush()
const conversationButtons = () => elements(runner.output).filter(element => element.type === 'button' && text(element.props.children) === 'Open conversation')
assert.equal(conversationButtons().length, 30)
;(button(runner, 'Show more conversations').props.onClick as () => void)()
await runner.flush()
assert.equal(conversationButtons().length, 60)
;(button(runner, 'Show more conversations').props.onClick as () => void)()
await runner.flush()
assert.equal(conversationButtons().length, 65)
;(button(runner, 'Open conversation').props.onClick as () => void)()
assert.equal(navigations.at(-1), '/coach/athlete/athlete-0?from_team=Team%20%26%20One&from_view=messages')
;(elements(runner.output).find(element => element.type === 'button' && text(element.props.children) === 'Archive')!.props.onClick as () => void)()
await runner.flush()
assert.deepEqual(JSON.parse(archiveStorage.get('coach_archived_conversations')!), ['athlete-0'])
assert.ok(text(runner.output).includes('Active ( 64 )'))
;(button(runner, 'Archived (').props.onClick as () => void)()
await runner.flush()
assert.equal(conversationButtons().length, 1)
;(button(runner, 'Restore to inbox').props.onClick as () => void)()
await runner.flush()
assert.deepEqual(JSON.parse(archiveStorage.get('coach_archived_conversations')!), [])
;(button(runner, 'Scheduled').props.onClick as () => void)()
await runner.flush()
;(button(runner, 'Open full scheduled-message composer and history').props.onClick as () => void)()
assert.equal(navigations.at(-1), '/coach/scheduled-messages')
assert.ok(text(runner.output).includes('65'))
runner.unmount()
console.log('Chat performance offline guardrails passed: bounded tied-timestamp history, full unread counts/read watermark, concurrent merge, reconnect catch-up, stable subscriptions, send/notification paths, receipts, hidden tabs, cleanup and workspace reachability.')
