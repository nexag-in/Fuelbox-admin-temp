export type Schedule = "mon_to_fri" | "mon_to_sat";
export type MealName = "Breakfast" | "Lunch" | "Dinner";
export type MealSlot = { meal: MealName; time: string };

export const MEALS: { name: MealName; hint: string; placeholder: string }[] = [
  { name: "Breakfast", hint: "Morning start", placeholder: "07:30 AM" },
  { name: "Lunch", hint: "Midday main", placeholder: "12:30 PM" },
  { name: "Dinner", hint: "Evening meal", placeholder: "07:30 PM" },
];

export const GOALS = ["Weight Loss", "Weight Gain", "Muscle Gain", "Healthy Meal"] as const;

const parse = (d: string) => {
  const [y = 1970, m = 1, day = 1] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
};
const fmt = (d: Date) => d.toISOString().slice(0, 10);

export const todayISO = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};

export const addDays = (d: string, n: number) => {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fmt(x);
};

export const isWorkingDay = (d: string, schedule: Schedule) => {
  const wd = parse(d).getUTCDay();
  if (wd === 0) return false;
  if (wd === 6 && schedule === "mon_to_fri") return false;
  return true;
};

/** All delivery dates for a plan, skipping off-days and skip dates. */
export function deliveryDates(start: string, duration: number, schedule: Schedule, skips: string[] = []) {
  const skipSet = new Set(skips);
  const out: string[] = [];
  let d = start;
  let guard = 0;
  while (out.length < duration && guard < 1000) {
    if (isWorkingDay(d, schedule) && !skipSet.has(d)) out.push(d);
    d = addDays(d, 1);
    guard++;
  }
  return out;
}

export function computeEndDate(start: string, duration: number, schedule: Schedule, skips: string[] = []) {
  if (!start || duration < 1) return start;
  const dates = deliveryDates(start, duration, schedule, skips);
  return dates[dates.length - 1] ?? start;
}

export const formatDate = (d?: string | null) => {
  if (!d) return "—";
  return parse(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
};

export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

/* ---------- meal-level tracking (entries from 2026-11-26 onward) ---------- */

export type MealKey = "breakfast" | "lunch" | "dinner";
export const mealKey = (m: MealName) => m.toLowerCase() as MealKey;
export const mealName = (k: string) => (k.charAt(0).toUpperCase() + k.slice(1)) as MealName;

export type MealLog = {
  id: string; subscription_id: string; log_date: string; meal_type: MealKey;
  status: "delivered" | "skipped" | "rejected" | "scheduled"; action_type: "skip" | "reject" | null;
  is_carry_forward: boolean; created_at?: string;
};
export type DayMealStatus = "delivered" | "upcoming" | "skipped" | "rejected";
export type PlanDay = { n: number; date: string; carry: boolean; meals: { meal: MealName; status: DayMealStatus }[] };

/** The next `count` working days strictly after `d`. */
export function workingDaysAfter(d: string, count: number, schedule: Schedule) {
  const out: string[] = [];
  let x = d;
  let guard = 0;
  while (out.length < count && guard < 1000) {
    x = addDays(x, 1);
    if (isWorkingDay(x, schedule)) out.push(x);
    guard++;
  }
  return out;
}

/** Original end date: package days shifted only by legacy full-day skips. */
export const baseEndDate = (start: string, duration: number, schedule: Schedule, legacySkips: string[]) =>
  computeEndDate(start, duration, schedule, legacySkips);

/** Date the (existingCount+1)-th carried-forward meal of one type lands on. */
export const carryForwardDate = (baseEnd: string, schedule: Schedule, existingCount: number) =>
  workingDaysAfter(baseEnd, existingCount + 1, schedule)[existingCount] ?? baseEnd;

/** End date = later of the base end and the last carried-forward meal. */
export const endWithCarry = (baseEnd: string, logs: MealLog[]) =>
  logs.filter((l) => l.is_carry_forward).reduce((m, l) => (l.log_date > m ? l.log_date : m), baseEnd);

/** Every plan day (package days + carry-forward days) with per-meal status. */
export function planDays(
  start: string, duration: number, schedule: Schedule, legacySkips: string[],
  meals: MealName[], logs: MealLog[], today: string,
): PlanDay[] {
  const marks = new Map<string, MealLog>();
  for (const l of logs) if (!l.is_carry_forward) marks.set(`${l.log_date}|${l.meal_type}`, l);
  const status = (date: string, meal: MealName): DayMealStatus => {
    const m = marks.get(`${date}|${mealKey(meal)}`);
    if (m?.status === "skipped") return "skipped";
    if (m?.status === "rejected") return "rejected";
    if (m?.status === "delivered") return "delivered";
    return "upcoming";
  };
  const base = deliveryDates(start, duration, schedule, legacySkips);
  const days = new Map<string, { carry: boolean; meals: Set<MealName> }>();
  for (const d of base) days.set(d, { carry: false, meals: new Set(meals) });
  for (const l of logs) {
    if (!l.is_carry_forward) continue;
    const cur = days.get(l.log_date) ?? { carry: true, meals: new Set<MealName>() };
    cur.meals.add(mealName(l.meal_type));
    days.set(l.log_date, cur);
  }
  const order: MealName[] = ["Breakfast", "Lunch", "Dinner"];
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v], i) => ({
    n: i + 1, date, carry: v.carry,
    meals: order.filter((m) => v.meals.has(m)).map((meal) => ({ meal, status: status(date, meal) })),
  }));
}

