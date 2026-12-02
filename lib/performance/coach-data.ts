import type { SupabaseClient } from '@supabase/supabase-js'

export interface CoachPageResult<T> {
  data: T[] | null
  error: { message: string } | null
  count?: number | null
}

export interface CoachReadOptions {
  signal?: AbortSignal
  isCurrent?: () => boolean
}

/** No shared cache: every read uses the caller's authenticated, RLS-bound client. */
export async function readAllCoachRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<CoachPageResult<T>>,
  { signal, isCurrent = () => true }: CoachReadOptions = {},
  pageSize = 500,
): Promise<T[] | null> {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error('Invalid coach page size')
  const rows: T[] = []
  let offset = 0
  let total: number | null = null
  while (!signal?.aborted && isCurrent()) {
    const result = await fetchPage(offset, offset + pageSize - 1)
    if (signal?.aborted || !isCurrent()) return null
    if (result.error) throw new Error(result.error.message)
    if (offset === 0) total = result.count ?? null
    if (!result.data?.length) return rows
    rows.push(...result.data)
    offset += result.data.length
    // Advance by actual rows, not requested size: PostgREST may cap pages lower.
    // An exact first-page count avoids a redundant empty request for small scopes.
    if (total !== null && offset >= total) return rows
  }
  return null
}

/** Bound URL size and fan-out; empty scopes never turn into unfiltered reads. */
export async function readScopedCoachRows<T>(
  ids: readonly string[],
  fetchPage: (ids: string[], from: number, to: number) => PromiseLike<CoachPageResult<T>>,
  options: CoachReadOptions = {},
  chunkSize = 100,
  concurrency = 3,
): Promise<T[] | null> {
  if (!Number.isInteger(chunkSize) || chunkSize < 1 || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error('Invalid coach query bounds')
  }
  const uniqueIds = [...new Set(ids)]
  const chunks: string[][] = []
  for (let i = 0; i < uniqueIds.length; i += chunkSize) chunks.push(uniqueIds.slice(i, i + chunkSize))
  const results: Array<T[] | null> = new Array(chunks.length)
  let next = 0
  let failed = false
  const isCurrent = () => !failed && !options.signal?.aborted && (options.isCurrent?.() ?? true)
  const workers = Array.from({ length: Math.min(concurrency, chunks.length) }, async () => {
    while (isCurrent()) {
      const index = next++
      if (index >= chunks.length) return
      try {
        results[index] = await readAllCoachRows(
          (from, to) => fetchPage(chunks[index], from, to),
          { ...options, isCurrent },
        )
      } catch (error) {
        failed = true
        throw error
      }
    }
  })
  await Promise.all(workers)
  return isCurrent() ? results.flatMap(rows => rows || []) : null
}

export interface CoachTeam {
  id: string
  name: string
  sport: string | null
  invite_code: string
}

export interface CoachAthlete {
  id: string
  profile_id: string
  sport: string | null
  position: string | null
  weight_lbs: number | null
  goal_phase: string | null
  season_phase: string | null
  user_type: string | null
  activity_level: string | null
  training_style: string | null
  created_at: string | null
  profile: { full_name: string | null; email: string | null } | null
}

export interface CoachMember {
  athlete_id: string
  team_id: string
  athlete: CoachAthlete | null
}

export interface CoachRosterMember extends CoachMember {
  team_ids: string[]
}

export interface CoachRoster {
  teams: CoachTeam[]
  members: CoachRosterMember[]
  athleteIds: string[]
  teamNames: Record<string, string>
}

/** One athlete per dashboard row, without losing any of their team memberships. */
export function mergeCoachMemberships(
  members: CoachMember[],
  assignments: Array<Omit<CoachMember, 'team_id'>>,
): CoachRosterMember[] {
  const byAthlete = new Map<string, CoachRosterMember>()
  for (const member of members) {
    // A null joined athlete is not an accessible roster profile.
    if (!member.athlete) continue
    const existing = byAthlete.get(member.athlete_id)
    if (existing) {
      if (!existing.team_ids.includes(member.team_id)) existing.team_ids.push(member.team_id)
    } else {
      byAthlete.set(member.athlete_id, { ...member, team_ids: [member.team_id] })
    }
  }
  for (const assignment of assignments) {
    if (!assignment.athlete || byAthlete.has(assignment.athlete_id)) continue
    byAthlete.set(assignment.athlete_id, {
      ...assignment, team_id: 'direct_assignment', team_ids: ['direct_assignment'],
    })
  }
  return [...byAthlete.values()]
}

const ATHLETE_FIELDS = `id, profile_id, sport, position, weight_lbs, goal_phase,
  season_phase, user_type, activity_level, training_style, created_at,
  profile:profiles(full_name, email)`

