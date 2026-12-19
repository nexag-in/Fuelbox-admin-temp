import { supabase } from "@/integrations/supabase/client";
import { queryOptions } from "@tanstack/react-query";
import {
  baseEndDate, carryForwardDate, computeEndDate, deliveryDates, editedSchedule, endWithCarry, mealKey, planDays, todayISO,
  type MealLog, type MealName, type MealSlot, type Schedule,
} from "./schedule";
export type { MealLog } from "./schedule";

// Loosely typed handle to avoid coupling to generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export type DietType = "vegetarian" | "non_vegetarian" | "eggetarian";

export const DIET_OPTIONS: { value: DietType; label: string; short: string }[] = [
  { value: "non_vegetarian", label: "Non-Vegetarian", short: "Non-Veg" },
  { value: "vegetarian", label: "Vegetarian", short: "Veg" },
  { value: "eggetarian", label: "Eggetarian", short: "Egg" },
];

export function normalizeDietType(v: unknown): DietType {
  if (v === "vegetarian" || v === "eggetarian" || v === "non_vegetarian") return v;
  return "non_vegetarian";
}

export function dietLabel(v: unknown): string {
  const d = normalizeDietType(v);
  return DIET_OPTIONS.find((x) => x.value === d)?.label ?? "Non-Vegetarian";
}

export function dietShortLabel(v: unknown): string {
  const d = normalizeDietType(v);
  return DIET_OPTIONS.find((x) => x.value === d)?.short ?? "Non-Veg";
}

const DIET_FALLBACK_KEY = "tfbc_client_diet_fallback_v1";

function readDietFallback(): Record<string, DietType> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(DIET_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as Record<string, DietType>) : {};
  } catch {
    return {};
  }
}

