import { deliveryRows, type AllData } from "./data";
import {
  computeAccountSummary,
  type FinanceData,
} from "./finance-data";
import {
  ddmmyyyy,
  inDateBounds,
  rupee,
  type FinanceDateFilter,
} from "./finance-utils";
import { addDays, todayISO } from "./schedule";

export type ProfitMilestoneStage = {
  stage: number;
  label: string;
  target: number;
  incrementNote: string;
  status: "completed" | "processing" | "upcoming";
  remaining: number;
};

export type EodReportSummary = {
  dateLabel: string;
  checkDate: string;
  yesterday: string;
  isSingleDay: boolean;
  totalScheduledDeliveries: number;
  pendingMealsCount: number;
  allMealsUpdated: boolean;
  foodExpenseDone: boolean;
  foodNoExpenseMarked: boolean;
  eodUnlocked: boolean;
  deliveredBreakfast: number;
  deliveredLunch: number;
  deliveredDinner: number;
  deliveredTotal: number;
  foodExpensePeriod: number;
  foodRemainingOpen: number;
  foodRemainingReserve: number;
  deliveryExpensePeriod: number;
  deliveryRemaining: number;
  packagingExpensePeriod: number;
  packagingRemaining: number;
  newEnquiriesPeriod: number;
  trialConversionsPeriod: number;
  packageConversionsPeriod: number;
  yesterdayClientsCount: number;
  yesterdayTrialsConverted: number;
  yesterdayPackagesConverted: number;
  paymentsReceived: number;
  paymentFoodBreakdown: number;
  paymentProfitBreakdown: number;
  paymentDeliveryBreakdown: number;
  paymentPackagingBreakdown: number;
  availableProfit: number;
  milestones: ProfitMilestoneStage[];
  whatsappText: string;
};

