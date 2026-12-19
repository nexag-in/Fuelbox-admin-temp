import { describe, expect, it } from "vitest";
import { daySummary, planDays, type MealLog } from "@/lib/schedule";

const skip: MealLog = { id: "skip", subscription_id: "s", log_date: "2026-11-26", meal_type: "lunch", status: "skipped", action_type: "skip", is_carry_forward: false };
const carry: MealLog = { ...skip, id: "carry", log_date: "2026-11-30", status: "scheduled", is_carry_forward: true };

describe("delivery day summaries", () => {
  it("includes carry-forward days in totals and remaining days", () => {
    const days = planDays("2026-11-23", 5, "mon_to_fri", [], ["Lunch"], [skip, carry], "2026-11-27");
    expect(daySummary(days)).toEqual({ total: 6, delivered: 0, skipped: 1, remaining: 5 });
  });
  it("counts a partial skip once without treating the day as fully delivered", () => {
    const days = planDays("2026-11-23", 5, "mon_to_fri", [], ["Breakfast", "Lunch", "Dinner"], [skip, carry], "2026-11-27");
    expect(daySummary(days)).toEqual({ total: 6, delivered: 0, skipped: 1, remaining: 6 });
  });
  it("does not count a rejected meal as delivered or skipped or extend the plan", () => {
    const days = planDays("2026-11-23", 5, "mon_to_fri", [], ["Lunch"], [{ ...skip, status: "rejected", action_type: "reject" }], "2026-11-27");
    expect(daySummary(days)).toEqual({ total: 5, delivered: 0, skipped: 0, remaining: 4 });
  });
  it("summarizes only delivery dates in the selected period", () => {
    const days = planDays("2026-11-23", 5, "mon_to_fri", [], ["Lunch"], [skip, carry], "2026-11-27");
    expect(daySummary(days.filter((d) => d.date >= "2026-11-26" && d.date <= "2026-11-27"))).toEqual({ total: 2, delivered: 0, skipped: 1, remaining: 1 });
    expect(daySummary([])).toEqual({ total: 0, delivered: 0, skipped: 0, remaining: 0 });
  });
});