/** Caller must verify the coach/admin profile before starting any roster reads. */
export async function loadCoachRoster(
  client: SupabaseClient,
  coachId: string,
  adminAccess: boolean,
  options: CoachReadOptions = {},
): Promise<CoachRoster | null> {
  const teamsPromise = readAllCoachRows<CoachTeam>((from, to) => {
    let query = client.from('teams').select('id, name, sport, invite_code', { count: from === 0 ? 'exact' : undefined })
    if (!adminAccess) query = query.eq('coach_id', coachId)
    return query.order('id').range(from, to).abortSignal(options.signal ?? new AbortController().signal)
  }, options)
  const assignmentsPromise = readAllCoachRows<Omit<CoachMember, 'team_id'>>((from, to) => {
    let query = client.from('athlete_coach_assignments')
      .select(`athlete_id, athlete:athletes(${ATHLETE_FIELDS})`, { count: from === 0 ? 'exact' : undefined })
    if (!adminAccess) query = query.eq('coach_id', coachId)
    return query.order('athlete_id').order('coach_id').range(from, to)
      .abortSignal(options.signal ?? new AbortController().signal)
      .returns<Array<Omit<CoachMember, 'team_id'>>>()
  }, options)
  // Team membership does not wait for the independent direct-assignment request.
  const membersPromise = teamsPromise.then(teams => teams && readScopedCoachRows<CoachMember>(
    teams.map(team => team.id),
    (ids, from, to) => client.from('team_members')
      .select(`athlete_id, team_id, athlete:athletes(${ATHLETE_FIELDS})`, { count: from === 0 ? 'exact' : undefined })
      .in('team_id', ids).order('team_id').order('athlete_id').range(from, to)
      .abortSignal(options.signal ?? new AbortController().signal).returns<CoachMember[]>(),
    options,
  ))
  const [teams, assignments, members] = await Promise.all([teamsPromise, assignmentsPromise, membersPromise])
  if (!teams || !assignments || !members) return null
  const merged = mergeCoachMemberships(members, assignments)
  return {
    teams,
    members: merged,
    athleteIds: merged.map(member => member.athlete_id),
    teamNames: { ...Object.fromEntries(teams.map(team => [team.id, team.name])), direct_assignment: 'Direct Assignment' },
  }
}

export interface CoachMealSummary {
  athlete_id: string
  date: string
  total_calories: number
  total_protein: number
  total_carbs: number
  total_fat: number
  meal_count: number
}

export interface CoachRecommendation {
  athlete_id: string
  daily_calories: number
  daily_protein_g: number
}

export interface CoachWellnessCheckin {
  athlete_id: string
  date: string
  energy: number
  stress: number
  soreness: number
  hydration: number
  sleep_hours: number
  training_type: string | null
  wellness_score: number
}

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export interface CoachDateRange {
  today: string
  rangeStartStr: string
  effectiveEndStr: string
  effectiveRangeDays: number
  wellnessStartStr: string
  singleDay: boolean
}

export function getCoachDateRange(
  timeRange: number, customMode: boolean, customStart: string, customEnd: string, now = new Date(),
): CoachDateRange {
  const today = localDate(now)
  const completeCustom = customMode && !!customStart && !!customEnd
  const start = new Date(now)
  start.setDate(start.getDate() - (timeRange === 1 ? 0 : timeRange))
  const rangeStartStr = completeCustom ? customStart : localDate(start)
  const effectiveEndStr = completeCustom ? customEnd : today
  const customDays = (new Date(`${customEnd}T12:00:00`).getTime() - new Date(`${customStart}T12:00:00`).getTime()) / 86400000
  if (completeCustom && (!Number.isFinite(customDays) || customDays < 0)) throw new Error('Choose a valid date range.')
  const wellnessStart = new Date(now)
  wellnessStart.setDate(wellnessStart.getDate() - Math.max(timeRange, 14))
  return {
    today, rangeStartStr, effectiveEndStr,
    effectiveRangeDays: completeCustom ? Math.max(1, Math.ceil(customDays) + 1) : timeRange,
    // Historical custom ranges must not be clipped to the last 14 days.
    wellnessStartStr: rangeStartStr < localDate(wellnessStart) ? rangeStartStr : localDate(wellnessStart),
    singleDay: !completeCustom && timeRange === 1,
  }
}

export async function loadCoachRecommendations(client: SupabaseClient, ids: string[], options: CoachReadOptions = {}) {
  return readScopedCoachRows<CoachRecommendation>(ids, (chunk, from, to) => client.from('nutrition_recommendations')
    .select('athlete_id, daily_calories, daily_protein_g', { count: from === 0 ? 'exact' : undefined })
    .in('athlete_id', chunk).order('athlete_id').range(from, to)
    .abortSignal(options.signal ?? new AbortController().signal), options)
}

