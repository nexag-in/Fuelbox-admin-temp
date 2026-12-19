import { describe, expect, it } from "vitest";
import {
  buildDefault3DayMenu,
  expandScheduleTo6Days,
  hydrateScheduleForMeals,
  resolveMealForDate,
} from "@/lib/client-menus";
import {
  normalizeDietType,
  sortClientsActiveFirst,
  type AllData,
} from "@/lib/data";
import { computeAccountSummary } from "@/lib/finance-data";
import type { FinanceData } from "@/lib/finance-data";
import { getActiveClients } from "@/lib/finance-utils";

describe("Finance Splits & Kitchen Active Clients", () => {
  const today = "2026-12-19"; // Saturday

  it("filters only currently Active clients (excludes inactive, expired, completed, upcoming)", () => {
    const data: AllData = {
      clients: [
        { id: "c-active", code: "TFBC001", name: "Active User", phone: "9000000001", address: "Addr 1", status: "active", created_at: today },
        { id: "c-skipped", code: "TFBC002", name: "Skipped Today User", phone: "9000000002", address: "Addr 2", status: "active", created_at: today },
        { id: "c-paused", code: "TFBC003", name: "Paused User", phone: "9000000003", address: "Addr 3", status: "inactive", created_at: today },
        { id: "c-expired", code: "TFBC004", name: "Expired User", phone: "9000000004", address: "Addr 4", status: "active", created_at: today },
        { id: "c-upcoming", code: "TFBC005", name: "Future User", phone: "9000000005", address: "Addr 5", status: "active", created_at: today },
      ],
      subs: [
        { id: "s1", client_id: "c-active", type: "package", goal: "Weight Loss", meals: [{ meal: "Breakfast", time: "07:30 AM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 6, end_date: "2026-12-19", status: "active", created_at: today },
        { id: "s2", client_id: "c-skipped", type: "package", goal: "Weight Gain", meals: [{ meal: "Lunch", time: "12:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 6, end_date: "2026-12-19", status: "active", created_at: today },
        { id: "s3", client_id: "c-paused", type: "package", goal: "Healthy Meal", meals: [{ meal: "Dinner", time: "07:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 6, end_date: "2026-12-19", status: "active", created_at: today },
        { id: "s4", client_id: "c-expired", type: "trial", goal: "Weight Loss", meals: [{ meal: "Lunch", time: "12:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-01", duration_days: 6, end_date: "2026-12-06", status: "active", created_at: today },
        { id: "s5", client_id: "c-upcoming", type: "package", goal: "Muscle Gain", meals: [{ meal: "Lunch", time: "12:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-25", duration_days: 26, end_date: "2027-01-23", status: "active", created_at: today },
      ],
      skips: [{ id: "sk1", subscription_id: "s2", skip_date: today }],
      payments: [],
      entries: [],
      audit: [],
      logs: [],
    };

    const active = getActiveClients(data, today);
    expect(active.map((c) => c.id)).toEqual(["c-active", "c-skipped"]);

    // Active / skipped clients MUST sort to the very top, ahead of pending / upcoming / inactive
    const sorted = sortClientsActiveFirst(data, today);
    expect(sorted.slice(0, 2).map((c) => c.id)).toEqual(["c-active", "c-skipped"]);
    expect(sorted[sorted.length - 1]?.id).toBe("c-paused");

    // Existing clients without diet_type default cleanly to non_vegetarian
    expect(normalizeDietType(undefined)).toBe("non_vegetarian");
    expect(normalizeDietType("vegetarian")).toBe("vegetarian");
    expect(normalizeDietType("eggetarian")).toBe("eggetarian");
  });

  it("computes Product, Profit, and Food (70% Open / 30% Reserve) balances accurately from manual entries", () => {
    const fin: FinanceData = {
      needsSchemaSetup: false,
      settings: {
        id: 1,
        product_per_box: 20,
        profit_per_box: 100,
        food_open_pct: 70,
        food_reserve_pct: 30,
        updated_at: today,
      },
      openingBalances: {
        product: 500,
        profit: 0,
        food: 1000,
      },
      allocations: [
        {
          id: "a1",
          txn_id: "PAY-001",
          client_id: "c1",
          subscription_id: "s1",
          payment_id: null,
          client_name: "Arjun",
          client_code: "TFBC001",
          client_phone: "9876543210",
          kind: "package",
          boxes: 26,
          paid_amount: 10000,
          product_amount: 520,
          profit_amount: 2600,
          food_amount: 6880,
          food_open_amount: 4816,
          food_reserve_amount: 2064,
          payment_date: today,
          method: "UPI",
          notes: "Manual split",
          status: "active",
          removed_reason: null,
          active: true,
          created_at: today,
        },
      ],
      expenses: [
        {
          id: "e1",
          txn_id: "PRD-001",
          account: "product",
          uses_reserve: false,
          category: "Product Purchase",
          party: "PackCo",
          item_name: "Boxes",
          description: "",
          quantity: 100,
          unit: "Nos",
          amount: 220,
          expense_date: today,
          notes: "",
          bill_path: null,
          status: "active",
          removed_reason: null,
          created_at: today,
        },
        {
          id: "e2",
          txn_id: "FOD-001",
          account: "food",
          uses_reserve: false,
          category: "Chicken",
          party: "",
          item_name: "Breast",
          description: "",
          quantity: 5,
          unit: "KG",
          amount: 1200,
          expense_date: today,
          notes: "",
          bill_path: null,
          status: "active",
          removed_reason: null,
          created_at: today,
        },
        {
          id: "e3",
          txn_id: "FOD-002",
          account: "food",
          uses_reserve: true,
          category: "Others",
          party: "",
          item_name: "Channa",
          description: "Bulk stock",
          quantity: 10,
          unit: "",
          amount: 500,
          expense_date: today,
          notes: "",
          bill_path: null,
          status: "active",
          removed_reason: null,
          created_at: today,
        },
      ],
      manualIncome: [],
    };

    const prod = computeAccountSummary(fin, "product");
    expect(prod.opening).toBe(500);
    expect(prod.allocated).toBe(520);
    expect(prod.expenses).toBe(220);
    expect(prod.balance).toBe(800);

    const prof = computeAccountSummary(fin, "profit");
    expect(prof.allocated).toBe(2600);
    expect(prof.balance).toBe(2600);

    const food = computeAccountSummary(fin, "food");
    expect(food.opening).toBe(1000);
    expect(food.allocated).toBe(6880);
    expect(food.expenses).toBe(1700);
    expect(food.balance).toBe(6180);
    expect(food.foodOpenAllocated).toBe(4816);
    expect(food.foodReserveAllocated).toBe(2064);
    expect(food.foodOpenExpenses).toBe(1200);
    expect(food.foodReserveExpenses).toBe(500);
    expect(food.foodOpenBalance).toBe(1000 + 4816 - 1200);
    expect(food.foodReserveBalance).toBe(2064 - 500);
  });

  it("builds default 3-day Meal Minder rotation (Mon->Thu, Tue->Fri, Wed->Sat) and supports 6-day customization", () => {
    // Only Lunch & Dinner selected -> Breakfast excluded cleanly
    const threeDay = buildDefault3DayMenu(["Lunch", "Dinner"]);
    expect(threeDay.mode).toBe("3day");
    expect(Object.keys(threeDay.days)).toEqual(["Monday", "Tuesday", "Wednesday"]);
    expect(threeDay.days.Monday?.Breakfast).toBeUndefined();
    expect(threeDay.days.Monday?.Lunch?.items.map((i) => `${i.name} ${i.qty}`)).toEqual([
      "Rice 150g",
      "Chicken Curry 150g",
      "Mixed Veg 100g",
      "Chapati 2 pcs",
      "Dal 100g",
    ]);

    // Customize Tuesday Lunch slightly, keep 3-day repeat
    threeDay.days.Tuesday!.Lunch!.items[0]!.qty = "200g";
    const rec3 = { id: "m1", client_id: "c1", menu_days: threeDay, updated_at: "2026-12-19" };

    // Friday (2026-12-25) automatically inherits Tuesday's customized Lunch!
    const friLunch = resolveMealForDate(rec3, "2026-12-25", "Lunch");
    expect(friLunch?.sourceDay).toBe("Tuesday");
    expect(friLunch?.entry.items[0]?.qty).toBe("200g");

    // Thursday (2026-12-24) repeats Monday; Saturday (2026-12-26) repeats Wednesday
    expect(resolveMealForDate(rec3, "2026-12-24", "Lunch")?.sourceDay).toBe("Monday");
    expect(resolveMealForDate(rec3, "2026-12-26", "Dinner")?.sourceDay).toBe("Wednesday");

    // Click "Customize the Days" -> expands to all 6 weekdays (Mon-Sat)
    const sixDay = expandScheduleTo6Days(threeDay, ["Lunch", "Dinner"]);
    expect(sixDay.mode).toBe("6day");
    expect(Object.keys(sixDay.days)).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ]);
    // Override Thursday Lunch independently without altering Monday
    sixDay.days.Thursday!.Lunch = {
      dish: "Custom Thursday Bowl",
      items: [{ name: "Paneer", qty: "180g" }],
    };
    const rec6 = { id: "m1", client_id: "c1", menu_days: sixDay, updated_at: "2026-12-19" };
    expect(resolveMealForDate(rec6, "2026-12-24", "Lunch")?.entry.dish).toBe("Custom Thursday Bowl");
    expect(resolveMealForDate(rec6, "2026-12-21", "Lunch")?.entry.items[1]?.name).toBe("Chicken Curry");

    // Adding a meal slot later auto-hydrates it from Meal Minder defaults
    const upgraded = hydrateScheduleForMeals(threeDay, ["Breakfast", "Lunch", "Dinner"]);
    expect(upgraded.days.Monday?.Breakfast?.items[0]?.name).toBe("Oats");
  });
});
