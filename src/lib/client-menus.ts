import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AllData } from "./data";
import { expandMenuItems, mergeDuplicateMenuItems } from "./ingredients";
import type { MealName } from "./schedule";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export const CLIENT_MENU_SETUP_SQL = `-- Non-destructive migration for Fixed Menu + Custom Client Menus
CREATE TABLE IF NOT EXISTS public.fb_fixed_menu (
  id INT PRIMARY KEY DEFAULT 1,
  menu_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.fb_client_menus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL UNIQUE REFERENCES public.clients(id) ON DELETE CASCADE,
  menu_days JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_customized BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.fb_client_menus ADD COLUMN IF NOT EXISTS is_customized BOOLEAN NOT NULL DEFAULT false;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fb_fixed_menu, public.fb_client_menus TO anon, authenticated;
ALTER TABLE public.fb_fixed_menu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_client_menus ENABLE ROW LEVEL SECURITY;
CREATE POLICY "open access" ON public.fb_fixed_menu FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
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

export type Fixed3DayMenu = Record<Weekday3, Record<MealName, MealMenuSlotEntry>>;

export type ClientMenuSchedule = {
  mode: MenuMode;
  is_customized?: boolean;
  days: Partial<Record<Weekday6, DayMealsMap>>;
};

export type ClientMenuRecord = {
  id: string;
  client_id: string;
  is_customized: boolean;
  menu_days: ClientMenuSchedule;
  updated_at: string;
};

/** Clean empty 3-day Fixed Master Menu (fresh start — zero default items or quantities). */
export const DEFAULT_FIXED_3DAY_MENU: Fixed3DayMenu = {
  Monday: {
    Breakfast: { dish: "", items: [] },
    Lunch: { dish: "", items: [] },
    Dinner: { dish: "", items: [] },
  },
  Tuesday: {
    Breakfast: { dish: "", items: [] },
    Lunch: { dish: "", items: [] },
    Dinner: { dish: "", items: [] },
  },
  Wednesday: {
    Breakfast: { dish: "", items: [] },
    Lunch: { dish: "", items: [] },
    Dinner: { dish: "", items: [] },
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

export function cloneFixed3DayMenu(src: Fixed3DayMenu = DEFAULT_FIXED_3DAY_MENU): Fixed3DayMenu {
  return {
    Monday: {
      Breakfast: cloneSlot(src.Monday.Breakfast),
      Lunch: cloneSlot(src.Monday.Lunch),
      Dinner: cloneSlot(src.Monday.Dinner),
    },
    Tuesday: {
      Breakfast: cloneSlot(src.Tuesday.Breakfast),
      Lunch: cloneSlot(src.Tuesday.Lunch),
      Dinner: cloneSlot(src.Tuesday.Dinner),
    },
    Wednesday: {
      Breakfast: cloneSlot(src.Wednesday.Breakfast),
      Lunch: cloneSlot(src.Wednesday.Lunch),
      Dinner: cloneSlot(src.Wednesday.Dinner),
    },
  };
}

/** @deprecated Alias kept only for hot-reloaded modules referencing the old symbol name. */
export const FIXED_3DAY_MASTER_MENU = DEFAULT_FIXED_3DAY_MENU;

/** Build default 3-day rotating schedule from the live Fixed Menu for the selected meal slots. */
export function buildDefault3DayMenu(
  selectedMeals: MealName[],
  fixedMenu: Fixed3DayMenu = DEFAULT_FIXED_3DAY_MENU
): ClientMenuSchedule {
  const days: Partial<Record<Weekday6, DayMealsMap>> = {};
  for (const day of WEEKDAYS_3) {
    const map: DayMealsMap = {};
    for (const meal of selectedMeals) {
      map[meal] = cloneSlot(fixedMenu[day][meal]);
    }
    days[day] = map;
  }
  return { mode: "3day", is_customized: false, days };
}

/** Expand a 3-day schedule to all 6 days (Monday-Saturday), marking as customized. */
export function expandScheduleTo6Days(
  schedule: ClientMenuSchedule,
  selectedMeals: MealName[],
  fixedMenu: Fixed3DayMenu = DEFAULT_FIXED_3DAY_MENU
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
        fixedMenu[baseDay][meal];
      map[meal] = cloneSlot(src);
    }
    nextDays[day] = map;
  }
  return { mode: "6day", is_customized: true, days: nextDays };
}

/** Ensure an existing saved menu (or default) contains all selected meal slots. */
export function hydrateScheduleForMeals(
  schedule: ClientMenuSchedule | undefined,
  selectedMeals: MealName[],
  fixedMenu: Fixed3DayMenu = DEFAULT_FIXED_3DAY_MENU
): ClientMenuSchedule {
  if (!schedule || schedule.is_customized === false) {
    return buildDefault3DayMenu(selectedMeals, fixedMenu);
  }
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
        fixedMenu[repeatBase][meal];
      map[meal] = cloneSlot(src);
    }
    days[day] = map;
  }
  return { mode, is_customized: Boolean(schedule.is_customized), days };
}

/** Detect if a 3-day or 6-day schedule differs from the live Fixed Menu (auto-sets is_customized = true if changed). */
export function isScheduleDifferentFromFixed(
  schedule: ClientMenuSchedule,
  selectedMeals: MealName[],
  fixedMenu: Fixed3DayMenu
): boolean {
  if (schedule.mode === "6day") return true;
  for (const day of WEEKDAYS_3) {
    for (const meal of selectedMeals) {
      const curr = schedule.days[day]?.[meal];
      const base = fixedMenu[day][meal];
      if (!curr) continue;
      if ((curr.dish ?? "").trim() !== base.dish.trim()) return true;
      if ((curr.notes ?? "").trim() !== (base.notes ?? "").trim()) return true;
      const cItems = (curr.items ?? []).map((x) => `${x.name.trim()}|${x.qty.trim()}`);
      const bItems = base.items.map((x) => `${x.name.trim()}|${x.qty.trim()}`);
      if (JSON.stringify(cItems) !== JSON.stringify(bItems)) return true;
    }
  }
  return false;
}

/** Cleanly trim empty items while keeping mode, customization flag, and active days intact. */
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
      const rawItems = (slot.items ?? [])
        .map((it) => ({
          name: (it.name ?? "").trim(),
          qty: (it.qty ?? "").trim(),
        }))
        .filter((it) => it.name || it.qty);
      const items = mergeDuplicateMenuItems(expandMenuItems(rawItems));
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
  return {
    mode,
    is_customized: Boolean(schedule.is_customized || mode === "6day"),
    days,
  };
}

export function weekdayFromDate(isoDate: string): Weekday6 | null {
  const [y = 1970, m = 1, d = 1] = isoDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  if (dow < 1 || dow > 6) return null;
  return WEEKDAYS_6[dow - 1] ?? null;
}

/**
 * Resolve what a client eats on `date` for `meal`:
 * - Customized clients (`is_customized === true`): use their saved custom menu (`6day` or custom `3day`), completely isolated from Fixed Menu edits.
 * - Default/existing clients (`!menu` or `!menu.is_customized`): always use `fixedMenu` with Mon->Thu, Tue->Fri, Wed->Sat rotation!
 */
export function resolveMealForDate(
  menu: ClientMenuRecord | undefined,
  date: string,
  meal: MealName,
  fixedMenu: Fixed3DayMenu = DEFAULT_FIXED_3DAY_MENU
): { entry: MealMenuSlotEntry; sourceLabel: string; sourceDay: Weekday6 } | null {
  const weekday = weekdayFromDate(date);
  if (!weekday) return null;
  const repeatDay = REPEAT_SOURCE_DAY[weekday];

  if (menu && menu.is_customized) {
    const sched = menu.menu_days;
    if (sched.mode === "6day") {
      const customSlot = sched.days[weekday]?.[meal];
      if (customSlot && (customSlot.dish.trim() || customSlot.items.length > 0)) {
        return {
          entry: customSlot,
          sourceLabel: `${weekday} (Custom 6-Day)`,
          sourceDay: weekday,
        };
      }
    }
    const customThreeDay = sched.days?.[repeatDay]?.[meal];
    if (customThreeDay && (customThreeDay.dish.trim() || customThreeDay.items.length > 0)) {
      const rotated = weekday !== repeatDay;
      return {
        entry: customThreeDay,
        sourceLabel: rotated
          ? `${repeatDay} → ${weekday} (Custom 3-Day)`
          : `${repeatDay} (Custom 3-Day)`,
        sourceDay: repeatDay,
      };
    }
  }

  const fixedSlot = fixedMenu[repeatDay][meal];
  return {
    entry: fixedSlot,
    sourceLabel:
      weekday !== repeatDay
        ? `${repeatDay} → ${weekday} (Fixed 3-Day)`
        : `${repeatDay} (Fixed 3-Day)`,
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

function coerceFixedMenu(raw: unknown): Fixed3DayMenu {
  const base = cloneFixed3DayMenu(DEFAULT_FIXED_3DAY_MENU);
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Partial<Fixed3DayMenu>;
  for (const d of WEEKDAYS_3) {
    if (!obj[d]) continue;
    for (const m of ["Breakfast", "Lunch", "Dinner"] as MealName[]) {
      const slot = obj[d]?.[m];
      if (slot && Array.isArray(slot.items)) {
        const cleanItems = mergeDuplicateMenuItems(
          expandMenuItems(
            slot.items.map((it) => ({
              name: String(it.name ?? ""),
              qty: String(it.qty ?? "0"),
            }))
          )
        );
        base[d][m] = {
          dish: slot.dish ?? base[d][m].dish,
          items: cleanItems,
          ...(slot.notes ? { notes: slot.notes } : {}),
        };
      }
    }
  }
  return base;
}

function coerceSchedule(raw: unknown, rowCustomized?: boolean): ClientMenuSchedule {
  if (
    raw &&
    typeof raw === "object" &&
    !Array.isArray(raw) &&
    "days" in raw &&
    typeof (raw as { days: unknown }).days === "object"
  ) {
    const r = raw as ClientMenuSchedule;
    const isCustom =
      typeof rowCustomized === "boolean"
        ? rowCustomized
        : typeof r.is_customized === "boolean"
          ? r.is_customized
          : r.mode === "6day";
    return {
      mode: r.mode === "6day" ? "6day" : "3day",
      is_customized: isCustom,
      days: r.days ?? {},
    };
  }
  return buildDefault3DayMenu(["Breakfast", "Lunch", "Dinner"]);
}

const FIXED_FALLBACK_KEY = "tfbc_fixed_menu_fallback_v1";
const MENUS_FALLBACK_KEY = "tfbc_client_menus_fallback_v2";

function readFixedFallback(): Fixed3DayMenu {
  if (typeof window === "undefined") return cloneFixed3DayMenu(DEFAULT_FIXED_3DAY_MENU);
  try {
    const raw = window.localStorage.getItem(FIXED_FALLBACK_KEY);
    return raw ? coerceFixedMenu(JSON.parse(raw)) : cloneFixed3DayMenu(DEFAULT_FIXED_3DAY_MENU);
  } catch {
    return cloneFixed3DayMenu(DEFAULT_FIXED_3DAY_MENU);
  }
}

function writeFixedFallback(menu: Fixed3DayMenu) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FIXED_FALLBACK_KEY, JSON.stringify(menu));
  } catch {
    // ignore storage errors
  }
}

function readMenusFallback(): Record<string, ClientMenuRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MENUS_FALLBACK_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ClientMenuRecord>;
    const out: Record<string, ClientMenuRecord> = {};
    for (const [cid, rec] of Object.entries(parsed)) {
      const sched = coerceSchedule(rec.menu_days, rec.is_customized);
      out[cid] = {
        ...rec,
        is_customized: Boolean(sched.is_customized),
        menu_days: sched,
      };
    }
    return out;
  } catch {
    return {};
  }
}

function writeMenusFallback(map: Record<string, ClientMenuRecord>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MENUS_FALLBACK_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function isMissingRelationOrColError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string; status?: number };
  const msg = (e.message ?? "").toLowerCase();
  return (
    e.code === "PGRST205" ||
    e.code === "PGRST204" ||
    e.code === "42P01" ||
    e.code === "42703" ||
    e.status === 404 ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("is_customized")
  );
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

export const fixedMenuKeys = {
  all: ["fixed-menu"] as const,
};

export const clientMenuKeys = {
  all: ["client-menus"] as const,
};

export async function fetchFixedMenu(): Promise<{
  needsSchemaSetup: boolean;
  menu: Fixed3DayMenu;
}> {
  const { data, error } = await db
    .from("fb_fixed_menu")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error && isMissingTableError(error)) {
    return { needsSchemaSetup: true, menu: readFixedFallback() };
  }
  if (error) throw error;
  return {
    needsSchemaSetup: false,
    menu: data?.menu_data ? coerceFixedMenu(data.menu_data) : cloneFixed3DayMenu(DEFAULT_FIXED_3DAY_MENU),
  };
}

export function useFixedMenu() {
  return useQuery({
    queryKey: fixedMenuKeys.all,
    queryFn: fetchFixedMenu,
  });
}

export async function fetchClientMenus(): Promise<{
  needsSchemaSetup: boolean;
  byClientId: Record<string, ClientMenuRecord>;
}> {
  const { data, error } = await db.from("fb_client_menus").select("*");
  if (error && isMissingTableError(error)) {
    return { needsSchemaSetup: true, byClientId: readMenusFallback() };
  }
  if (error) throw error;

  const byClientId: Record<string, ClientMenuRecord> = {};
  for (const row of (data ?? []) as {
    id: string;
    client_id: string;
    is_customized?: boolean;
    menu_days: unknown;
    updated_at: string;
  }[]) {
    const sched = coerceSchedule(row.menu_days, row.is_customized);
    byClientId[row.client_id] = {
      id: row.id,
      client_id: row.client_id,
      is_customized: Boolean(sched.is_customized),
      menu_days: sched,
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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fb_fixed_menu" },
        () => qc.invalidateQueries({ queryKey: fixedMenuKeys.all })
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
  useFallback: boolean,
  explicitCustomized?: boolean
): Promise<void> {
  const isCustom =
    typeof explicitCustomized === "boolean"
      ? explicitCustomized
      : Boolean(schedule.is_customized || schedule.mode === "6day");
  const clean = normalizeMenuSchedule(
    { ...schedule, is_customized: isCustom },
    selectedMeals
  );
  const now = new Date().toISOString();

  if (useFallback) {
    const map = readMenusFallback();
    map[clientId] = {
      id: map[clientId]?.id ?? crypto.randomUUID(),
      client_id: clientId,
      is_customized: isCustom,
      menu_days: clean,
      updated_at: now,
    };
    writeMenusFallback(map);
    return;
  }

  let { error } = await db.from("fb_client_menus").upsert(
    {
      client_id: clientId,
      menu_days: clean,
      is_customized: isCustom,
      updated_at: now,
    },
    { onConflict: "client_id" }
  );

  // If fb_client_menus doesn't have the is_customized column yet, store it inside menu_days JSONB without failing
  if (error && isMissingRelationOrColError(error) && !isMissingTableError(error)) {
    const retry = await db.from("fb_client_menus").upsert(
      {
        client_id: clientId,
        menu_days: clean,
        updated_at: now,
      },
      { onConflict: "client_id" }
    );
    error = retry.error;
  }

  if (error) {
    if (isMissingTableError(error)) {
      const map = readMenusFallback();
      map[clientId] = {
        id: crypto.randomUUID(),
        client_id: clientId,
        is_customized: isCustom,
        menu_days: clean,
        updated_at: now,
      };
      writeMenusFallback(map);
      return;
    }
    throw error;
  }
}

/** Pure selective sync helper: returns only client schedules that should be updated when Fixed Menu changes (is_customized === false). */
export function buildSyncedClientUpdates(
  fixedMenu: Fixed3DayMenu,
  clientData: AllData,
  existingByClientId: Record<string, ClientMenuRecord>
): { clientId: string; schedule: ClientMenuSchedule; meals: MealName[] }[] {
  const updates: { clientId: string; schedule: ClientMenuSchedule; meals: MealName[] }[] = [];
  for (const client of clientData.clients) {
    const existing = existingByClientId[client.id];
    if (existing?.is_customized) continue; // NEVER overwrite customized clients
    const meals = activeMealsForClient(clientData, client.id);
    updates.push({
      clientId: client.id,
      meals,
      schedule: buildDefault3DayMenu(meals, fixedMenu),
    });
  }
  return updates;
}

/** Save the master Fixed Menu and automatically replicate it to all non-customized (is_customized = false) clients. */
export async function saveFixedMenuAndSync(
  nextFixedMenu: Fixed3DayMenu,
  clientData: AllData,
  existingByClientId: Record<string, ClientMenuRecord>,
  useFixedFallback: boolean,
  useMenusFallback: boolean
): Promise<{ syncedCount: number; skippedCustomizedCount: number }> {
  const cleanFixed = coerceFixedMenu(nextFixedMenu);
  const now = new Date().toISOString();

  if (useFixedFallback) {
    writeFixedFallback(cleanFixed);
  } else {
    const { error } = await db.from("fb_fixed_menu").upsert(
      {
        id: 1,
        menu_data: cleanFixed,
        updated_at: now,
      },
      { onConflict: "id" }
    );
    if (error) {
      if (isMissingTableError(error)) {
        writeFixedFallback(cleanFixed);
      } else {
        throw error;
      }
    }
  }

  const updates = buildSyncedClientUpdates(cleanFixed, clientData, existingByClientId);
  const skippedCustomizedCount = clientData.clients.filter(
    (c) => existingByClientId[c.id]?.is_customized
  ).length;

  for (const u of updates) {
    await saveClientMenu(u.clientId, u.schedule, u.meals, useMenusFallback, false);
  }

  return {
    syncedCount: updates.length,
    skippedCustomizedCount,
  };
}

const FRESH_MENU_CLEAR_KEY = "tfbc_fresh_menus_cleared_20261221_v1";

/**
 * Clears all existing client menus and resets Fixed Menu to empty strictly ONCE
 * per browser + Supabase project so fresh menus can be entered from scratch
 * (never touches clients, meal slots, Veg/Non-Veg diet types, Finance, or Delivery logs).
 */
export function useClearAllMenusFreshOnce() {
  const qc = useQueryClient();
  const busyRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || busyRef.current) return;
    if (window.localStorage.getItem(FRESH_MENU_CLEAR_KEY) === "done") return;

    busyRef.current = true;
    (async () => {
      try {
        // 1. Wipe local fallback / legacy menu preset keys
        for (const k of [
          FIXED_FALLBACK_KEY,
          MENUS_FALLBACK_KEY,
          "tfbc_client_menus_fallback_v1",
          "tfbc_preset_5_custom_menus_v1",
          "tfbc_preset_5_custom_menus_v2",
        ]) {
          window.localStorage.removeItem(k);
        }

        // 2. Clear client menus in Supabase (ignore if table doesn't exist yet)
        const delMenus = await db
          .from("fb_client_menus")
          .delete()
          .not("id", "is", null);
        if (delMenus.error && !isMissingTableError(delMenus.error)) {
          throw delMenus.error;
        }

        // 3. Reset Fixed Menu in Supabase to empty clean state
        const resetFixed = await db
          .from("fb_fixed_menu")
          .upsert(
            {
              id: 1,
              menu_data: cloneFixed3DayMenu(DEFAULT_FIXED_3DAY_MENU),
              updated_at: new Date().toISOString(),
            },
            { onConflict: "id" }
          );
        if (resetFixed.error && !isMissingTableError(resetFixed.error)) {
          throw resetFixed.error;
        }

        window.localStorage.setItem(FRESH_MENU_CLEAR_KEY, "done");
        await Promise.all([
          qc.invalidateQueries({ queryKey: clientMenuKeys.all }),
          qc.invalidateQueries({ queryKey: fixedMenuKeys.all }),
        ]);
      } catch {
        // allow retry on next mount if transient network failure
      } finally {
        busyRef.current = false;
      }
    })();
  }, [qc]);
}
