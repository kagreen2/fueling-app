type MealMacros = {
  calories?: number | null
  protein?: number | null
  carbs?: number | null
  fat?: number | null
}

export function sumMealMacros(meals: readonly MealMacros[]) {
  return meals.reduce<{ calories: number; protein: number; carbs: number; fat: number }>((totals, meal) => ({
    calories: totals.calories + (meal.calories || 0),
    protein: totals.protein + (meal.protein || 0),
    carbs: totals.carbs + (meal.carbs || 0),
    fat: totals.fat + (meal.fat || 0),
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 })
}

// Date-only values must stay in the athlete's local calendar, including DST.
export function offsetCalendarDate(date: string, offset: number): string {
  const [year, month, day] = date.split('-').map(Number)
  const shifted = new Date(year, month - 1, day + offset, 12)
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-${String(shifted.getDate()).padStart(2, '0')}`
}

export function countCheckinStreak(dates: readonly string[], today: string): number {
  const loggedDates = new Set(dates)
  let streak = 0
  while (loggedDates.has(offsetCalendarDate(today, -streak))) streak++
  return streak
}

export function countProteinStreak(
  meals: readonly { date: string; protein?: number | null }[],
  proteinGoal: number,
  today: string,
): number {
  if (!(proteinGoal > 0)) return 0
  const proteinByDate = new Map<string, number>()
  for (const meal of meals) {
    proteinByDate.set(meal.date, (proteinByDate.get(meal.date) || 0) + (meal.protein || 0))
  }
  let streak = 0
  // Today is still in progress and must not break yesterday's streak.
  while ((proteinByDate.get(offsetCalendarDate(today, -(streak + 1))) || 0) >= proteinGoal) streak++
  return streak
}

/**
 * Component-local request coordination, not a data cache. A burst shares one
 * promise and queues one fresh pass so a mutation during a load is not missed.
 * Each pass still validates the current user and uses user-scoped RLS queries.
 */
export function createCoalescedTask(task: () => Promise<void>): () => Promise<void> {
  let inFlight: Promise<void> | null = null
  let rerun = false
  return () => {
    if (inFlight) {
      rerun = true
      return inFlight
    }
    inFlight = Promise.resolve().then(async () => {
      do {
        rerun = false
        await task()
      } while (rerun)
    }).finally(() => {
      inFlight = null
    })
    return inFlight
  }
}
