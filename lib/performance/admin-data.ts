import type { SupabaseClient } from '@supabase/supabase-js'

export interface AdminReadOptions {
  signal: AbortSignal
  isCurrent: () => boolean
}

export interface AdminProfile {
  id: string
  full_name: string
  email: string
  phone: string | null
  role: string
  subscription_status: string | null
  created_at: string
}

export interface AdminTeam {
  id: string
  name: string
  sport: string | null
  invite_code: string
  coach_id: string
  created_at: string
}

export interface AdminTeamMember {
  team_id: string
  athlete_id: string
}

export interface AdminAthlete {
  id: string
  profile_id: string
  sport: string | null
  position: string | null
  weight_lbs: number | null
  goal_phase: string | null
  season_phase: string | null
}

export interface AdminCoachAssignment {
  id: string
  athlete_id: string
  coach_id: string
}

export interface AdminNutritionRec {
  athlete_id: string
  daily_calories: number
  daily_protein_g: number
  daily_carbs_g: number
  daily_fat_g: number
}

export interface AdminMealLog {
  id: string
  athlete_id: string
  date: string
  calories: number
  protein: number
}

export interface AdminCheckin {
  athlete_id: string
  date: string
  energy: number
  stress: number
  soreness: number
  sleep_hours: number
  hydration_status: number
}

export interface AdminSetting {
  setting_key: string
  setting_value: unknown
}

export interface AdminPendingSupplement {
  id: string
  athlete_id: string
}

export interface AdminPastDueSubscription {
  id: string
  athlete_id: string
  status: string
  updated_at: string | null
  created_at: string
}

export interface AdminCore {
  profiles: AdminProfile[]
  teams: AdminTeam[]
  teamMembers: AdminTeamMember[]
  athletes: AdminAthlete[]
  coachAssignments: AdminCoachAssignment[]
}

export interface AdminInsights {
  nutritionRecs: AdminNutritionRec[] | null
  mealLogs: AdminMealLog[] | null
  checkins: AdminCheckin[] | null
  settings: AdminSetting[] | null
  pendingSupplements: AdminPendingSupplement[] | null
  pastDueSubscriptions: AdminPastDueSubscription[] | null
  /** Field names above; null means failed, while [] is a successful empty read. */
  failedSections: string[]
}

interface QueryResult<T> {
  data: T[] | null
  error: { message: string } | null
}

function isActive(options: AdminReadOptions): boolean {
  return !options.signal.aborted && options.isCurrent()
}

// Factories also turn synchronous query-construction failures into rejections,
// so one section cannot prevent its independent siblings from starting.
async function readRows<T>(request: () => PromiseLike<QueryResult<T>>): Promise<T[]> {
  const { data, error } = await request()
  if (error) throw new Error(error.message)
  return data ?? []
}

async function readOptionalRows<T>(request: () => PromiseLike<QueryResult<T>>): Promise<T[] | null> {
  try {
    return await readRows(request)
  } catch {
    return null
  }
}

/**
 * Call only after the component validates the admin role. Uses only its supplied
 * authenticated/RLS-bound client and lifetime; no shared cache, auth or writes.
 * Required directory reads run together, independently of loadAdminInsights.
 */
export async function loadAdminCore(
  client: SupabaseClient,
  options: AdminReadOptions,
): Promise<AdminCore | null> {
  if (!isActive(options)) return null
  try {
    const [profiles, teams, teamMembers, athletes, coachAssignments] = await Promise.all([
      readRows(() => client.from('profiles')
        .select('id, full_name, email, phone, role, subscription_status, created_at')
        .order('created_at', { ascending: false }).abortSignal(options.signal).returns<AdminProfile[]>()),
      readRows(() => client.from('teams')
        .select('id, name, sport, invite_code, coach_id, created_at')
        .order('name').abortSignal(options.signal).returns<AdminTeam[]>()),
      readRows(() => client.from('team_members')
        .select('team_id, athlete_id').abortSignal(options.signal).returns<AdminTeamMember[]>()),
      readRows(() => client.from('athletes')
        .select('id, profile_id, sport, position, weight_lbs, goal_phase, season_phase')
        .abortSignal(options.signal).returns<AdminAthlete[]>()),
      readRows(() => client.from('athlete_coach_assignments')
        .select('id, athlete_id, coach_id').abortSignal(options.signal).returns<AdminCoachAssignment[]>()),
    ])
    if (!isActive(options)) return null
    // Preserve the dashboard's athlete/member-only directory semantics.
    const athleteProfileIds = new Set(profiles
      .filter(profile => profile.role === 'athlete' || profile.role === 'member')
      .map(profile => profile.id))
    return {
      profiles, teams, teamMembers, coachAssignments,
      athletes: athletes.filter(athlete => athleteProfileIds.has(athlete.profile_id)),
    }
  } catch (error) {
    // Abort errors may arrive either as query errors or rejected requests.
    if (!isActive(options)) return null
    throw error
  }
}

/** Optional reads settle independently; canceled/obsolete batches are discarded. */
export async function loadAdminInsights(
  client: SupabaseClient,
  options: AdminReadOptions,
): Promise<AdminInsights | null> {
  if (!isActive(options)) return null
  const [nutritionRecs, mealLogs, checkins, settings, pendingSupplements, pastDueSubscriptions] = await Promise.all([
    readOptionalRows(() => client.from('nutrition_recommendations')
      .select('athlete_id, daily_calories, daily_protein_g, daily_carbs_g, daily_fat_g')
      .abortSignal(options.signal).returns<AdminNutritionRec[]>()),
    readOptionalRows(() => client.from('meal_logs')
      .select('id, athlete_id, date, calories, protein')
      .order('date', { ascending: false }).limit(200)
      .abortSignal(options.signal).returns<AdminMealLog[]>()),
    readOptionalRows(() => client.from('daily_checkins')
      .select('athlete_id, date, energy, stress, soreness, sleep_hours, hydration_status')
      .order('date', { ascending: false }).limit(200)
      .abortSignal(options.signal).returns<AdminCheckin[]>()),
    readOptionalRows(() => client.from('admin_settings')
      .select('setting_key, setting_value').abortSignal(options.signal).returns<AdminSetting[]>()),
    readOptionalRows(() => client.from('supplements')
      .select('id, athlete_id').eq('status', 'pending').order('created_at', { ascending: false })
      .abortSignal(options.signal).returns<AdminPendingSupplement[]>()),
    readOptionalRows(() => client.from('subscriptions')
      .select('id, athlete_id, status, updated_at, created_at').eq('status', 'past_due')
      .abortSignal(options.signal).returns<AdminPastDueSubscription[]>()),
  ])
  if (!isActive(options)) return null
  const sections = { nutritionRecs, mealLogs, checkins, settings, pendingSupplements, pastDueSubscriptions }
  return {
    ...sections,
    failedSections: Object.entries(sections).filter(([, rows]) => rows === null).map(([name]) => name),
  }
}