export const PROFIT_MILESTONES: {
  stage: number;
  target: number;
  incrementNote: string;
}[] = [
  { stage: 1, target: 25_000, incrementNote: "Stage 1" },
  { stage: 2, target: 35_000, incrementNote: "+₹10k" },
  { stage: 3, target: 55_000, incrementNote: "+₹20k" },
  { stage: 4, target: 75_000, incrementNote: "+₹20k" },
  { stage: 5, target: 100_000, incrementNote: "+₹25k" },
];

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeEodReport(
  clientData: AllData,
  finData: FinanceData | undefined,
  filter: FinanceDateFilter,
  today = todayISO()
): EodReportSummary {
  const from = filter.from;
  const to = filter.to;
  const isSingleDay = Boolean(from && to && from === to);
  const checkDate = isSingleDay
    ? from!
    : to && to < today
      ? to
      : today;
  const yesterday = addDays(checkDate, -1);

  const dateLabel = isSingleDay
    ? ddmmyyyy(from!)
    : from && to
      ? `${ddmmyyyy(from)} to ${ddmmyyyy(to)}`
      : "All Time";

  // 1. Delivery Status updates within selected period (capped at `today` for ongoing month/range)
  const delivFrom = from ?? "1970-01-01";
  const delivTo = isSingleDay
    ? to!
    : to
      ? to > today && (!from || from <= today)
        ? today
        : to
      : today;

  const periodDeliveries =
    delivFrom <= delivTo ? deliveryRows(clientData, delivFrom, delivTo) : [];

  const pendingMealsCount = periodDeliveries.filter(
    (r) => r.status === "upcoming"
  ).length;
  const allMealsUpdated = pendingMealsCount === 0;

  const deliveredBreakfast = periodDeliveries.filter(
    (r) => r.meal === "Breakfast" && r.status === "delivered"
  ).length;
  const deliveredLunch = periodDeliveries.filter(
    (r) => r.meal === "Lunch" && r.status === "delivered"
  ).length;
  const deliveredDinner = periodDeliveries.filter(
    (r) => r.meal === "Dinner" && r.status === "delivered"
  ).length;
  const deliveredTotal =
    deliveredBreakfast + deliveredLunch + deliveredDinner;

  // 2. Food / Kitchen Expense gate & balances
  const allActiveExps = (finData?.expenses ?? []).filter(
    (e) => e.status === "active"
  );
  const periodExps = allActiveExps.filter((e) =>
    inDateBounds(e.expense_date, from, to)
  );
  const foodExpsPeriod = periodExps.filter(
    (e) =>
      e.account === "food" ||
      (e.account === "profit" && e.category === "Food Material")
  );
  const delExpsPeriod = periodExps.filter((e) => e.account === "delivery");
  const prodExpsPeriod = periodExps.filter(
    (e) =>
      e.account === "product" ||
      (e.account === "profit" && e.category === "Product Material")
  );

  const foodExpsOnCheckDate = allActiveExps.filter(
    (e) =>
      (e.account === "food" ||
        (e.account === "profit" && e.category === "Food Material")) &&
      e.expense_date.slice(0, 10) === checkDate
  );
  const foodNoExpenseMarked = Boolean(
    finData?.dailyFoodChecks?.find((c) => c.check_date === checkDate)?.no_expense
  );
  const foodExpenseDone =
    foodExpsOnCheckDate.length > 0 || foodNoExpenseMarked;

  const eodUnlocked = allMealsUpdated && foodExpenseDone;

  const foodExpensePeriod = round2(
    foodExpsPeriod.reduce((s, e) => s + Number(e.amount), 0)
  );
  const deliveryExpensePeriod = round2(
    delExpsPeriod.reduce((s, e) => s + Number(e.amount), 0)
  );
  const packagingExpensePeriod = round2(
    prodExpsPeriod.reduce((s, e) => s + Number(e.amount), 0)
  );

  const foodSummary = computeAccountSummary(finData, "food", filter);
  const deliverySummary = computeAccountSummary(finData, "delivery", filter);
  const productSummary = computeAccountSummary(finData, "product", filter);

  const foodRemainingOpen = round2(foodSummary.foodOpenBalance);
  const foodRemainingReserve = round2(foodSummary.foodReserveBalance);
  const deliveryRemaining = round2(deliverySummary.balance);
  const packagingRemaining = round2(productSummary.balance);

  // 3. Sales & Conversions (New clients/enquiries + Trial & Package conversions)
  const newEnquiriesPeriod = clientData.clients.filter((c) =>
    inDateBounds(c.created_at, from, to)
  ).length;
  const trialConversionsPeriod = clientData.subs.filter(
    (s) => s.type === "trial" && inDateBounds(s.created_at, from, to)
  ).length;
  const packageConversionsPeriod = clientData.subs.filter(
    (s) => s.type === "package" && inDateBounds(s.created_at, from, to)
  ).length;

  const yestClients = clientData.clients.filter(
    (c) => c.created_at.slice(0, 10) === yesterday
  );
  const yestIds = new Set(yestClients.map((c) => c.id));
  const yesterdayTrialsConverted = clientData.subs.filter(
    (s) =>
      yestIds.has(s.client_id) &&
      s.type === "trial" &&
      inDateBounds(s.created_at, from, to)
  ).length;
  const yesterdayPackagesConverted = clientData.subs.filter(
    (s) =>
      yestIds.has(s.client_id) &&
      s.type === "package" &&
      inDateBounds(s.created_at, from, to)
  ).length;

  // 4. Overall Payment Summary (strictly from Finance fb_finance_allocations, decoupled from Clients payments)
  const allocsInPeriod = (finData?.allocations ?? []).filter(
    (a) =>
      a.status === "active" &&
      a.active &&
      inDateBounds(a.payment_date, from, to)
  );
  const paymentsReceived = round2(
    allocsInPeriod.reduce((s, a) => s + Number(a.paid_amount), 0)
  );
  const paymentFoodBreakdown = round2(
    allocsInPeriod.reduce((s, a) => s + Number(a.food_amount), 0)
  );
  const paymentProfitBreakdown = round2(
    allocsInPeriod.reduce((s, a) => s + Number(a.profit_amount), 0)
  );
  const paymentDeliveryBreakdown = round2(
    allocsInPeriod.reduce((s, a) => s + Number(a.delivery_amount ?? 0), 0)
  );
  const paymentPackagingBreakdown = round2(
    allocsInPeriod.reduce((s, a) => s + Number(a.product_amount), 0)
  );

  // 5. Available Profit Balance (opening + allocated - expenses) & Milestones
  const profSummary = computeAccountSummary(finData, "profit", filter);
  const availableProfit = round2(profSummary.balance);

  let foundProcessing = false;
  const milestones: ProfitMilestoneStage[] = PROFIT_MILESTONES.map((st) => {
    if (availableProfit >= st.target) {
      return {
        stage: st.stage,
        label: `Stage ${st.stage}`,
        target: st.target,
        incrementNote: st.incrementNote,
        status: "completed",
        remaining: 0,
      };
    }
    const status: ProfitMilestoneStage["status"] = !foundProcessing
      ? "processing"
      : "upcoming";
    foundProcessing = true;
    return {
      stage: st.stage,
      label: `Stage ${st.stage}`,
      target: st.target,
      incrementNote: st.incrementNote,
      status,
      remaining: round2(st.target - availableProfit),
    };
  });

  const expTag = isSingleDay ? " Today" : "";
  const foodExpenseText =
    foodExpensePeriod > 0
      ? rupee(foodExpensePeriod)
      : foodNoExpenseMarked
        ? "₹0 (No Expense Today)"
        : "₹0";

  const deliveryLine =
    deliveryExpensePeriod > 0
      ? `• Delivery Expense${expTag}: ${rupee(deliveryExpensePeriod)} | Available Balance: ${rupee(deliveryRemaining)}`
      : `• Delivery Available Balance: ${rupee(deliveryRemaining)}`;

  const packagingLine =
    packagingExpensePeriod > 0
      ? `• Packaging Expense${expTag}: ${rupee(packagingExpensePeriod)} | Available Balance: ${rupee(packagingRemaining)}`
      : `• Packaging Available Balance: ${rupee(packagingRemaining)}`;

  const milestoneLines = milestones.map((m) => {
    if (m.status === "completed") {
      return `• Stage ${m.stage} (${rupee(m.target)}): Completed ✓`;
    }
    if (m.status === "processing") {
      return `• Stage ${m.stage} (${rupee(m.target)} · ${m.incrementNote}): Processing (${rupee(m.remaining)} remaining)`;
    }
    return `• Stage ${m.stage} (${rupee(m.target)} · ${m.incrementNote}): Upcoming`;
  });

  const whatsappText = `*EOD - ${dateLabel}*

*1. Delivered Boxes (${deliveredTotal} Total)*
• Breakfast: ${deliveredBreakfast}
• Lunch: ${deliveredLunch}
• Dinner: ${deliveredDinner}

*2. ${isSingleDay ? "Today's " : ""}Expenses & Available Balances*
• Food Expense${expTag}: ${foodExpenseText} | Available Balance: ${rupee(foodRemainingOpen)} (Open) / ${rupee(foodRemainingReserve)} (Reserve)
${deliveryLine}
${packagingLine}
• Available Profit Amount: ${rupee(availableProfit)}

*3. Sales & Conversions*
• ${dateLabel}: ${newEnquiriesPeriod} New Enquiries/Clients | ${trialConversionsPeriod} Trials | ${packageConversionsPeriod} Packages
• Yesterday (${ddmmyyyy(yesterday)} → Converted ${isSingleDay ? "Today" : "in Period"}): ${yesterdayTrialsConverted} Trials | ${yesterdayPackagesConverted} Packages (of ${yestClients.length} Enquiries/Clients)

*4. Overall Payment Summary*
• Total Payment Received${expTag}: ${rupee(paymentsReceived)}
  - Food Material Cost: ${rupee(paymentFoodBreakdown)}
  - Profit: ${rupee(paymentProfitBreakdown)}
  - Delivery: ${rupee(paymentDeliveryBreakdown)}
  - Packaging: ${rupee(paymentPackagingBreakdown)}

*5. Profit Milestones (Available Profit Amount: ${rupee(availableProfit)})*
${milestoneLines.join("\n")}`;

  return {
    dateLabel,
    checkDate,
    yesterday,
    isSingleDay,
    totalScheduledDeliveries: periodDeliveries.length,
    pendingMealsCount,
    allMealsUpdated,
    foodExpenseDone,
    foodNoExpenseMarked,
    eodUnlocked,
    deliveredBreakfast,
    deliveredLunch,
    deliveredDinner,
    deliveredTotal,
    foodExpensePeriod,
    foodRemainingOpen,
    foodRemainingReserve,
    deliveryExpensePeriod,
    deliveryRemaining,
    packagingExpensePeriod,
    packagingRemaining,
    newEnquiriesPeriod,
    trialConversionsPeriod,
    packageConversionsPeriod,
    yesterdayClientsCount: yestClients.length,
    yesterdayTrialsConverted,
    yesterdayPackagesConverted,
    paymentsReceived,
    paymentFoodBreakdown,
    paymentProfitBreakdown,
    paymentDeliveryBreakdown,
    paymentPackagingBreakdown,
    availableProfit,
    milestones,
    whatsappText,
  };
}
