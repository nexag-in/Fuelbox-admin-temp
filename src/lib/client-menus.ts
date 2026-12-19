import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AllData } from "./data";
import type { MealName } from "./schedule";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export const CLIENT_MENU_SETUP_SQL = `-- Non-destructive migration for Step 5 Custom Meal Plan / Menu Assignment
CREATE TABLE IF NOT EXISTS public.fb_client_menus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL UNIQUE REFERENCES public.clients(id) ON DELETE CASCADE,
  menu_days JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fb_client_menus TO anon, authenticated;
ALTER TABLE public.fb_client_menus ENABLE ROW LEVEL SECURITY;
CREATE POLICY "open access" ON public.fb_client_menus FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);`;

export const WEEKDAYS_3 = ["Monday", "Tuesday", "Wednesday"] as const;
export const WEEKDAYS_6 = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export type Weekday3 = (typeof WEEKDAYS_3)[number];
export type Weekday6 = (typeof WEEKDAYS_6)[number];
export type MenuMode = "3day" | "6day";

export type MenuItemQty = {
  name: string;
  qty: string;
};

export type MealMenuSlotEntry = {
  dish: string;
  items: MenuItemQty[];
  notes?: string;
};

export type DayMealsMap = Partial<Record<MealName, MealMenuSlotEntry>>;

export type ClientMenuSchedule = {
  mode: MenuMode;
  days: Partial<Record<Weekday6, DayMealsMap>>;
};

export type ClientMenuRecord = {
  id: string;
  client_id: string;
  menu_days: ClientMenuSchedule;
  updated_at: string;
};

/** Exact fixed 3-day rotating master menu extracted from FuelBox Meal Minder (Monday, Tuesday, Wednesday). */
export const FIXED_3DAY_MASTER_MENU: Record<Weekday3, Record<MealName, MealMenuSlotEntry>> = {
  Monday: {
    Breakfast: {
      dish: "Day 1 Breakfast",
      items: [
        { name: "Oats", qty: "50g" },
        { name: "Black Chana", qty: "50g" },
        { name: "Fruits", qty: "100g" },
        { name: "Banana", qty: "1 pc" },
      ],
    },
    Lunch: {
      dish: "Day 1 Lunch",
      items: [
        { name: "Rice", qty: "150g" },
        { name: "Chicken Curry", qty: "150g" },
        { name: "Mixed Veg", qty: "100g" },
        { name: "Chapati", qty: "2 pcs" },
        { name: "Dal", qty: "100g" },
      ],
    },
    Dinner: {
      dish: "Day 1 Dinner",
      items: [
        { name: "Chapati", qty: "2 pcs" },
        { name: "Paneer Bhurji", qty: "100g" },
        { name: "Mixed Veg", qty: "80g" },
        { name: "Dal", qty: "80g" },
        { name: "Curd", qty: "100g" },
      ],
    },
  },
  Tuesday: {
    Breakfast: {
      dish: "Day 2 Breakfast",
      items: [
        { name: "Poha", qty: "50g" },
        { name: "Boiled Eggs", qty: "2 pcs" },
        { name: "Fruits", qty: "100g" },
      ],
    },
    Lunch: {
      dish: "Day 2 Lunch",
      items: [
        { name: "Rice", qty: "150g" },
        { name: "Egg Curry", qty: "2 pcs" },
        { name: "Mixed Veg", qty: "100g" },
        { name: "Dal", qty: "100g" },
        { name: "Salad", qty: "80g" },
      ],
    },
    Dinner: {
      dish: "Day 2 Dinner",
      items: [
        { name: "Chapati", qty: "3 pcs" },
        { name: "Chicken Curry", qty: "120g" },
        { name: "Mixed Veg", qty: "80g" },
        { name: "Dal", qty: "80g" },
      ],
    },
  },
  Wednesday: {
    Breakfast: {
      dish: "Day 3 Breakfast",
      items: [
        { name: "Bread Omelette", qty: "2 pcs" },
        { name: "Sprouts", qty: "50g" },
        { name: "Fruits", qty: "100g" },
      ],
    },
    Lunch: {
      dish: "Day 3 Lunch",
      items: [
        { name: "Rice", qty: "150g" },
        { name: "Paneer Curry", qty: "120g" },
        { name: "Mixed Veg", qty: "100g" },
        { name: "Dal", qty: "100g" },
      ],
    },
    Dinner: {
      dish: "Day 3 Dinner",
      items: [
        { name: "Khichdi", qty: "150g" },
        { name: "Curd", qty: "100g" },
        { name: "Salad", qty: "80g" },
      ],
    },
  },
};

