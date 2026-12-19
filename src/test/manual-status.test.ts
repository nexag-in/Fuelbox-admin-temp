import { describe, expect, it, vi, beforeEach } from "vitest";
import { planDays, daySummary, type MealLog } from "@/lib/schedule";

const { writes } = vi.hoisted(() => ({ writes: [] as { table: string; values: unknown }[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => ({ insert: (values: unknown) => { writes.push({ table, values }); return Promise.resolve({ error: null }); } }) } }));
import { deliverySummary, markDelivered, type AllData, type Subscription } from "@/lib/data";

const sub: Subscription = { id: "s", client_id: "c", type: "package", goal: "Healthy Meal", meals: [{ meal: "Lunch", time: "12 PM" }, { meal: "Dinner", time: "7 PM" }], schedule: "mon_to_fri", start_date: "2026-11-26", duration_days: 2, end_date: "2026-11-27", status: "active", created_at: "2026-11-26" };
const delivered: MealLog = { id: "d", subscription_id: "s", log_date: "2026-11-26", meal_type: "lunch", status: "delivered", action_type: null, is_carry_forward: false };
beforeEach(() => writes.splice(0));

describe("manual delivery confirmation", () => {
  it("leaves all unmarked past meals pending, even after the plan ends", () => {
    const days = planDays(sub.start_date, 2, sub.schedule, [], ["Lunch", "Dinner"], [], "2026-11-30");
    expect(days.flatMap((d) => d.meals.map((m) => m.status))).toEqual(["upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(daySummary(days)).toEqual({ total: 2, delivered: 0, skipped: 0, remaining: 2 });
  });
  it("counts only explicitly delivered meals, not the other meal on the same date", () => {
    const data: AllData = { clients: [{ id: "c", code: "TFBC001", name: "Client", phone: "9876543210", address: "Address", status: "active", created_at: "2026-11-26T08:00:00Z" }], subs: [sub], skips: [], logs: [delivered], payments: [], entries: [], audit: [{ id: "a", client_id: "c", client_code: "TFBC001", action: "Meal delivered", details: "Lunch", created_at: "2026-11-26T09:00:00Z" }] };
    expect(deliverySummary(data, "2026-11-26")).toEqual({ total: 2, delivered: 1, pending: 1, skipped: 0, rejected: 0, newClients: 1, updates: 1 });
    expect(deliverySummary(data, "2026-11-27").delivered).toBe(0);
    expect(deliverySummary({ ...data, clients: data.clients.map((c) => ({ ...c, status: "inactive" })) }, "2026-11-26").total).toBe(0);
  });
  it("saves a delivery click as a meal-specific log and audit entry without extending the plan", async () => {
    await markDelivered(sub, [], [], "2026-11-26", "Lunch");
    expect(writes).toEqual([
      { table: "meal_logs", values: { subscription_id: "s", log_date: "2026-11-26", meal_type: "lunch", status: "delivered", action_type: null, is_carry_forward: false } },
      { table: "audit_log", values: { client_id: "c", client_code: null, action: "Meal delivered", details: "2026-11-26: Lunch" } },
    ]);
  });
  it("rejects a duplicate delivery or a date with no scheduled order", async () => {
    await expect(markDelivered(sub, [], [delivered], "2026-11-26", "Lunch")).rejects.toThrow("pending scheduled meal");
    await expect(markDelivered(sub, [], [], "2026-11-29", "Lunch")).rejects.toThrow("pending scheduled meal");
    expect(writes).toHaveLength(0);
  });
  it("keeps carry-forward meals pending until manually confirmed", () => {
    const carry: MealLog = { ...delivered, id: "cf", log_date: "2026-11-30", is_carry_forward: true, status: "scheduled", action_type: "skip" };
    const days = planDays(sub.start_date, 2, sub.schedule, [], ["Lunch"], [carry], "2026-12-05");
    expect(days.at(-1)?.meals).toEqual([{ meal: "Lunch", status: "upcoming" }]);
    expect(planDays(sub.start_date, 2, sub.schedule, [], ["Lunch"], [carry, { ...delivered, log_date: "2026-11-30" }], "2026-12-05").at(-1)?.meals).toEqual([{ meal: "Lunch", status: "delivered" }]);
  });
});