function writeDietFallback(clientId: string, diet: DietType) {
  if (typeof window === "undefined") return;
  try {
    const map = readDietFallback();
    map[clientId] = diet;
    window.localStorage.setItem(DIET_FALLBACK_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function isMissingDietColError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  const msg = (e.message ?? "").toLowerCase();
  return e.code === "42703" || e.code === "PGRST204" || msg.includes("diet_type");
}

export type Client = { id: string; code: string; name: string; phone: string; address: string; status: string; diet_type?: DietType; created_at: string };
export type AuditEntry = { id: string; client_id: string | null; client_code: string | null; action: string; details: string; created_at: string };
export type Subscription = {
  id: string; client_id: string; type: "trial" | "package"; goal: string; meals: MealSlot[];
  schedule: Schedule; start_date: string; duration_days: number; end_date: string; status: string; created_at: string;
};
export type SkipDate = { id: string; subscription_id: string; skip_date: string };
export type Payment = {
  id: string; client_id: string; subscription_id: string | null; total_amount: number; paid_amount: number;
  balance_amount: number; balance_due_date: string | null; kind: "trial" | "package"; created_at: string;
};
export type PaymentEntry = { id: string; payment_id: string; amount: number; paid_on: string };

export type AllData = {
  clients: Client[]; subs: Subscription[]; skips: SkipDate[]; payments: Payment[]; entries: PaymentEntry[]; audit: AuditEntry[]; logs: MealLog[];
};

async function fetchAll(): Promise<AllData> {
  const [c, s, k, p, e, a, l] = await Promise.all([
    db.from("clients").select("*").order("code"),
    db.from("subscriptions").select("*").order("start_date"),
    db.from("skip_dates").select("*"),
    db.from("payments").select("*"),
    db.from("payment_entries").select("*"),
    db.from("audit_log").select("*").order("created_at", { ascending: false }),
    db.from("meal_logs").select("*").order("log_date"),
  ]);
  for (const r of [c, s, k, p, e, a, l]) if (r.error) throw r.error;
  const num = (x: Payment) => ({ ...x, total_amount: +x.total_amount, paid_amount: +x.paid_amount, balance_amount: +x.balance_amount });
  const dietFallback = readDietFallback();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clients: Client[] = (c.data ?? []).map((x: any) => ({
    ...x,
    diet_type: normalizeDietType(x.diet_type ?? dietFallback[x.id]),
  }));
  return {
    clients, subs: s.data, skips: k.data,
    payments: p.data.map(num),
    entries: e.data.map((x: PaymentEntry) => ({ ...x, amount: +x.amount })),
    audit: a.data,
    logs: l.data,
  };
}

export async function logAction(clientId: string | null, code: string | null, action: string, details: string) {
  await db.from("audit_log").insert({ client_id: clientId, client_code: code, action, details });
}

export const allDataQuery = queryOptions({ queryKey: ["all"], queryFn: fetchAll });

export async function peekNextCode(): Promise<string> {
  const { data, error } = await db.rpc("peek_next_client_code");
  if (error) return "TFBC…";
  return data as string;
}

export type PlanInput = {
  type: "trial" | "package"; goal: string; meals: MealSlot[]; schedule: Schedule;
  start_date: string; duration_days: number; skips: string[];
  total: number; paid: number; balance: number; due: string | null;
};

export async function createSubscription(clientId: string, plan: PlanInput) {
  const end = computeEndDate(plan.start_date, plan.duration_days, plan.schedule, plan.skips);
  const { data: sub, error } = await db.from("subscriptions").insert({
    client_id: clientId, type: plan.type, goal: plan.goal, meals: plan.meals, schedule: plan.schedule,
    start_date: plan.start_date, duration_days: plan.duration_days, end_date: end, status: "active",
  }).select().single();
  if (error) throw error;
  if (plan.skips.length) {
    const r = await db.from("skip_dates").insert(plan.skips.map((d) => ({ subscription_id: sub.id, skip_date: d })));
    if (r.error) throw r.error;
  }
  const { data: pay, error: pe } = await db.from("payments").insert({
    client_id: clientId, subscription_id: sub.id, kind: plan.type, total_amount: plan.total,
    paid_amount: plan.paid, balance_amount: plan.balance, balance_due_date: plan.balance > 0 ? plan.due : null,
  }).select().single();
  if (pe) throw pe;
  if (plan.paid > 0) {
    const r = await db.from("payment_entries").insert({ payment_id: pay.id, amount: plan.paid, paid_on: todayISO() });
    if (r.error) throw r.error;
  }
  return sub as Subscription;
}

export async function renewSubscription(clientId: string, plan: PlanInput) {
  const sub = await createSubscription(clientId, plan);
  await logAction(clientId, null, "Subscription renewed", `New package ${plan.duration_days} days from ${plan.start_date} · total ₹${plan.total}, paid ₹${plan.paid}`);
  return sub;
}

export async function createClient(info: { name: string; phone: string; address: string; diet_type?: DietType }, plan: PlanInput | PlanInput[]) {
  const plans = Array.isArray(plan) ? plan : [plan];
  if (!plans.length) throw new Error("Choose at least one meal plan");
  const diet = normalizeDietType(info.diet_type);
  let res = await db.from("clients").insert({ name: info.name, phone: info.phone, address: info.address, diet_type: diet }).select().single();
  if (res.error && isMissingDietColError(res.error)) {
    res = await db.from("clients").insert({ name: info.name, phone: info.phone, address: info.address }).select().single();
    if (!res.error && res.data?.id) writeDietFallback(res.data.id, diet);
  }
  const { data, error } = res;
  if (error) throw error;
  try {
    for (const p of plans) await createSubscription(data.id, p);
  } catch (error) {
    // Only remove this newly created client if one of its initial plans failed to save.
    await deleteClient(data as Client);
    throw error;
  }
  await logAction(data.id, data.code, "Client created", `${info.name} · ${dietLabel(diet)} · ` + plans.map((p) => `${p.meals.map((m) => m.meal).join(", ")} · ${p.type} · ${p.duration_days} days from ${p.start_date} · total ₹${p.total}, paid ₹${p.paid}`).join("; "));
  return { ...data, diet_type: diet } as Client;
}

export async function updateClient(client: Client, info: { name: string; phone: string; address: string; diet_type?: DietType }) {
  const nextDiet = normalizeDietType(info.diet_type ?? client.diet_type);
  let r = await db.from("clients").update({ name: info.name, phone: info.phone, address: info.address, diet_type: nextDiet }).eq("id", client.id);
  if (r.error && isMissingDietColError(r.error)) {
    r = await db.from("clients").update({ name: info.name, phone: info.phone, address: info.address }).eq("id", client.id);
    if (!r.error) writeDietFallback(client.id, nextDiet);
  }
  if (r.error) throw r.error;
  const changes: string[] = [];
  if (info.name !== client.name) changes.push(`name: ${client.name} → ${info.name}`);
  if (info.phone !== client.phone) changes.push(`phone: ${client.phone} → ${info.phone}`);
  if (info.address !== client.address) changes.push(`address: ${client.address} → ${info.address}`);
  if (nextDiet !== normalizeDietType(client.diet_type)) changes.push(`diet: ${dietLabel(client.diet_type)} → ${dietLabel(nextDiet)}`);
  await logAction(client.id, client.code, "Client edited", changes.length ? changes.join(" · ") : "No changes");
}

export function sortClientsActiveFirst(data: AllData, on = todayISO()): Client[] {
  const rank = (c: Client) => {
    const st = clientStatus(data, c.id, on);
    if (st === "active" || st === "skipped") return 0;
    if (st === "upcoming" || st === "pending") return 1;
    if (st === "completed" || st === "ended") return 2;
    return 3; // inactive
  };
  return [...data.clients].sort((a, b) => {
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    return a.code.localeCompare(b.code);
  });
}

export async function setClientStatus(client: Client, status: "active" | "inactive") {
  const r = await db.from("clients").update({ status }).eq("id", client.id);
  if (r.error) throw r.error;
  await logAction(client.id, client.code, status === "inactive" ? "Marked inactive" : "Reactivated", `${client.name} is now ${status}`);
}

export async function updateSubscription(sub: Subscription, plan: PlanInput, legacySkips: string[], logs: MealLog[]) {
  const next = editedSchedule(plan.start_date, plan.duration_days, plan.schedule, legacySkips, plan.meals.map((m) => m.meal), logs);
  const changes = {
    type: plan.type, goal: plan.goal, meals: plan.meals, schedule: plan.schedule,
    start_date: plan.start_date, duration_days: plan.duration_days, end_date: next.end,
  };
  const r = await db.from("subscriptions").update(changes).eq("id", sub.id);
  if (r.error) throw r.error;
  for (const l of next.logs) {
    if (logs.find((old) => old.id === l.id)?.log_date === l.log_date) continue;
    const u = await db.from("meal_logs").update({ log_date: l.log_date }).eq("id", l.id);
    if (u.error) throw u.error;
  }
  const p = await db.from("payments").update({ kind: plan.type }).eq("subscription_id", sub.id);
  if (p.error) throw p.error;
  const details = Object.entries(changes).filter(([k, v]) => JSON.stringify(sub[k as keyof Subscription]) !== JSON.stringify(v))
    .map(([k, v]) => `${k}: ${JSON.stringify(sub[k as keyof Subscription])} → ${JSON.stringify(v)}`);
  await logAction(sub.client_id, null, "Plan edited", details.join(" · ") || "No changes");
}

export async function deleteClient(client: Client) {
  // Remove dependent rows first, then the client.
  const subIds = (await db.from("subscriptions").select("id").eq("client_id", client.id)).data?.map((s: { id: string }) => s.id) ?? [];
  if (subIds.length) {
    await db.from("skip_dates").delete().in("subscription_id", subIds);
    await db.from("meal_logs").delete().in("subscription_id", subIds);
  }
  const payIds = (await db.from("payments").select("id").eq("client_id", client.id)).data?.map((p: { id: string }) => p.id) ?? [];
  if (payIds.length) {
    await db.from("payment_entries").delete().in("payment_id", payIds);
  }
  await db.from("payments").delete().eq("client_id", client.id);
  await db.from("subscriptions").delete().eq("client_id", client.id);
  await logAction(null, client.code, "Client deleted", `${client.name} (${client.code}) and all plans/payments removed`);
  const r = await db.from("clients").delete().eq("id", client.id);
  if (r.error) throw r.error;
}

export async function convertTrial(trial: Subscription, plan: PlanInput) {
  // Trim the trial to the days delivered before the package starts so days never double count.
  const { data: sk } = await db.from("skip_dates").select("skip_date").eq("subscription_id", trial.id);
  const done = deliveryDates(trial.start_date, trial.duration_days, trial.schedule, (sk ?? []).map((x: SkipDate) => x.skip_date))
    .filter((d) => d < plan.start_date);
  const r = await db.from("subscriptions").update({
    status: "converted", duration_days: done.length, end_date: done[done.length - 1] ?? trial.start_date,
  }).eq("id", trial.id);
  if (r.error) throw r.error;
  await logAction(trial.client_id, null, "Converted to package", `Trial converted; new package ${plan.duration_days} days from ${plan.start_date} · total ₹${plan.total}, paid ₹${plan.paid}`);
  return createSubscription(trial.client_id, { ...plan, type: "package" });
}

export async function addSkipDates(sub: Subscription, existing: string[], dates: string[]) {
  const fresh = dates.filter((d) => !existing.includes(d));
  if (fresh.length) {
    const r = await db.from("skip_dates").insert(fresh.map((d) => ({ subscription_id: sub.id, skip_date: d })));
    if (r.error) throw r.error;
  }
  const end = computeEndDate(sub.start_date, sub.duration_days, sub.schedule, [...existing, ...fresh]);
  const u = await db.from("subscriptions").update({ end_date: end }).eq("id", sub.id);
  if (u.error) throw u.error;
  if (fresh.length) await logAction(sub.client_id, null, "Skip dates added", `${fresh.join(", ")} · new end date ${end}`);
}

export async function removeSkipDate(sub: Subscription, existing: string[], date: string) {
  const r = await db.from("skip_dates").delete().eq("subscription_id", sub.id).eq("skip_date", date);
  if (r.error) throw r.error;
  const end = computeEndDate(sub.start_date, sub.duration_days, sub.schedule, existing.filter((d) => d !== date));
  await db.from("subscriptions").update({ end_date: end }).eq("id", sub.id);
  await logAction(sub.client_id, null, "Skip date removed", `${date} · new end date ${end}`);
}

export async function recordPayment(p: Payment, amount: number, paidOn: string, due: string | null) {
  const r = await db.from("payment_entries").insert({ payment_id: p.id, amount, paid_on: paidOn });
  if (r.error) throw r.error;
  const balance = Math.max(0, p.balance_amount - amount);
  const u = await db.from("payments").update({
    paid_amount: p.paid_amount + amount, balance_amount: balance, balance_due_date: balance > 0 ? due : null,
  }).eq("id", p.id);
  if (u.error) throw u.error;
  await logAction(p.client_id, null, "Payment recorded", `₹${amount} on ${paidOn} (${p.kind}) · balance now ₹${balance}`);
}

export async function editPayment(
  p: Payment, old: PaymentEntry[], total: number, due: string | null,
  rows: { id: string; amount: number; paid_on: string }[],
) {
  if (!Number.isFinite(total) || total < 0 || rows.some((r) => !Number.isFinite(r.amount) || r.amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(r.paid_on))) {
    throw new Error("Enter valid payment amounts and dates.");
  }
  const changes: string[] = [];
  for (const o of old) {
    const n = rows.find((r) => r.id === o.id);
    if (!n) {
      const r = await db.from("payment_entries").delete().eq("id", o.id);
      if (r.error) throw r.error;
      changes.push(`removed ₹${o.amount} on ${o.paid_on}`);
    } else if (n.amount !== o.amount || n.paid_on !== o.paid_on) {
      const r = await db.from("payment_entries").update({ amount: n.amount, paid_on: n.paid_on }).eq("id", o.id);
      if (r.error) throw r.error;
      changes.push(`₹${o.amount} on ${o.paid_on} → ₹${n.amount} on ${n.paid_on}`);
    }
  }
  for (const n of rows.filter((r) => !old.some((o) => o.id === r.id))) {
    const r = await db.from("payment_entries").insert({ payment_id: p.id, amount: n.amount, paid_on: n.paid_on });
    if (r.error) throw r.error;
    changes.push(`added ₹${n.amount} on ${n.paid_on}`);
  }
  const paid = rows.reduce((a, r) => a + r.amount, 0);
  const balance = Math.max(0, total - paid);
  if (total !== p.total_amount) changes.push(`total ₹${p.total_amount} → ₹${total}`);
  const u = await db.from("payments").update({
    total_amount: total, paid_amount: paid, balance_amount: balance, balance_due_date: balance > 0 ? due : null,
  }).eq("id", p.id);
  if (u.error) throw u.error;
  await logAction(p.client_id, null, "Payment edited", `${p.kind}: ${changes.join(" · ") || "due date updated"} · balance now ₹${balance}`);
}

/* ---------- derived helpers ---------- */

export const skipsFor = (data: AllData, subId: string) =>
  data.skips.filter((s) => s.subscription_id === subId).map((s) => s.skip_date);

export function subStatus(sub: Subscription, on: string): "active" | "upcoming" | "ended" | "converted" {
  if (sub.status === "converted") return "converted";
  if (on > sub.end_date) return "ended";
  if (on < sub.start_date) return "upcoming";
  return "active";
}

export const logsFor = (data: AllData, subId: string) => data.logs.filter((l) => l.subscription_id === subId);

/** Every plan day with per-meal status, including carried-forward meal days. */
export function subDays(data: AllData, sub: Subscription, today = todayISO()) {
  return planDays(sub.start_date, sub.duration_days, sub.schedule, skipsFor(data, sub.id),
    sub.meals.map((m) => m.meal), logsFor(data, sub.id), today);
}

export function subDeliveries(data: AllData, sub: Subscription) {
  return deliveryDates(sub.start_date, sub.duration_days, sub.schedule, skipsFor(data, sub.id));
}

export function clientStatus(data: AllData, clientId: string, on: string) {
  const client = data.clients.find((c) => c.id === clientId);
  if (client?.status === "inactive") return "inactive";
  const subs = data.subs.filter((s) => s.client_id === clientId && s.status !== "converted");
  const active = subs.filter((s) => subStatus(s, on) === "active");
  if (active.length) {
    const skipped = active.some((s) => skipsFor(data, s.id).includes(on)
      || logsFor(data, s.id).some((l) => !l.is_carry_forward && l.status === "skipped" && l.log_date === on));
    return skipped ? "skipped" : "active";
  }
  if (subs.some((s) => subStatus(s, on) === "upcoming")) return "upcoming";
  const days = subs.flatMap((s) => subDays(data, s, on));
  if (days.some((d) => d.meals.some((m) => m.status === "upcoming"))) return "pending";
  return days.length ? "completed" : "ended";
}

export const currentSub = (data: AllData, clientId: string) => {
  const subs = data.subs.filter((s) => s.client_id === clientId);
  return subs.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
};

/* ---------- meal-level skip / reject (new rule, from 2026-11-26) ---------- */

/** One row per scheduled meal box for active clients, including explicit outcomes. */
export function deliveryRows(data: AllData, from: string, to = from) {
  return data.clients.filter((c) => c.status !== "inactive").flatMap((client) =>
    data.subs.filter((s) => s.client_id === client.id).flatMap((sub) =>
      subDays(data, sub).filter((d) => d.date >= from && d.date <= to).flatMap((day) =>
        day.meals.map((meal) => ({ client, sub, date: day.date, carry: day.carry, ...meal })))));
}

export function deliverySummary(data: AllData, from: string, to = from) {
  const rows = deliveryRows(data, from, to);
  return {
    total: rows.length,
    delivered: rows.filter((r) => r.status === "delivered").length,
    pending: rows.filter((r) => r.status === "upcoming").length,
    skipped: rows.filter((r) => r.status === "skipped").length,
    rejected: rows.filter((r) => r.status === "rejected").length,
    newClients: data.clients.filter((c) => c.created_at.slice(0, 10) >= from && c.created_at.slice(0, 10) <= to).length,
    updates: data.audit.filter((a) => a.created_at.slice(0, 10) >= from && a.created_at.slice(0, 10) <= to && a.action !== "Client created").length,
  };
}

export async function markDelivered(sub: Subscription, legacySkips: string[], logs: MealLog[], date: string, meal: MealName) {
  const day = planDays(sub.start_date, sub.duration_days, sub.schedule, legacySkips, sub.meals.map((m) => m.meal), logs, todayISO()).find((d) => d.date === date);
  if (!day?.meals.some((m) => m.meal === meal && m.status === "upcoming")) throw new Error("Only a pending scheduled meal can be marked delivered.");
  const r = await db.from("meal_logs").insert({ subscription_id: sub.id, log_date: date, meal_type: mealKey(meal), status: "delivered", action_type: null, is_carry_forward: false });
  if (r.error) throw r.error;
  await logAction(sub.client_id, null, "Meal delivered", `${date}: ${meal}`);
}

export async function markMeals(
  sub: Subscription, legacySkips: string[], logs: MealLog[], date: string, meals: MealName[], action: "skip" | "reject",
) {
  const day = planDays(sub.start_date, sub.duration_days, sub.schedule, legacySkips, sub.meals.map((m) => m.meal), logs, todayISO()).find((d) => d.date === date);
  if (!meals.length || meals.some((meal) => !day?.meals.some((m) => m.meal === meal && m.status === "upcoming"))) throw new Error("Choose pending meals scheduled on this date.");
  const taken = meals.filter((m) => logs.some((l) => !l.is_carry_forward && l.log_date === date && l.meal_type === mealKey(m)));
  if (taken.length) throw new Error(`${taken.join(", ")} already marked on ${date}`);
  const baseEnd = baseEndDate(sub.start_date, sub.duration_days, sub.schedule, legacySkips);
  const rows: Omit<MealLog, "id">[] = [];
  const cfDates: string[] = [];
  for (const m of meals) {
    const k = mealKey(m);
    rows.push({ subscription_id: sub.id, log_date: date, meal_type: k, status: action === "skip" ? "skipped" : "rejected", action_type: action, is_carry_forward: false });
    if (action === "skip") {
      const n = logs.filter((l) => l.is_carry_forward && l.meal_type === k).length;
      const cf = carryForwardDate(baseEnd, sub.schedule, n);
      cfDates.push(`${m} → ${cf}`);
      rows.push({ subscription_id: sub.id, log_date: cf, meal_type: k, status: "scheduled", action_type: "skip", is_carry_forward: true });
    }
  }
  const r = await db.from("meal_logs").insert(rows);
  if (r.error) throw r.error;
  const end = endWithCarry(baseEnd, [...logs, ...rows.map((x) => ({ ...x, id: "" }))]);
  if (end !== sub.end_date) {
    const u = await db.from("subscriptions").update({ end_date: end }).eq("id", sub.id);
    if (u.error) throw u.error;
  }
  await logAction(sub.client_id, null, action === "skip" ? "Meals skipped" : "Meals rejected",
    `${date}: ${meals.join(", ")}` + (action === "skip" ? ` · carried forward ${cfDates.join(", ")} · end date ${end}` : " · not carried forward"));
}

export async function unmarkMeal(sub: Subscription, legacySkips: string[], logs: MealLog[], log: MealLog) {
  const del = [log.id];
  if (log.status === "skipped") {
    const last = logs.filter((l) => l.is_carry_forward && l.meal_type === log.meal_type)
      .sort((a, b) => b.log_date.localeCompare(a.log_date))[0];
    if (last) del.push(last.id);
    if (last && logs.some((l) => !l.is_carry_forward && l.log_date === last.log_date && l.meal_type === last.meal_type)) {
      throw new Error("Undo the extended meal's status first before removing this skip.");
    }
  }
  const r = await db.from("meal_logs").delete().in("id", del);
  if (r.error) throw r.error;
  const baseEnd = baseEndDate(sub.start_date, sub.duration_days, sub.schedule, legacySkips);
  const end = endWithCarry(baseEnd, logs.filter((l) => !del.includes(l.id)));
  if (end !== sub.end_date) await db.from("subscriptions").update({ end_date: end }).eq("id", sub.id);
  await logAction(sub.client_id, null, "Meal mark removed", `${log.log_date}: ${log.meal_type} (${log.status}) · end date ${end}`);
}