export const REPEAT_SOURCE_DAY: Record<Weekday6, Weekday3> = {
  Monday: "Monday",
  Tuesday: "Tuesday",
  Wednesday: "Wednesday",
  Thursday: "Monday",
  Friday: "Tuesday",
  Saturday: "Wednesday",
};

function cloneSlot(slot: MealMenuSlotEntry): MealMenuSlotEntry {
  return {
    dish: slot.dish,
    items: slot.items.map((it) => ({ ...it })),
    ...(slot.notes ? { notes: slot.notes } : {}),
  };
}

/** Build default 3-day rotating schedule auto-filled from FuelBox Meal Minder for the selected meal slots. */
export function buildDefault3DayMenu(
  selectedMeals: MealName[]
): ClientMenuSchedule {
  const days: Partial<Record<Weekday6, DayMealsMap>> = {};
  for (const day of WEEKDAYS_3) {
    const map: DayMealsMap = {};
    for (const meal of selectedMeals) {
      map[meal] = cloneSlot(FIXED_3DAY_MASTER_MENU[day][meal]);
    }
    days[day] = map;
  }
  return { mode: "3day", days };
}

/** Expand a 3-day schedule to all 6 days (Monday-Saturday), copying Mon->Thu, Tue->Fri, Wed->Sat for any uncustomized days. */
export function expandScheduleTo6Days(
  schedule: ClientMenuSchedule,
  selectedMeals: MealName[]
): ClientMenuSchedule {
  const nextDays: Partial<Record<Weekday6, DayMealsMap>> = {};
  for (const day of WEEKDAYS_6) {
    const baseDay = REPEAT_SOURCE_DAY[day];
    const existingDay = schedule.days[day];
    const fallbackDay = schedule.days[baseDay];
    const map: DayMealsMap = {};
    for (const meal of selectedMeals) {
      const src =
        existingDay?.[meal] ??
        fallbackDay?.[meal] ??
        FIXED_3DAY_MASTER_MENU[baseDay][meal];
      map[meal] = cloneSlot(src);
    }
    nextDays[day] = map;
  }
  return { mode: "6day", days: nextDays };
}

/** Ensure an existing saved menu contains all selected meal slots (auto-filling any newly added slots cleanly). */
export function hydrateScheduleForMeals(
  schedule: ClientMenuSchedule | undefined,
  selectedMeals: MealName[]
): ClientMenuSchedule {
  if (!schedule) return buildDefault3DayMenu(selectedMeals);
  const mode: MenuMode = schedule.mode === "6day" ? "6day" : "3day";
  const targetDays = mode === "6day" ? WEEKDAYS_6 : WEEKDAYS_3;
  const days: Partial<Record<Weekday6, DayMealsMap>> = {};
  for (const day of targetDays) {
    const repeatBase = REPEAT_SOURCE_DAY[day];
    const existing = schedule.days[day];
    const map: DayMealsMap = {};
    for (const meal of selectedMeals) {
      const src =
        existing?.[meal] ??
        (mode === "6day" ? schedule.days[repeatBase]?.[meal] : undefined) ??
        FIXED_3DAY_MASTER_MENU[repeatBase][meal];
      map[meal] = cloneSlot(src);
    }
    days[day] = map;
  }
  return { mode, days };
}

