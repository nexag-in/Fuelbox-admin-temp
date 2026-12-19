import { describe, expect, it } from "vitest";
import { carryForwardDate, endWithCarry, kitchenMeals, planDays, type MealLog } from "@/lib/schedule";

// Plan: Mon 2026-11-23, 5 days Mon–Fri → ends Fri 2026-11-27.
const log = (p: Partial<MealLog>): MealLog => ({ id: Math.random() + "", subscription_id: "s", log_date: "", meal_type: "lunch", status: "skipped", action_type: "skip", is_carry_forward: false, ...p });

describe("meal-level carry forward", () => {
  it("skipped lunch lands on the next working day after the end date (Mon after Fri)", () => {
    expect(carryForwardDate("2026-11-27", "mon_to_fri", 0)).toBe("2026-11-30");
    expect(carryForwardDate("2026-11-27", "mon_to_fri", 1)).toBe("2026-12-01");
  });
  it("carry-forward day only schedules the skipped meal", () => {
    const logs = [log({ log_date: "2026-11-26" }), log({ log_date: "2026-11-30", status: "scheduled", is_carry_forward: true })];
    const days = planDays("2026-11-23", 5, "mon_to_fri", [], ["Breakfast", "Lunch", "Dinner"], logs, "2026-11-26");
    expect(days).toHaveLength(6);
    expect(days[5]?.meals.map((m) => m.meal)).toEqual(["Lunch"]);
    expect(kitchenMeals(days[3]!)).toEqual(["Breakfast", "Dinner"]);
    expect(endWithCarry("2026-11-27", logs)).toBe("2026-11-30");
  });
  it("reject does not extend the end date and is still cooked", () => {
    const logs = [log({ log_date: "2026-11-26", status: "rejected", action_type: "reject" })];
    const days = planDays("2026-11-23", 5, "mon_to_fri", [], ["Lunch"], logs, "2026-11-27");
    expect(days).toHaveLength(5);
    expect(endWithCarry("2026-11-27", logs)).toBe("2026-11-27");
    expect(kitchenMeals(days[3]!)).toEqual(["Lunch"]);
  });
  it("legacy full-day skips keep shifting the plan as before", () => {
    const days = planDays("2026-11-23", 5, "mon_to_fri", ["2026-11-24"], ["Lunch"], [], "2026-11-23");
    expect(days.map((d) => d.date)).not.toContain("2026-11-24");
    expect(days[4]?.date).toBe("2026-11-30");
  });
});