export async function loadCoachRangeData(
  client: SupabaseClient, ids: string[], range: CoachDateRange, options: CoachReadOptions = {},
) {
  const [meals, wellness] = await Promise.all([
    readScopedCoachRows<CoachMealSummary>(ids, (chunk, from, to) => client.from('coach_meal_summary')
      .select('athlete_id, date, total_calories, total_protein, total_carbs, total_fat, meal_count', { count: from === 0 ? 'exact' : undefined })
      .in('athlete_id', chunk).gte('date', range.rangeStartStr).lte('date', range.effectiveEndStr)
      .order('athlete_id').order('date').range(from, to)
      .abortSignal(options.signal ?? new AbortController().signal), options),
    readScopedCoachRows<CoachWellnessCheckin>(ids, (chunk, from, to) => client.from('coach_wellness_summary')
      .select('athlete_id, date, energy, stress, soreness, hydration, sleep_hours, training_type, wellness_score', { count: from === 0 ? 'exact' : undefined })
      .in('athlete_id', chunk).gte('date', range.wellnessStartStr).lte('date', range.effectiveEndStr)
      .order('date', { ascending: false }).order('athlete_id').range(from, to)
      .abortSignal(options.signal ?? new AbortController().signal), options),
  ])
  return meals && wellness ? { meals, wellness, range } : null
}

export function groupCoachRowsByAthlete<T extends { athlete_id: string }>(rows: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>()
  for (const row of rows) {
    const existing = grouped.get(row.athlete_id)
    if (existing) existing.push(row)
    else grouped.set(row.athlete_id, [row])
  }
  return grouped
}

export interface CoachUnreadMessage { id: string; athlete_id: string; sender_name?: string }
export interface CoachChatSummaryRow {
  athlete_id: string
  message: string
  created_at: string
  receiver_id: string
  read: boolean | null
}
export interface CoachConversation {
  athlete_id: string
  athlete_name: string
  last_message: string
  last_message_time: string
  unread_count: number
  total_count: number
}

/** Keep the existing recent 100-message window; unread totals are read separately. */
export function buildCoachConversations(messages: CoachChatSummaryRow[], unread: CoachUnreadMessage[], names: ReadonlyMap<string, string>): CoachConversation[] {
  const unreadByAthlete = new Map<string, number>()
  for (const message of unread) unreadByAthlete.set(message.athlete_id, (unreadByAthlete.get(message.athlete_id) || 0) + 1)
  const conversations = new Map<string, CoachConversation>()
  for (const message of messages) {
    const existing = conversations.get(message.athlete_id)
    if (existing) existing.total_count++
    else conversations.set(message.athlete_id, {
      athlete_id: message.athlete_id,
      athlete_name: names.get(message.athlete_id) || 'Unknown',
      last_message: message.message,
      last_message_time: message.created_at,
      unread_count: unreadByAthlete.get(message.athlete_id) || 0,
      total_count: 1,
    })
  }
  return [...conversations.values()]
}

export async function loadCoachUnread(client: SupabaseClient, coachId: string, options: CoachReadOptions = {}) {
  return readAllCoachRows<CoachUnreadMessage>((from, to) => client.from('chat_messages')
    .select('id, athlete_id', { count: from === 0 ? 'exact' : undefined })
    .eq('receiver_id', coachId).eq('read', false).order('id').range(from, to)
    .abortSignal(options.signal ?? new AbortController().signal), options)
}

export async function loadCoachInbox(client: SupabaseClient, coachId: string, options: CoachReadOptions = {}) {
  const { data, error } = await client.from('chat_messages')
    .select('athlete_id, message, created_at, receiver_id, read')
    .or(`receiver_id.eq.${coachId},sender_id.eq.${coachId}`)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100)
    .abortSignal(options.signal ?? new AbortController().signal)
  if (options.signal?.aborted || (options.isCurrent && !options.isCurrent())) return null
  if (error) throw new Error(error.message)
  return (data || []) as CoachChatSummaryRow[]
}

export async function loadCoachPendingSupplements(client: SupabaseClient, ids: string[], options: CoachReadOptions = {}) {
  return readScopedCoachRows<{ id: string; athlete_id: string }>(ids, (chunk, from, to) => client.from('supplements')
    .select('id, athlete_id', { count: from === 0 ? 'exact' : undefined })
    .in('athlete_id', chunk).eq('status', 'pending').order('id').range(from, to)
    .abortSignal(options.signal ?? new AbortController().signal), options)
}
