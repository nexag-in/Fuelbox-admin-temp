import { describe, expect, it, vi, beforeEach } from "vitest";
import { editedSchedule, type MealLog } from "@/lib/schedule";

const { writes } = vi.hoisted(() => ({ writes: [] as { table: string; operation: string; values: unknown; id?: unknown }[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => ({
    update: (values: unknown) => ({ eq: (_key: string, id: unknown) => { writes.push({ table, operation: "update", values, id }); return Promise.resolve({ error: null }); } }),
    insert: (values: unknown) => { writes.push({ table, operation: "insert", values }); return Promise.resolve({ error: null }); },
    delete: () => ({ eq: (_key: string, id: unknown) => { writes.push({ table, operation: "delete", values: null, id }); return Promise.resolve({ error: null }); } }),
  }),
} }));
import { editPayment, updateSubscription, type Payment, type Subscription } from "@/lib/data";

const sub: Subscription = { id: "existing-plan", client_id: "same-client", type: "package", goal: "Weight Loss", meals: [{ meal: "Lunch", time: "12 PM" }], schedule: "mon_to_fri", start_date: "2026-11-23", duration_days: 5, end_date: "2026-11-30", status: "active", created_at: "2026-11-23" };
const logs: MealLog[] = [
  { id: "skip", subscription_id: sub.id, log_date: "2026-11-26", meal_type: "lunch", status: "skipped", action_type: "skip", is_carry_forward: false },
  { id: "carry", subscription_id: sub.id, log_date: "2026-11-30", meal_type: "lunch", status: "scheduled", action_type: "skip", is_carry_forward: true },
];
const payment: Payment = { id: "existing-payment", client_id: "same-client", subscription_id: sub.id, kind: "package", total_amount: 1000, paid_amount: 200, balance_amount: 800, balance_due_date: null, created_at: "2026-11-23" };
beforeEach(() => writes.splice(0));

describe("full client editing", () => {
  it("edits the existing plan, delivery times and duration without making another client or plan", async () => {
    await updateSubscription(sub, { type: "package", goal: "Muscle Gain", meals: [{ meal: "Lunch", time: "1:15 PM" }], schedule: "mon_to_fri", start_date: sub.start_date, duration_days: 6, skips: [], total: 1000, paid: 200, balance: 800, due: null }, [], logs);
    expect(writes.find((w) => w.table === "subscriptions")).toEqual({ table: "subscriptions", operation: "update", id: "existing-plan", values: { type: "package", goal: "Muscle Gain", meals: [{ meal: "Lunch", time: "1:15 PM" }], schedule: "mon_to_fri", start_date: "2026-11-23", duration_days: 6, end_date: "2026-12-01" } });
    expect(writes.some((w) => ["clients", "subscriptions"].includes(w.table) && w.operation === "insert")).toBe(false);
    expect(writes.find((w) => w.table === "meal_logs")?.values).toEqual({ log_date: "2026-12-01" });
    expect(writes.some((w) => w.table === "audit_log")).toBe(true);
  });
  it("retains legacy skip dates when recomputing an edited end date", () => {
    expect(editedSchedule("2026-11-23", 5, "mon_to_fri", ["2026-11-24"], ["Lunch"], []).end).toBe("2026-11-30");
  });
  it("prevents removing a meal that has skip or reject history", () => {
    expect(() => editedSchedule(sub.start_date, 5, sub.schedule, [], ["Dinner"], logs)).toThrow("tracking history");
  });
  it("prevents a date edit that would exclude an existing meal mark", () => {
    expect(() => editedSchedule("2026-11-27", 5, sub.schedule, [], ["Lunch"], logs)).toThrow("excludes a tracked meal");
  });
  it("edits amounts and dates and adds a receipt under the existing payment", async () => {
    await editPayment(payment, [{ id: "receipt", payment_id: payment.id, amount: 200, paid_on: "2026-11-23" }], 1500, "2026-12-05", [{ id: "receipt", amount: 300, paid_on: "2026-11-24" }, { id: "new", amount: 400, paid_on: "2026-11-26" }]);
    expect(writes.find((w) => w.table === "payments")?.values).toEqual({ total_amount: 1500, paid_amount: 700, balance_amount: 800, balance_due_date: "2026-12-05" });
    expect(writes.find((w) => w.table === "payment_entries" && w.operation === "insert")?.values).toEqual({ payment_id: "existing-payment", amount: 400, paid_on: "2026-11-26" });
    expect(writes.find((w) => w.table === "payment_entries" && w.operation === "update")?.values).toEqual({ amount: 300, paid_on: "2026-11-24" });
  });
});