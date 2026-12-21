import { describe, expect, it } from "vitest";
import { computeEodReport } from "@/lib/eod-report";
import { createFinanceDateFilter } from "@/lib/finance-utils";
import type { AllData } from "@/lib/data";
import type { FinanceData } from "@/lib/finance-data";

describe("Dedicated EOD Report & Strict Unlock Gate", () => {
  const today = "2026-12-19"; // Saturday
  const yesterday = "2026-12-18";

  const makeClientData = (withDelivered: boolean): AllData => ({
    clients: [
      {
        id: "c1",
        code: "TFBC001",
        name: "Client One",
        phone: "9000000001",
        address: "Addr 1",
        status: "active",
        created_at: `${yesterday}T10:00:00Z`,
      },
      {
        id: "c2",
        code: "TFBC002",
        name: "Client Two",
        phone: "9000000002",
        address: "Addr 2",
        status: "active",
        created_at: `${today}T09:00:00Z`,
      },
    ],
    subs: [
      {
        id: "s1",
        client_id: "c1",
        type: "package",
        goal: "Weight Loss",
        meals: [
          { meal: "Breakfast", time: "07:30 AM" },
          { meal: "Lunch", time: "12:30 PM" },
        ],
        schedule: "mon_to_sat",
        start_date: "2026-12-14",
        duration_days: 6,
        end_date: "2026-12-19",
        status: "active",
        created_at: `${today}T11:00:00Z`,
      },
      {
        id: "s2",
        client_id: "c2",
        type: "trial",
        goal: "Healthy Meal",
        meals: [{ meal: "Dinner", time: "07:30 PM" }],
        schedule: "mon_to_sat",
        start_date: "2026-12-14",
        duration_days: 6,
        end_date: "2026-12-19",
        status: "active",
        created_at: `${today}T12:00:00Z`,
      },
    ],
    skips: [],
    payments: [],
    entries: [],
    audit: [],
    logs: withDelivered
      ? [
          {
            id: "l1",
            subscription_id: "s1",
            log_date: today,
            meal_type: "breakfast",
            status: "delivered",
            action_type: null,
            is_carry_forward: false,
          },
          {
            id: "l2",
            subscription_id: "s1",
            log_date: today,
            meal_type: "lunch",
            status: "delivered",
            action_type: null,
            is_carry_forward: false,
          },
          {
            id: "l3",
            subscription_id: "s2",
            log_date: today,
            meal_type: "dinner",
            status: "skipped",
            action_type: "skip",
            is_carry_forward: false,
          },
        ]
      : [],
  });

  const baseFin = (opts: {
    noExpense?: boolean;
    withFoodExpense?: boolean;
    withDeliveryExpense?: boolean;
    withProfitExpense?: boolean;
  }): FinanceData => ({
    needsSchemaSetup: false,
    settings: {
      id: 1,
      product_per_box: 20,
      delivery_per_box: 8,
      profit_per_box: 100,
      food_open_pct: 70,
      food_reserve_pct: 30,
      updated_at: today,
    },
    openingBalances: {
      product: 500,
      profit: 25000,
      food: 1000,
      delivery: 300,
    },
    allocations: [
      {
        id: "a1",
        txn_id: "PAY-100",
        client_id: "c2",
        subscription_id: null,
        payment_id: null,
        client_name: "Client Two",
        client_code: "TFBC002",
        client_phone: "9000000002",
        kind: "trial",
        boxes: 6,
        paid_amount: 8000,
        product_amount: 500,
        delivery_amount: 200,
        profit_amount: 5000, // cumulative = 25000 + 5000 = 30000
        food_amount: 2300,
        food_open_amount: 1610,
        food_reserve_amount: 690,
        payment_date: today,
        method: "UPI",
        notes: "",
        status: "active",
        removed_reason: null,
        active: true,
        created_at: today,
      },
    ],
    expenses: [
      ...(opts.withFoodExpense
        ? [
            {
              id: "ef1",
              txn_id: "FOD-10",
              account: "food" as const,
              uses_reserve: false,
              category: "Chicken",
              party: "Farm",
              item_name: "Breast",
              description: "",
              quantity: 4,
              unit: "KG",
              amount: 900,
              expense_date: today,
              notes: "",
              bill_path: null,
              status: "active" as const,
              removed_reason: null,
              created_at: today,
            },
          ]
        : []),
      ...(opts.withDeliveryExpense
        ? [
            {
              id: "ed1",
              txn_id: "DLV-10",
              account: "delivery" as const,
              uses_reserve: false,
              category: "Delivery Partner Payout",
              party: "Rider",
              item_name: "Evening Route",
              description: "",
              quantity: null,
              unit: "",
              amount: 150,
              expense_date: today,
              notes: "",
              bill_path: null,
              status: "active" as const,
              removed_reason: null,
              created_at: today,
            },
          ]
        : []),
      ...(opts.withProfitExpense
        ? [
            {
              id: "ep1",
              txn_id: "PRF-10",
              account: "profit" as const,
              uses_reserve: false,
              category: "Salary",
              party: "Staff",
              item_name: "Helper",
              description: "",
              quantity: null,
              unit: "",
              amount: 2000,
              expense_date: today,
              notes: "",
              bill_path: null,
              status: "active" as const,
              removed_reason: null,
              created_at: today,
            },
          ]
        : []),
    ],
    manualIncome: [],
    dailyFoodChecks: opts.noExpense
      ? [{ check_date: today, no_expense: true, updated_at: today }]
      : [],
  });

  it("stays locked until BOTH Delivery Status and Food Expense / No-Expense are completed", () => {
    const todayFilter = createFinanceDateFilter("today", today);

    // Neither done -> locked
    const lockedBoth = computeEodReport(
      makeClientData(false),
      baseFin({}),
      todayFilter,
      today
    );
    expect(lockedBoth.eodUnlocked).toBe(false);
    expect(lockedBoth.allMealsUpdated).toBe(false);
    expect(lockedBoth.foodExpenseDone).toBe(false);
    expect(lockedBoth.pendingMealsCount).toBe(3);

    // Only Delivery done -> still locked
    const lockedFood = computeEodReport(
      makeClientData(true),
      baseFin({}),
      todayFilter,
      today
    );
    expect(lockedFood.eodUnlocked).toBe(false);
    expect(lockedFood.allMealsUpdated).toBe(true);
    expect(lockedFood.foodExpenseDone).toBe(false);

    // Only Food No-Expense marked -> still locked
    const lockedDelivery = computeEodReport(
      makeClientData(false),
      baseFin({ noExpense: true }),
      todayFilter,
      today
    );
    expect(lockedDelivery.eodUnlocked).toBe(false);
    expect(lockedDelivery.allMealsUpdated).toBe(false);
    expect(lockedDelivery.foodExpenseDone).toBe(true);

    // Both Delivery & No Expense Today completed -> UNLOCKED!
    const unlockedNoExp = computeEodReport(
      makeClientData(true),
      baseFin({ noExpense: true }),
      todayFilter,
      today
    );
    expect(unlockedNoExp.eodUnlocked).toBe(true);
    expect(unlockedNoExp.whatsappText).toContain("₹0 (No Expense Today)");
    expect(unlockedNoExp.whatsappText).not.toContain("Delivery Expense Today");
    expect(unlockedNoExp.whatsappText).not.toContain("Packaging Expense Today");
  });

  it("computes delivered boxes, expenses & available balances, sales conversions, payment splits, and 5-stage profit milestones", () => {
    const todayFilter = createFinanceDateFilter("today", today);
    const rep = computeEodReport(
      makeClientData(true),
      baseFin({
        withFoodExpense: true,
        withDeliveryExpense: true,
        withProfitExpense: true,
      }),
      todayFilter,
      today
    );

    expect(rep.eodUnlocked).toBe(true);
    expect(rep.dateLabel).toBe("19-12-2026");

    // 2 delivered (Breakfast + Lunch); Dinner was skipped so excluded from deliveredTotal
    expect(rep.deliveredBreakfast).toBe(1);
    expect(rep.deliveredLunch).toBe(1);
    expect(rep.deliveredDinner).toBe(0);
    expect(rep.deliveredTotal).toBe(2);

    // Expenses & Available Balances
    expect(rep.foodExpensePeriod).toBe(900);
    expect(rep.foodRemainingOpen).toBe(1000 + 1610 - 900);
    expect(rep.foodRemainingReserve).toBe(690);
    expect(rep.deliveryExpensePeriod).toBe(150);
    expect(rep.deliveryRemaining).toBe(300 + 200 - 150);
    expect(rep.packagingExpensePeriod).toBe(0);
    expect(rep.packagingRemaining).toBe(500 + 500);

    // Sales & Conversions (Yesterday c1 converted to package today, Today c2 added + trial)
    expect(rep.newEnquiriesPeriod).toBe(1);
    expect(rep.trialConversionsPeriod).toBe(1);
    expect(rep.packageConversionsPeriod).toBe(1);
    expect(rep.yesterdayClientsCount).toBe(1);
    expect(rep.yesterdayPackagesConverted).toBe(1);
    expect(rep.yesterdayTrialsConverted).toBe(0);

    // Finance payment breakdown
    expect(rep.paymentsReceived).toBe(8000);
    expect(rep.paymentFoodBreakdown).toBe(2300);
    expect(rep.paymentProfitBreakdown).toBe(5000);
    expect(rep.paymentDeliveryBreakdown).toBe(200);
    expect(rep.paymentPackagingBreakdown).toBe(500);

    // 5-stage Profit milestones use ONLY Available Balance (25000 + 5000 - 2000 = 28000)
    expect(rep.availableProfit).toBe(28000);
    expect(rep.milestones.map((m) => m.status)).toEqual([
      "completed",
      "processing",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(rep.milestones[1]?.remaining).toBe(7000);

    expect(rep.whatsappText).toContain("*EOD - 19-12-2026*");
    expect(rep.whatsappText).toContain("Delivery Expense Today: ₹150.00 | Available Balance: ₹350.00");
    expect(rep.whatsappText).toContain("Packaging Available Balance: ₹1,000.00");
    expect(rep.whatsappText).toContain("Available Profit Amount: ₹28,000.00");
    expect(rep.whatsappText).not.toContain("Current Cumulative");
    expect(rep.whatsappText).toContain("Stage 1 (₹25,000.00): Completed ✓");
    expect(rep.whatsappText).toContain(
      "Stage 2 (₹35,000.00 · +₹10k): Processing (₹7,000.00 remaining)"
    );
  });
});