/** Cleanly trim empty items while keeping mode and active days intact. */
export function normalizeMenuSchedule(
  schedule: ClientMenuSchedule,
  selectedMeals?: MealName[]
): ClientMenuSchedule {
  const mode: MenuMode = schedule.mode === "6day" ? "6day" : "3day";
  const allowedDays = mode === "6day" ? WEEKDAYS_6 : WEEKDAYS_3;
  const allowedMeals: MealName[] =
    selectedMeals && selectedMeals.length > 0
      ? selectedMeals
      : ["Breakfast", "Lunch", "Dinner"];

  const days: Partial<Record<Weekday6, DayMealsMap>> = {};
  for (const day of allowedDays) {
    const rawDay = schedule.days[day];
    if (!rawDay) continue;
    const map: DayMealsMap = {};
    for (const meal of allowedMeals) {
      const slot = rawDay[meal];
      if (!slot) continue;
      const items = (slot.items ?? [])
        .map((it) => ({
          name: (it.name ?? "").trim(),
          qty: (it.qty ?? "").trim(),
        }))
        .filter((it) => it.name || it.qty);
      const dish = (slot.dish ?? "").trim();
      const notes = (slot.notes ?? "").trim();
      map[meal] = {
        dish,
        items,
        ...(notes ? { notes } : {}),
      };
    }
    days[day] = map;
  }
  return { mode, days };
}

/** Parse weekday name (Monday..Saturday) from YYYY-MM-DD in UTC. Returns null on Sunday. */
export function weekdayFromDate(isoDate: string): Weekday6 | null {
  const [y = 1970, m = 1, d = 1] = isoDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  if (dow < 1 || dow > 6) return null;
  return WEEKDAYS_6[dow - 1] ?? null;
}

/**
 * Resolve what a client eats on `date` for `meal`:
 * - If customized to 6 days -> uses that specific weekday's custom menu (falling back to Mon->Thu/Tue->Fri/Wed->Sat if missing).
 * - Otherwise (3-day mode or no custom menu saved yet) -> maps Mon->Thu, Tue->Fri, Wed->Sat automatically.
 */
export function resolveMealForDate(
  menu: ClientMenuRecord | undefined,
  date: string,
  meal: MealName
): { entry: MealMenuSlotEntry; sourceLabel: string; sourceDay: Weekday6 } | null {
  const weekday = weekdayFromDate(date);
  if (!weekday) return null;
  const repeatDay = REPEAT_SOURCE_DAY[weekday];
  const sched = menu?.menu_days;

  if (sched && sched.mode === "6day") {
    const customSlot = sched.days[weekday]?.[meal];
    if (customSlot && (customSlot.dish.trim() || customSlot.items.length > 0)) {
      return {
        entry: customSlot,
        sourceLabel: `${weekday} (Custom 6-Day)`,
        sourceDay: weekday,
      };
    }
  }

  const threeDaySlot = sched?.days?.[repeatDay]?.[meal];
  if (threeDaySlot && (threeDaySlot.dish.trim() || threeDaySlot.items.length > 0)) {
    const rotated = weekday !== repeatDay;
    return {
      entry: threeDaySlot,
      sourceLabel: rotated
        ? `${repeatDay} → ${weekday} (3-Day Repeat)`
        : `${repeatDay} (3-Day Menu)`,
      sourceDay: repeatDay,
    };
  }

  const masterSlot = FIXED_3DAY_MASTER_MENU[repeatDay][meal];
  return {
    entry: masterSlot,
    sourceLabel:
      weekday !== repeatDay
        ? `${repeatDay} → ${weekday} (Default 3-Day)`
        : `${repeatDay} (Default 3-Day)`,
    sourceDay: repeatDay,
  };
}