export function dayStatus(day: PlanDay): DayMealStatus {
  if (day.meals.some((m) => m.status === "rejected")) return "rejected";
  if (day.meals.some((m) => m.status === "skipped")) return "skipped";
  if (day.meals.length && day.meals.every((m) => m.status === "delivered")) return "delivered";
  return "upcoming";
}

/** Summarize displayed delivery dates, not individual meal boxes. */
export function daySummary(days: PlanDay[]) {
  return {
    total: days.length,
    delivered: days.filter((d) => d.meals.length > 0 && d.meals.every((m) => m.status === "delivered")).length,
    skipped: days.filter((d) => d.meals.some((m) => m.status === "skipped")).length,
    remaining: days.filter((d) => d.meals.some((m) => m.status === "upcoming")).length,
  };
}

/** Meals the kitchen prepares that day: skipped ones are removed, rejected ones were still cooked. */
export const kitchenMeals = (day: PlanDay) => day.meals.filter((m) => m.status !== "skipped").map((m) => m.meal);

/** Recalculate extensions after an explicit plan edit without losing existing meal marks. */
export function editedSchedule(start: string, duration: number, schedule: Schedule, skips: string[], meals: MealName[], logs: MealLog[]) {
  const base = deliveryDates(start, duration, schedule, skips);
  const end = computeEndDate(start, duration, schedule, skips);
  const counts = new Map<MealKey, number>();
  const updated = [...logs].sort((a, b) => a.log_date.localeCompare(b.log_date)).map((l) => {
    if (!l.is_carry_forward) return l;
    const n = counts.get(l.meal_type) ?? 0;
    counts.set(l.meal_type, n + 1);
    return { ...l, log_date: carryForwardDate(end, schedule, n) };
  });
  for (const l of updated) {
    if (!meals.some((m) => mealKey(m) === l.meal_type)) throw new Error("A meal with tracking history cannot be removed.");
    if (!l.is_carry_forward && !base.includes(l.log_date) && !updated.some((c) => c.is_carry_forward && c.log_date === l.log_date && c.meal_type === l.meal_type)) {
      throw new Error(`The new schedule excludes a tracked meal on ${formatDate(l.log_date)}. Keep that date in the plan.`);
    }
  }
  return { logs: updated, end: endWithCarry(end, updated) };
}
