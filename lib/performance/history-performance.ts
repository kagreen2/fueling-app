export const HISTORY_PAGE_SIZE = 50
export const HISTORY_DAY_BATCH_SIZE = 100
export const HISTORY_COLUMNS = 'id,athlete_id,meal_title,description,photo_url,calories,protein,carbs,fat,confidence,ai_feedback,ai_next_step,meal_type,date,logged_at,created_at'

export interface HistoryCursor { date: string | null }
export interface HistoryRequest {
  cursor?: HistoryCursor
  boundary?: HistoryCursor
  offset: number
  limit: number
}

/** Quote PostgREST values separately from escaping SQL LIKE/regex metacharacters. */
export function historySearchFilter(search: string): string {
  // PostgREST aliases * to % for ilike, even inside quoted values. Use a literal
  // case-insensitive regex for this edge case rather than broadening the search.
  if (search.includes('*')) {
    const regex = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const quoted = regex.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    return `meal_title.imatch."${quoted}",description.imatch."${quoted}"`
  }
  const literal = search.replace(/[\\%_]/g, character => `\\${character}`)
  const pattern = `%${literal}%`.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return `meal_title.ilike."${pattern}",description.ilike."${pattern}"`
}

/** Keep search and the date cursor explicit in one boolean expression, not duplicate OR parameters. */
export function historyPageFilter(search: string, cursor?: HistoryCursor): string | null {
  const searchFilter = search ? historySearchFilter(search) : null
  const cursorFilter = cursor?.date ? `date.lt.${cursor.date},date.is.null` : null
  if (searchFilter && cursorFilter) return `and(or(${searchFilter}),or(${cursorFilter}))`
  return searchFilter || cursorFilter
}

/**
 * Page by whole days so a row limit never presents partial-day macro totals.
 * A usual page costs one bounded request. If its lookahead shares the final day,
 * retain those rows and fetch ONLY the remainder of that day in bounded batches.
 * Date, logged_at and id ordering must be identical in every fetchRows request.
 */
export async function loadCompleteHistoryPage<T extends { id: string; date: string | null }>(
  fetchRows: (request: HistoryRequest) => Promise<T[]>,
  cursor?: HistoryCursor,
  pageSize = HISTORY_PAGE_SIZE,
): Promise<{ rows: T[]; cursor: HistoryCursor | undefined; hasMore: boolean }> {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error('Invalid history page size')
  if (cursor?.date === null) return { rows: [], cursor, hasMore: false }
  const fetched = await fetchRows({ cursor, offset: 0, limit: pageSize + 1 })
  const rows = fetched.slice(0, pageSize)
  const boundary = rows.at(-1)
  if (!boundary) return { rows: [], cursor, hasMore: false }

  if (fetched.length > pageSize && fetched[pageSize].date === boundary.date) {
    // Include the lookahead instead of fetching the same boundary rows again.
    rows.push(fetched[pageSize])
    let offset = rows.filter(row => row.date === boundary.date).length
    for (;;) {
      const batch = await fetchRows({ boundary: { date: boundary.date }, offset, limit: HISTORY_DAY_BATCH_SIZE })
      rows.push(...batch)
      offset += batch.length
      if (batch.length < HISTORY_DAY_BATCH_SIZE) break
    }
    return {
      rows,
      cursor: { date: boundary.date },
      // Conservatively allow another page; it may be empty if this was the last dated day.
      hasMore: boundary.date !== null,
    }
  }
  return {
    rows,
    cursor: { date: boundary.date },
    hasMore: fetched.length > pageSize && boundary.date !== null,
  }
}

export function mergeHistoryRows<T extends { id: string; date: string | null; logged_at: string; created_at: string }>(
  previous: T[], incoming: T[],
): T[] {
  const rows = new Map(previous.map(row => [row.id, row]))
  for (const row of incoming) rows.set(row.id, row)
  return Array.from(rows.values()).sort((a, b) => {
    if (a.date === null && b.date !== null) return 1
    if (b.date === null && a.date !== null) return -1
    return (b.date || '').localeCompare(a.date || '') ||
      (b.logged_at || '').localeCompare(a.logged_at || '') || b.id.localeCompare(a.id)
  })
}

/** Only coalesce pending work. Create a new pool PER MOUNT, never a private-data global cache. */
export function createHistoryRequestPool() {
  const pending = new Map<string, Promise<unknown>>()
  return {
    run<T>(key: string, load: () => Promise<T>): Promise<T> {
      const existing = pending.get(key)
      if (existing) return existing as Promise<T>
      const request = Promise.resolve().then(load)
      pending.set(key, request)
      const release = () => { if (pending.get(key) === request) pending.delete(key) }
      void request.then(release, release)
      return request
    },
  }
}

interface HistoryMeal {
  id: string
  date: string | null
  created_at: string
  meal_title: string
  description: string | null
  calories: number
  protein: number
  carbs: number
  fat: number
}

export function matchesHistorySearch(meal: Pick<HistoryMeal, 'meal_title' | 'description'>, search: string): boolean {
  const term = search.toLowerCase()
  return !term || meal.meal_title.toLowerCase().includes(term) || !!meal.description?.toLowerCase().includes(term)
}

/** Do not create a misleading one-row day for a copy saved into an as-yet-unloaded older day. */
export function isWithinLoadedHistory(date: string | null, cursor: HistoryCursor | undefined, hasMore: boolean): boolean {
  return !hasMore || !!cursor && (cursor.date === null || date !== null && date >= cursor.date)
}

export function groupHistoryMeals<T extends HistoryMeal>(meals: T[], search: string) {
  const term = search.toLowerCase()
  const groups = new Map<string, {
    date: string
    meals: T[]
    totals: { calories: number; protein: number; carbs: number; fat: number }
  }>()
  for (const meal of meals) {
    if (term && !meal.meal_title.toLowerCase().includes(term) && !meal.description?.toLowerCase().includes(term)) continue
    const date = meal.date || meal.created_at?.split('T')[0] || 'Unknown'
    let group = groups.get(date)
    if (!group) {
      group = { date, meals: [], totals: { calories: 0, protein: 0, carbs: 0, fat: 0 } }
      groups.set(date, group)
    }
    group.meals.push(meal)
    group.totals.calories += meal.calories || 0
    group.totals.protein += meal.protein || 0
    group.totals.carbs += meal.carbs || 0
    group.totals.fat += meal.fat || 0
  }
  return Array.from(groups.values()).sort((a, b) => b.date.localeCompare(a.date))
}

const dayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
const timeFormatter = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })

export function formatHistoryDate(dateStr: string, today: string): string {
  if (dateStr === today) return 'Today'
  // Calendar arithmetic, not a 24-hour subtraction, also works across DST changes.
  const yesterday = new Date(`${today}T12:00:00`)
  yesterday.setDate(yesterday.getDate() - 1)
  const date = new Date(`${dateStr}T12:00:00`)
  if (Number.isNaN(date.getTime())) return dateStr
  if (date.getTime() === yesterday.getTime()) return 'Yesterday'
  return dayFormatter.format(date)
}

export function formatHistoryTime(isoStr: string): string {
  const date = new Date(isoStr)
  return Number.isNaN(date.getTime()) ? '' : timeFormatter.format(date)
}
