import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { computeDailyBoxes } from "@/lib/boxes";
import {
  buildDefault3DayMenu,
  buildSyncedClientUpdates,
  cloneFixed3DayMenu,
  DEFAULT_FIXED_3DAY_MENU,
  expandScheduleTo6Days,
  hydrateScheduleForMeals,
  resolveMealForDate,
  WEEKDAYS_3,
} from "@/lib/client-menus";
import {
  matchCustomClientPreset,
  PRESET_CUSTOM_CLIENT_MENUS,
} from "@/lib/custom-client-menu-presets";
import {
  applyIngredientSelectionToMeal,
  expandMenuItems,
  mergeDuplicateMenuItems,
  normalizeIngredientName,
} from "@/lib/ingredients";
import {
  normalizeDietType,
  sortClientsActiveFirst,
  type AllData,
} from "@/lib/data";
import {
  computeAccountSummary,
  evaluateFoodExpenseFunding,
  FOOD_NEG_FIX_TXN_ID,
  PROFIT_12K_TXN_ID,
} from "@/lib/finance-data";
import type { FinanceData } from "@/lib/finance-data";
import {
  activeClientMealNames,
  createFinanceDateFilter,
  DELIVERY_CATEGORIES,
  formatExpenseDetails,
  getActiveClients,
  isProfitLinkedExpenseFor,
  PROFIT_CATEGORIES,
} from "@/lib/finance-utils";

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
        delivery: 100,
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
          delivery_amount: 208,
          profit_amount: 2600,
          food_amount: 6880,
          food_open_amount: 4816,
          food_reserve_amount: 2064,
          payment_date: "2026-12-10",
          method: "UPI",
          notes: "Manual split",
          status: "active",
          removed_reason: null,
          active: true,
          created_at: "2026-12-10",
        },
        {
          id: "a-profit-12k",
          txn_id: PROFIT_12K_TXN_ID,
          client_id: null,
          subscription_id: null,
          payment_id: null,
          client_name: "Profit Balance Entry",
          client_code: "",
          client_phone: "",
          kind: "balance",
          boxes: 0,
          paid_amount: 0,
          product_amount: 0,
          delivery_amount: 0,
          profit_amount: 12000,
          food_amount: 0,
          food_open_amount: 0,
          food_reserve_amount: 0,
          payment_date: today,
          method: "Adjustment",
          notes: "Added ₹12,000 to Profit balance",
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
        {
          id: "e4",
          txn_id: "DLV-001",
          account: "delivery",
          uses_reserve: false,
          category: "Delivery Partner Payout",
          party: "Raju",
          item_name: "Morning Route",
          description: "",
          quantity: null,
          unit: "",
          amount: 150,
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
    expect(prof.allocated).toBe(14600);
    expect(prof.balance).toBe(14600);

    const dlv = computeAccountSummary(fin, "delivery");
    expect(dlv.opening).toBe(100);
    expect(dlv.allocated).toBe(208);
    expect(dlv.expenses).toBe(150);
    expect(dlv.balance).toBe(158);

    // Verify Today / Day / Month / Range date filtering carries forward prior opening & filters period totals
    const todayFilter = createFinanceDateFilter("today", today);
    expect(todayFilter).toEqual({ mode: "today", from: today, to: today });
    const profToday = computeAccountSummary(fin, "profit", todayFilter);
    expect(profToday.opening).toBe(2600); // Dec 10 profit carries into today's opening
    expect(profToday.allocated).toBe(12000); // Today's ₹12,000 Profit entry
    expect(profToday.balance).toBe(14600);

    const dlvToday = computeAccountSummary(fin, "delivery", todayFilter);
    expect(dlvToday.opening).toBe(308); // 100 base + 208 from Dec 10
    expect(dlvToday.allocated).toBe(0);
    expect(dlvToday.expenses).toBe(150);
    expect(dlvToday.balance).toBe(158);

    const monthFilter = createFinanceDateFilter("month", today);
    expect(monthFilter).toEqual({ mode: "month", from: "2026-12-01", to: "2026-12-31" });
    expect(computeAccountSummary(fin, "delivery", monthFilter).allocated).toBe(208);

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

  it("starts Fixed 3-Day Menu completely empty and selectively auto-syncs newly entered items only to non-customized clients", () => {
    // Verify Fixed Menu defaults strictly empty (fresh start: no default items or dishes)
    for (const day of WEEKDAYS_3) {
      for (const meal of ["Breakfast", "Lunch", "Dinner"] as const) {
        expect(DEFAULT_FIXED_3DAY_MENU[day][meal].dish).toBe("");
        expect(DEFAULT_FIXED_3DAY_MENU[day][meal].items).toEqual([]);
      }
    }

    // Build default 3-day menu for a Lunch + Dinner client -> starts empty and excludes Breakfast cleanly
    const threeDay = buildDefault3DayMenu(["Lunch", "Dinner"]);
    expect(threeDay.mode).toBe("3day");
    expect(threeDay.is_customized).toBe(false);
    expect(Object.keys(threeDay.days)).toEqual(["Monday", "Tuesday", "Wednesday"]);
    expect(threeDay.days.Monday?.Breakfast).toBeUndefined();
    expect(threeDay.days.Monday?.Lunch?.items).toEqual([]);

    // Admin enters fresh items in Fixed Menu and tests selective sync
    const editedFixed = cloneFixed3DayMenu(DEFAULT_FIXED_3DAY_MENU);
    editedFixed.Monday.Breakfast = {
      dish: "Fresh Oats",
      items: [{ name: "Oats", qty: "50g" }],
    };
    editedFixed.Monday.Lunch = {
      dish: "Rice & Chicken",
      items: [
        { name: "Rice", qty: "150g" },
        { name: "Chicken", qty: "120g" },
      ],
    };
    editedFixed.Tuesday.Lunch = {
      dish: "Chapati & Paneer",
      items: [{ name: "Chapati", qty: "3 pcs" }],
    };

    const defaultClientMenu = {
      id: "m-default",
      client_id: "c-default",
      is_customized: false,
      menu_days: buildDefault3DayMenu(["Breakfast", "Lunch"]),
      updated_at: "2026-12-21",
    };

    const customSchedule = expandScheduleTo6Days(threeDay, ["Lunch", "Dinner"]);
    customSchedule.days.Thursday!.Lunch = {
      dish: "Custom Thursday Bowl",
      items: [{ name: "Paneer", qty: "180g" }],
    };
    const customClientMenu = {
      id: "m-custom",
      client_id: "c-custom",
      is_customized: true,
      menu_days: customSchedule,
      updated_at: "2026-12-21",
    };

    const clientData: AllData = {
      clients: [
        { id: "c-default", code: "TFBC001", name: "Default User", phone: "9000000001", address: "Addr 1", status: "active", created_at: today },
        { id: "c-custom", code: "TFBC002", name: "Custom User", phone: "9000000002", address: "Addr 2", status: "active", created_at: today },
        { id: "c-unsaved", code: "TFBC003", name: "Existing Unsaved User", phone: "9000000003", address: "Addr 3", status: "active", created_at: today },
      ],
      subs: [
        { id: "s1", client_id: "c-default", type: "package", goal: "Weight Loss", meals: [{ meal: "Lunch", time: "12:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 26, end_date: "2027-01-13", status: "active", created_at: today },
        { id: "s2", client_id: "c-custom", type: "package", goal: "Weight Gain", meals: [{ meal: "Lunch", time: "12:30 PM" }, { meal: "Dinner", time: "07:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 26, end_date: "2027-01-13", status: "active", created_at: today },
        { id: "s3", client_id: "c-unsaved", type: "package", goal: "Healthy Meal", meals: [{ meal: "Dinner", time: "07:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 26, end_date: "2027-01-13", status: "active", created_at: today },
      ],
      skips: [],
      payments: [],
      entries: [],
      audit: [],
      logs: [],
    };

    const syncedUpdates = buildSyncedClientUpdates(editedFixed, clientData, {
      "c-default": defaultClientMenu,
      "c-custom": customClientMenu,
    });

    // ONLY c-default and c-unsaved are updated; c-custom is strictly skipped!
    expect(syncedUpdates.map((u) => u.clientId)).toEqual(["c-default", "c-unsaved"]);
    expect(syncedUpdates[0]?.schedule.days.Monday?.Lunch?.items[0]?.qty).toBe("150g");
    expect(syncedUpdates[0]?.schedule.days.Monday?.Lunch?.items[1]?.qty).toBe("120g");
    expect(syncedUpdates[0]?.schedule.days.Monday?.Dinner).toBeUndefined();

    // Kitchen resolution:
    // - Default client resolves live Fixed Menu with Mon->Thu, Tue->Fri, Wed->Sat rotation
    const thuDefault = resolveMealForDate(defaultClientMenu, "2026-12-24", "Lunch", editedFixed);
    expect(thuDefault?.sourceDay).toBe("Monday");
    expect(thuDefault?.entry.items[0]?.qty).toBe("150g");
    expect(resolveMealForDate(defaultClientMenu, "2026-12-25", "Lunch", editedFixed)?.entry.items[0]?.qty).toBe("3 pcs");

    // - Customized client keeps their custom menu untouched
    expect(resolveMealForDate(customClientMenu, "2026-12-24", "Lunch", editedFixed)?.entry.dish).toBe("Custom Thursday Bowl");
    expect(resolveMealForDate(customClientMenu, "2026-12-24", "Lunch", editedFixed)?.entry.items[0]?.qty).toBe("180g");

    // Adding a meal slot later auto-hydrates it from Fixed Menu
    const upgraded = hydrateScheduleForMeals(threeDay, ["Breakfast", "Lunch", "Dinner"], editedFixed);
    expect(upgraded.days.Monday?.Breakfast?.items[0]?.name).toBe("Oats");
  });

  it("computes daily Boxes summary (All, Breakfast, Lunch, Dinner) with Veg / Non-Veg active client rows", () => {
    const data: AllData = {
      clients: [
        { id: "c1", code: "TFBC001", name: "Veg Client", phone: "9000000001", address: "A1", status: "active", diet_type: "vegetarian", created_at: today },
        { id: "c2", code: "TFBC002", name: "NonVeg Client", phone: "9000000002", address: "A2", status: "active", diet_type: "non_vegetarian", created_at: today },
        { id: "c3", code: "TFBC003", name: "Skipped Client", phone: "9000000003", address: "A3", status: "active", diet_type: "vegetarian", created_at: today },
        { id: "c4", code: "TFBC004", name: "Inactive Client", phone: "9000000004", address: "A4", status: "inactive", diet_type: "non_vegetarian", created_at: today },
      ],
      subs: [
        { id: "s1", client_id: "c1", type: "package", goal: "Weight Loss", meals: [{ meal: "Breakfast", time: "7:30 AM" }, { meal: "Lunch", time: "12:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 26, end_date: "2027-01-13", status: "active", created_at: today },
        { id: "s2", client_id: "c2", type: "package", goal: "Muscle Gain", meals: [{ meal: "Lunch", time: "12:30 PM" }, { meal: "Dinner", time: "7:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 26, end_date: "2027-01-13", status: "active", created_at: today },
        { id: "s3", client_id: "c3", type: "package", goal: "Healthy Meal", meals: [{ meal: "Breakfast", time: "7:30 AM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 26, end_date: "2027-01-13", status: "active", created_at: today },
        { id: "s4", client_id: "c4", type: "package", goal: "Weight Loss", meals: [{ meal: "Dinner", time: "7:30 PM" }], schedule: "mon_to_sat", start_date: "2026-12-14", duration_days: 26, end_date: "2027-01-13", status: "active", created_at: today },
      ],
      skips: [{ id: "sk1", subscription_id: "s3", skip_date: today }],
      payments: [],
      entries: [],
      audit: [],
      logs: [],
    };

    const allRes = computeDailyBoxes(data, today, "all");
    expect(allRes.all).toEqual({ total: 4, veg: 2, nonVeg: 2 });
    expect(allRes.byMeal.Breakfast).toEqual({ total: 1, veg: 1, nonVeg: 0 });
    expect(allRes.byMeal.Lunch).toEqual({ total: 2, veg: 1, nonVeg: 1 });
    expect(allRes.byMeal.Dinner).toEqual({ total: 1, veg: 0, nonVeg: 1 });
    expect(allRes.clientRows.map((r) => ({ name: r.client.name, meals: r.meals, diet: r.dietGroup }))).toEqual([
      { name: "Veg Client", meals: ["Breakfast", "Lunch"], diet: "veg" },
      { name: "NonVeg Client", meals: ["Lunch", "Dinner"], diet: "non_veg" },
    ]);

    const lunchRes = computeDailyBoxes(data, today, "Lunch");
    expect(lunchRes.filteredCounts).toEqual({ total: 2, veg: 1, nonVeg: 1 });
    expect(lunchRes.clientRows.map((r) => r.meals)).toEqual([["Lunch"], ["Lunch"]]);
  });

  it("collects ALL active meal slots across separate active subscriptions for Finance client labels (e.g. Lunch + Dinner)", () => {
    const data: AllData = {
      clients: [
        { id: "c-ganesh", code: "TFBC035", name: "Ganesh", phone: "7708255340", address: "Peelamedu", status: "active", created_at: "2026-12-09" },
      ],
      subs: [
        { id: "s-lunch", client_id: "c-ganesh", type: "package", goal: "Weight Loss", meals: [{ meal: "Lunch", time: "12" }], schedule: "mon_to_sat", start_date: "2026-12-09", duration_days: 26, end_date: "2027-01-07", status: "active", created_at: "2026-12-17T16:32:03Z" },
        { id: "s-dinner", client_id: "c-ganesh", type: "package", goal: "Weight Loss", meals: [{ meal: "Dinner", time: "7" }], schedule: "mon_to_sat", start_date: "2026-12-09", duration_days: 26, end_date: "2027-01-08", status: "active", created_at: "2026-12-17T16:32:05Z" },
      ],
      skips: [],
      payments: [],
      entries: [],
      audit: [],
      logs: [],
    };
    expect(activeClientMealNames(data, "c-ganesh", "2026-12-19")).toEqual(["Lunch", "Dinner"]);
  });

  it("matches all 5 custom preset clients, protects them from Fixed Menu sync, and stays in parity with SQL migration 000004", () => {
    expect(matchCustomClientPreset("Harish")?.key).toBe("harish");
    expect(matchCustomClientPreset("Rujith")?.key).toBe("rujith");
    expect(matchCustomClientPreset("Avinash")?.key).toBe("avinash");
    expect(matchCustomClientPreset("Kevin Giri")?.key).toBe("kevin");
    expect(matchCustomClientPreset("Ganesh Kumar")?.key).toBe("ganesh_kumar");
    expect(matchCustomClientPreset("Ganesh")?.key).toBe("ganesh_kumar");

    // Verify every preset is marked is_customized = true and resolves exact dishes Mon-Sat
    const harish = PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "harish")!;
    const harishRec = { id: "m-h", client_id: "c-h", is_customized: true, menu_days: harish.schedule, updated_at: today };
    expect(resolveMealForDate(harishRec, "2026-12-24", "Breakfast")?.entry.items.map((i) => `${i.name} ${i.qty}`)).toEqual([
      "Black Chana 50g",
      "Oats 50g",
      "Egg 2 pcs",
      "Fruits 100g",
    ]);
    expect(resolveMealForDate(harishRec, "2026-12-26", "Lunch")?.entry.items.map((i) => `${i.name} ${i.qty}`)).toEqual([
      "Rice 150g",
      "Chicken 100g",
      "Carrot 100g",
      "Watermelon 100g",
    ]);
    expect(resolveMealForDate(harishRec, "2026-12-25", "Dinner")?.entry.items.map((i) => `${i.name} ${i.qty}`)).toEqual([
      "Green Gram 50g",
      "Egg 3 pcs",
      "Oats 50g",
      "Chicken 150g",
      "Kidney Beans 50g",
      "Fruits 100g",
    ]);

    const rujith = PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "rujith")!;
    const rujithRec = { id: "m-r", client_id: "c-r", is_customized: true, menu_days: rujith.schedule, updated_at: today };
    expect(resolveMealForDate(rujithRec, "2026-12-26", "Breakfast")?.entry.items[3]).toEqual({ name: "Dates", qty: "4 pcs" });

    const avinash = PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "avinash")!;
    const avinashRec = { id: "m-a", client_id: "c-a", is_customized: true, menu_days: avinash.schedule, updated_at: today };
    expect(resolveMealForDate(avinashRec, "2026-12-24", "Dinner")?.entry.items[2]).toEqual({ name: "Chicken", qty: "150g" });

    const kevin = PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "kevin")!;
    const kevinRec = { id: "m-k", client_id: "c-k", is_customized: true, menu_days: kevin.schedule, updated_at: today };
    expect(resolveMealForDate(kevinRec, "2026-12-25", "Lunch")?.entry.items[2]).toEqual({ name: "Paneer", qty: "155g" });
    expect(resolveMealForDate(kevinRec, "2026-12-25", "Dinner")?.entry.items[5]).toEqual({ name: "Milk", qty: "95g" });

    const ganesh = PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "ganesh_kumar")!;
    const ganeshRec = { id: "m-g", client_id: "c-g", is_customized: true, menu_days: ganesh.schedule, updated_at: today };
    expect(resolveMealForDate(ganeshRec, "2026-12-21", "Lunch")?.entry.items[0]).toEqual({ name: "Chicken", qty: "200g" });
    expect(resolveMealForDate(ganeshRec, "2026-12-26", "Dinner")?.entry.items[5]).toEqual({ name: "Milk", qty: "250g" });

    // Confirm SQL seed file 20261219000004 matches PRESET_CUSTOM_CLIENT_MENUS JSON payloads identically
    const sqlPath = resolve(process.cwd(), "supabase/migrations/20261219000004_seed_5_custom_client_menus.sql");
    const sqlText = readFileSync(sqlPath, "utf8");
    const tags = ["harish_json", "rujith_json", "avinash_json", "kevin_json", "ganesh_json"] as const;
    tags.forEach((tag, idx) => {
      const m = sqlText.match(new RegExp(`\\$${tag}\\$([\\s\\S]*?)\\$${tag}\\$`));
      expect(m?.[1]).toBeTruthy();
      expect(JSON.parse(m![1]!)).toEqual(PRESET_CUSTOM_CLIENT_MENUS[idx]!.schedule);
    });
  });

  it("globally parses bracketed sub-ingredients separately while leaving single-weight dishes untouched, and deduplicates aliases", () => {
    // 1. Bracketed dish names split into individual items
    expect(
      mergeDuplicateMenuItems(
        expandMenuItems([
          { name: "Soya omelette (soya 50 g, eggs 2)", qty: "1" },
          { name: "Chicken", qty: "150g" },
          { name: "Green gram dosa (green gram 50 g, eggs 2, oats 50 g)", qty: "1" },
          { name: "Whole egg", qty: "1" },
        ])
      )
    ).toEqual([
      { name: "Soya", qty: "50g" },
      { name: "Egg", qty: "5 pcs" }, // 2 + 2 + 1 merged into single Egg row!
      { name: "Chicken", qty: "150g" },
      { name: "Green Gram", qty: "50g" },
      { name: "Oats", qty: "50g" },
    ]);

    // 2. Comma-separated sub-ingredients inside qty (legacy Harish format) also split cleanly
    expect(
      expandMenuItems([
        { name: "Bread Omelette", qty: "Eggs 2 pcs, Bread 2 pcs" },
        { name: "Pancake", qty: "Oats 50g, Banana 1 pc, Eggs 2 pcs" },
      ])
    ).toEqual([
      { name: "Egg", qty: "2 pcs" },
      { name: "Bread", qty: "2 pcs" },
      { name: "Oats", qty: "50g" },
      { name: "Banana", qty: "1 pc" },
      { name: "Egg", qty: "2 pcs" },
    ]);

    // 3. Single weighed Soya Omelette (Kevin / Ganesh Kumar) remains untouched!
    expect(
      expandMenuItems([{ name: "Soya omelette", qty: "230g" }])
    ).toEqual([{ name: "Soya Omelette", qty: "230g" }]);

    // 4. Canonical alias normalization & editor duplicate merging
    expect(normalizeIngredientName("whole eggs")).toBe("Egg");
    expect(normalizeIngredientName("black channa")).toBe("Black Chana");
    expect(normalizeIngredientName("white channa")).toBe("White Chana");
    expect(normalizeIngredientName("green grams")).toBe("Green Gram");

    const merged = applyIngredientSelectionToMeal(
      [
        { name: "Chicken", qty: "100g" },
        { name: "", qty: "50g" },
      ],
      1,
      "Chicken"
    );
    expect(merged.merged).toBe(true);
    expect(merged.items).toEqual([{ name: "Chicken", qty: "150g" }]);
  });

  it("restricts Delivery expense categories to Petrol and Service, formats liters/details cleanly, and updates Delivery balance", () => {
    expect([...DELIVERY_CATEGORIES]).toEqual(["Petrol", "Service"]);

    expect(
      formatExpenseDetails({
        party: "",
        item_name: "",
        description: "",
        quantity: 4.5,
        unit: "Liters",
      })
    ).toBe("4.5 Liters");

    expect(
      formatExpenseDetails({
        party: "",
        item_name: "",
        description: "Oil change & brake check",
        quantity: null,
        unit: "",
      })
    ).toBe("Oil change & brake check");

    const fin: FinanceData = {
      needsSchemaSetup: false,
      settings: {
        id: 1,
        product_per_box: 20,
        delivery_per_box: 8,
        profit_per_box: 100,
        food_open_pct: 70,
        food_reserve_pct: 30,
        updated_at: "2026-12-24",
      },
      openingBalances: { product: 0, profit: 0, food: 0, delivery: 1000 },
      allocations: [],
      expenses: [
        {
          id: "d1",
          txn_id: "DLV-101",
          account: "delivery",
          uses_reserve: false,
          category: "Petrol",
          party: "",
          item_name: "",
          description: "",
          quantity: 5,
          unit: "Liters",
          amount: 520,
          expense_date: "2026-12-24",
          notes: "",
          bill_path: null,
          status: "active",
          removed_reason: null,
          created_at: "2026-12-24",
        },
        {
          id: "d2",
          txn_id: "DLV-102",
          account: "delivery",
          uses_reserve: false,
          category: "Service",
          party: "",
          item_name: "",
          description: "Chain lubrication & general service",
          quantity: null,
          unit: "",
          amount: 350,
          expense_date: "2026-12-24",
          notes: "",
          bill_path: null,
          status: "active",
          removed_reason: null,
          created_at: "2026-12-24",
        },
      ],
      manualIncome: [],
      dailyFoodChecks: [],
    };

    const summary = computeAccountSummary(fin, "delivery");
    expect(summary.expenses).toBe(870);
    expect(summary.balance).toBe(130);
    expect(summary.purchases).toBe(2);
  });

  it("enforces Food 70/30 Profit fallback, zero-negative balances, and Profit Material sub-category linking", () => {
    expect([...PROFIT_CATEGORIES]).toContain("Food Material");
    expect([...PROFIT_CATEGORIES]).toContain("Product Material");

    expect(
      isProfitLinkedExpenseFor(
        { account: "profit", category: "Food Material" },
        "food"
      )
    ).toBe(true);
    expect(
      isProfitLinkedExpenseFor(
        { account: "profit", category: "Food Material" },
        "product"
      )
    ).toBe(false);
    expect(
      isProfitLinkedExpenseFor(
        { account: "profit", category: "Product Material" },
        "product"
      )
    ).toBe(true);

    expect(
      evaluateFoodExpenseFunding({
        amount: 300,
        foodOpenBalance: 500,
        profitBalance: 1000,
      })
    ).toEqual({ kind: "direct_food" });

    expect(
      evaluateFoodExpenseFunding({
        amount: 800,
        foodOpenBalance: 300,
        profitBalance: 1000,
      })
    ).toEqual({
      kind: "needs_profit_confirm",
      fromFood70: 300,
      fromProfit: 500,
    });

    expect(
      evaluateFoodExpenseFunding({
        amount: 800,
        foodOpenBalance: 300,
        profitBalance: 200,
      })
    ).toEqual({
      kind: "blocked",
      message: "Insufficient amount to add this expense.",
    });

    // Profit-linked Food Material / Product Material deducts only from Profit, not Food/Product balance
    const fin: FinanceData = {
      needsSchemaSetup: false,
      settings: {
        id: 1,
        product_per_box: 20,
        delivery_per_box: 8,
        profit_per_box: 100,
        food_open_pct: 70,
        food_reserve_pct: 30,
        updated_at: "2026-12-24",
      },
      openingBalances: { product: 500, profit: 5000, food: 200, delivery: 0 },
      allocations: [],
      expenses: [
        {
          id: "p1",
          txn_id: "PRF-101",
          account: "profit",
          uses_reserve: false,
          category: "Food Material",
          party: "Meat Shop",
          item_name: "Chicken",
          description: "",
          quantity: 5,
          unit: "kg",
          amount: 1200,
          expense_date: "2026-12-24",
          notes: "",
          bill_path: null,
          status: "active",
          removed_reason: null,
          created_at: "2026-12-24",
        },
        {
          id: "p2",
          txn_id: "PRF-102",
          account: "profit",
          uses_reserve: false,
          category: "Product Material",
          party: "Pack Co",
          item_name: "Boxes",
          description: "",
          quantity: 100,
          unit: "Nos",
          amount: 600,
          expense_date: "2026-12-24",
          notes: "",
          bill_path: null,
          status: "active",
          removed_reason: null,
          created_at: "2026-12-24",
        },
      ],
      manualIncome: [],
      dailyFoodChecks: [],
    };

    expect(computeAccountSummary(fin, "profit").expenses).toBe(1800);
    expect(computeAccountSummary(fin, "profit").balance).toBe(3200);
    expect(computeAccountSummary(fin, "food").expenses).toBe(0);
    expect(computeAccountSummary(fin, "food").balance).toBe(200);
    expect(computeAccountSummary(fin, "product").expenses).toBe(0);
    expect(computeAccountSummary(fin, "product").balance).toBe(500);

    // Food 70% shortfall overflows into Food 30% Reserve while Opening Balance remains ₹0
    const foodOverflowFin: FinanceData = {
      ...fin,
      openingBalances: { product: 0, profit: 0, food: 0, delivery: 0 },
      allocations: [
        {
          id: "a1",
          txn_id: "TXN-1",
          client_id: "c1",
          subscription_id: "s1",
          payment_id: "p1",
          client_name: "Test",
          client_code: "TFBC001",
          client_phone: "9999999999",
          kind: "package",
          boxes: 10,
          paid_amount: 3294,
          product_amount: 0,
          delivery_amount: 0,
          profit_amount: 0,
          food_amount: 3294,
          food_open_amount: 2306,
          food_reserve_amount: 988,
          payment_date: "2026-12-23",
          method: "Cash",
          notes: "",
          status: "active",
          active: true,
          removed_reason: null,
          created_at: "2026-12-23",
        },
      ],
      expenses: [
        {
          id: "f1",
          txn_id: "FOD-1",
          account: "food",
          uses_reserve: false,
          category: "Chicken",
          party: "",
          item_name: "",
          description: "",
          quantity: null,
          unit: "",
          amount: 2551,
          expense_date: "2026-12-23",
          notes: "",
          bill_path: null,
          status: "active",
          removed_reason: null,
          created_at: "2026-12-23",
        },
      ],
    };
    const foodSummary = computeAccountSummary(foodOverflowFin, "food");
    expect(foodSummary.opening).toBe(0);
    expect(foodSummary.foodOpenBalance).toBe(0);
    expect(foodSummary.foodOpenExpenses).toBe(2306);
    expect(foodSummary.foodReserveExpenses).toBe(245);
    expect(foodSummary.foodReserveBalance).toBe(743);
    expect(foodSummary.balance).toBe(743);
    expect(FOOD_NEG_FIX_TXN_ID).toBe("PRF-FIX-FOOD-NEG");
  });
});
