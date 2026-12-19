import { describe, expect, it, vi } from "vitest";
import { initialMealPlans, mealPlanInputs, mealPlansSummary, validateMealPlans } from "@/lib/meal-plans";
import { computeEndDate, planDays, kitchenMeals } from "@/lib/schedule";

const { writes } = vi.hoisted(() => ({ writes: [] as { table: string; values: Record<string, unknown> }[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => ({ insert: (values: Record<string, unknown>) => {
    writes.push({ table, values });
    return { error: null, select: () => ({ single: async () => ({ error: null, data: { ...values, id: `${table}-${writes.length}`, code: "TFBC999" } }) }) };
  } }),
} }));
import { createClient } from "@/lib/data";

function example() {
  const p = initialMealPlans();
  p.Breakfast = { ...p.Breakfast, start: "2026-11-27", duration: 2, schedule: "mon_to_fri", total: "200", paid: "100" };
  p.Lunch = { ...p.Lunch, start: "2026-11-28", duration: 3, schedule: "mon_to_sat", total: "600", paid: "200" };
  p.Dinner = { ...p.Dinner, start: "2026-11-30", duration: 5, type: "package", schedule: "mon_to_fri", total: "1000", paid: "300" };
  return p;
}

describe("separate new-client meal plans", () => {
  it("keeps breakfast, lunch and dinner durations, starts and schedules independent", () => {
    const plans = mealPlanInputs(example(), ["Breakfast", "Lunch", "Dinner"], "Healthy Meal");
    expect(plans.map((p) => [p.meals.map((m) => m.meal), p.start_date, p.duration_days, p.schedule, computeEndDate(p.start_date, p.duration_days, p.schedule)])).toEqual([
      [["Breakfast"], "2026-11-27", 2, "mon_to_fri", "2026-11-30"],
      [["Lunch"], "2026-11-28", 3, "mon_to_sat", "2026-12-01"],
      [["Dinner"], "2026-11-30", 5, "mon_to_fri", "2026-12-04"],
    ]);
  });
  it("only prepares the meals whose separate plans deliver on the selected day", () => {
    const meals = mealPlanInputs(example(), ["Breakfast", "Lunch", "Dinner"], "Healthy Meal").flatMap((p) =>
      planDays(p.start_date, p.duration_days, p.schedule, [], p.meals.map((m) => m.meal), [], "2026-11-27").filter((d) => d.date === "2026-11-28").flatMap(kitchenMeals));
    expect(meals).toEqual(["Lunch"]);
  });
  it("sums each selected meal's actual boxes and payments, not duration times meal count", () => {
    expect(mealPlansSummary(example(), ["Breakfast", "Lunch", "Dinner"], "Healthy Meal")).toEqual({ boxes: 10, total: 1800, paid: 600, balance: 1200, start: "2026-11-27", end: "2026-12-04" });
    expect(mealPlanInputs(example(), ["Dinner"], "Healthy Meal")).toHaveLength(1);
  });
  it("validates each meal's trial/package duration independently", () => {
    const p = example();
    p.Breakfast.duration = 7;
    expect(validateMealPlans(p, ["Breakfast", "Dinner"], "Healthy Meal")).toBe("Breakfast: Duration must be 1–6 days");
    p.Breakfast.duration = 2;
    p.Dinner.duration = 27;
    expect(validateMealPlans(p, ["Breakfast", "Dinner"], "Healthy Meal")).toBe("Dinner: Duration must be 1–26 days");
    p.Dinner.duration = 1.5;
    expect(validateMealPlans(p, ["Dinner"], "Healthy Meal")).toContain("whole number");
    expect(validateMealPlans(p, [], "Healthy Meal")).toBe("Choose at least one meal");
  });
  it("saves all three meal subscriptions and payments under exactly one client", async () => {
    writes.splice(0);
    const c = await createClient({ name: "Test", phone: "9999999999", address: "Test address" }, mealPlanInputs(example(), ["Breakfast", "Lunch", "Dinner"], "Healthy Meal"));
    expect(writes.filter((w) => w.table === "clients")).toHaveLength(1);
    const subs = writes.filter((w) => w.table === "subscriptions");
    expect(subs).toHaveLength(3);
    expect(subs.every((w) => w.values["client_id"] === c.id)).toBe(true);
    expect(writes.filter((w) => w.table === "payments").map((w) => w.values["total_amount"])).toEqual([200, 600, 1000]);
    expect(writes.filter((w) => w.table === "audit_log")).toHaveLength(1);
  });
});