/** Distinct active meal slots for a client across all non-converted subscriptions. */
export function activeMealsForClient(data: AllData, clientId: string): MealName[] {
  const subs = data.subs.filter(
    (s) => s.client_id === clientId && s.status !== "converted"
  );
  const allSubs = subs.length
    ? subs
    : data.subs.filter((s) => s.client_id === clientId);
  const set = new Set<MealName>();
  for (const s of allSubs) {
    for (const m of s.meals) set.add(m.meal);
  }
  const ordered = (["Breakfast", "Lunch", "Dinner"] as MealName[]).filter((m) =>
    set.has(m)
  );
  return ordered.length ? ordered : ["Lunch"];
}

function coerceSchedule(raw: unknown): ClientMenuSchedule {
  if (
    raw &&
    typeof raw === "object" &&
    !Array.isArray(raw) &&
    "days" in raw &&
    typeof (raw as { days: unknown }).days === "object"
  ) {
    const r = raw as ClientMenuSchedule;
    return {
      mode: r.mode === "6day" ? "6day" : "3day",
      days: r.days ?? {},
    };
  }
  return buildDefault3DayMenu(["Breakfast", "Lunch", "Dinner"]);
}

const FALLBACK_KEY = "tfbc_client_menus_fallback_v2";

function readFallback(): Record<string, ClientMenuRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ClientMenuRecord>) : {};
  } catch {
    return {};
  }
}

function writeFallback(map: Record<string, ClientMenuRecord>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string; status?: number };
  const msg = (e.message ?? "").toLowerCase();
  return (
    e.code === "PGRST205" ||
    e.code === "42P01" ||
    e.status === 404 ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

export const clientMenuKeys = {
  all: ["client-menus"] as const,
};

export async function fetchClientMenus(): Promise<{
  needsSchemaSetup: boolean;
  byClientId: Record<string, ClientMenuRecord>;
}> {
  const { data, error } = await db.from("fb_client_menus").select("*");
  if (error && isMissingTableError(error)) {
    return { needsSchemaSetup: true, byClientId: readFallback() };
  }
  if (error) throw error;

  const byClientId: Record<string, ClientMenuRecord> = {};
  for (const row of (data ?? []) as {
    id: string;
    client_id: string;
    menu_days: unknown;
    updated_at: string;
  }[]) {
    byClientId[row.client_id] = {
      id: row.id,
      client_id: row.client_id,
      menu_days: coerceSchedule(row.menu_days),
      updated_at: row.updated_at,
    };
  }
  return { needsSchemaSetup: false, byClientId };
}

export function useClientMenus() {
  return useQuery({
    queryKey: clientMenuKeys.all,
    queryFn: fetchClientMenus,
  });
}

export function useRealtimeClientMenusSync(enabled = true) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const ch = supabase
      .channel(`tfbc-menus-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fb_client_menus" },
        () => qc.invalidateQueries({ queryKey: clientMenuKeys.all })
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc, enabled]);
}

export async function saveClientMenu(
  clientId: string,
  schedule: ClientMenuSchedule,
  selectedMeals: MealName[],
  useFallback: boolean
): Promise<void> {
  const clean = normalizeMenuSchedule(schedule, selectedMeals);
  const now = new Date().toISOString();

  if (useFallback) {
    const map = readFallback();
    map[clientId] = {
      id: map[clientId]?.id ?? crypto.randomUUID(),
      client_id: clientId,
      menu_days: clean,
      updated_at: now,
    };
    writeFallback(map);
    return;
  }

  const { error } = await db
    .from("fb_client_menus")
    .upsert(
      {
        client_id: clientId,
        menu_days: clean,
        updated_at: now,
      },
      { onConflict: "client_id" }
    );
  if (error) {
    if (isMissingTableError(error)) {
      const map = readFallback();
      map[clientId] = {
        id: crypto.randomUUID(),
        client_id: clientId,
        menu_days: clean,
        updated_at: now,
      };
      writeFallback(map);
      return;
    }
    throw error;
  }
}
