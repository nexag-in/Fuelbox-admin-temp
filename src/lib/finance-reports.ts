import type { Col, SheetDef } from "./finance-excel";
import type {
  AccountSummary,
  FinanceAllocationRow,
  FinanceExpenseRow,
} from "./finance-data";
import { ACCOUNT_LABEL, type FinAccount } from "./finance-utils";
import type { AllData } from "./data";

export const allocAmount = (a: FinanceAllocationRow, acc: FinAccount) =>
  Number(
    acc === "product"
      ? a.product_amount
      : acc === "profit"
        ? a.profit_amount
        : a.food_amount
  );

export function ledger(
  account: FinAccount,
  opening: number,
  allocs: FinanceAllocationRow[],
  expenses: FinanceExpenseRow[]
) {
  const items = [
    ...allocs
      .filter((a) => a.active && a.status === "active" && allocAmount(a, account) > 0)
      .map((a) => ({
        date: a.payment_date,
        txn_id: a.txn_id,
        type: "Allocation received",
        details: `${a.client_name}${a.boxes ? ` · ${a.boxes} boxes` : ""}`,
        credit: allocAmount(a, account),
        debit: 0,
      })),
    ...expenses
      .filter((e) => e.status === "active" && e.account === account)
      .map((e) => ({
        date: e.expense_date,
        txn_id: e.txn_id,
        type: `Expense – ${e.category}`,
        details: [e.party, e.item_name, e.description]
          .filter(Boolean)
          .join(" · "),
        credit: 0,
        debit: Number(e.amount),
      })),
  ].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1));
  let bal = opening;
  return items.map((i) => {
    bal += i.credit - i.debit;
    return { ...i, balance: bal };
  });
}

const ledgerCols: Col[] = [
  { header: "Date", key: "date", type: "date" },
  { header: "Transaction ID", key: "txn_id", width: 18 },
  { header: "Type", key: "type", width: 28 },
  { header: "Details", key: "details", width: 36 },
  { header: "Amount Received", key: "credit", type: "money", width: 18 },
  { header: "Expense", key: "debit", type: "money", width: 16 },
  { header: "Running Balance", key: "balance", type: "money", width: 18 },
];

const allocCols = (acc: FinAccount): Col[] => [
  { header: "Date", key: "payment_date", type: "date" },
  { header: "Transaction ID", key: "txn_id", width: 18 },
  { header: "Client Name", key: "client_name", width: 24 },
  { header: "Boxes", key: "boxes", type: "number" },
  ...(acc === "food"
    ? [
        { header: "Food 70% Open", key: "food_open_amount", type: "money" as const, width: 16 },
        { header: "Food 30% Reserve", key: "food_reserve_amount", type: "money" as const, width: 18 },
      ]
    : []),
  { header: "Amount", key: "amount", type: "money", width: 16 },
];

const expCols = (acc: FinAccount): Col[] => [
  { header: "Date", key: "expense_date", type: "date" },
  { header: "Transaction ID", key: "txn_id", width: 18 },
  { header: "Category", key: "category", width: 20 },
  {
    header: acc === "profit" ? "Paid To" : "Supplier / Company",
    key: "party",
    width: 26,
  },
  {
    header: acc === "profit" ? "Expense Name" : "Product / Item",
    key: "item_name",
    width: 24,
  },
  { header: "Description", key: "description", width: 28 },
  { header: "Quantity", key: "quantity", type: "number" },
  { header: "Unit", key: "unit" },
  { header: "Amount", key: "amount", type: "money", width: 16 },
  { header: "Notes", key: "notes", width: 28 },
];

export function summaryItems(s: AccountSummary, account: FinAccount) {
  const base = [
    { label: "Opening Balance", value: Number(s.opening) },
    {
      label:
        account === "profit"
          ? "Total Profit Allocated"
          : "Total Amount Received",
      value: Number(s.allocated),
    },
    { label: "Total Expenses", value: Number(s.expenses) },
    { label: "Closing / Available Balance", value: Number(s.balance) },
    {
      label: "Number of Expense Entries",
      value: Number(s.purchases),
      money: false,
    },
  ];
  if (account === "food") {
    base.push(
      { label: "Food 70% Open Allocated", value: Number(s.foodOpenAllocated) },
      { label: "Food 30% Reserve Allocated", value: Number(s.foodReserveAllocated) },
      { label: "Food 70% Open Balance", value: Number(s.foodOpenBalance) },
      { label: "Food 30% Reserve Balance", value: Number(s.foodReserveBalance) }
    );
  }
  return base;
}

export function accountWorkbook(
  account: FinAccount,
  s: AccountSummary,
  allocs: FinanceAllocationRow[],
  expenses: FinanceExpenseRow[]
): SheetDef[] {
  const label = ACCOUNT_LABEL[account];
  const active = expenses.filter(
    (e) => e.status === "active" && e.account === account
  );
  const allocRows = allocs
    .filter((a) => a.active && a.status === "active")
    .map((a) => ({
      ...a,
      amount: allocAmount(a, account),
    }))
    .filter((a) => a.amount > 0);
  const byCat = (cats: string[]) =>
    active.filter((e) => cats.includes(e.category));

  const sheets: SheetDef[] = [
    {
      name: `${label} Summary`,
      kind: "summary",
      title: `THE FUEL BOX – ${label} Summary`,
      items: summaryItems(s, account),
    },
    {
      name:
        account === "profit" ? "Profit Allocations" : "Incoming Allocations",
      kind: "table",
      columns: allocCols(account),
      rows: allocRows,
      totals: true,
    },
  ];

  if (account === "product") {
    sheets.push({
      name: "Supplier Purchase History",
      kind: "table",
      columns: expCols(account),
      rows: active,
      totals: true,
    });
  } else if (account === "profit") {
    sheets.push(
      {
        name: "Profit Expenses",
        kind: "table",
        columns: expCols(account),
        rows: active,
        totals: true,
      },
      {
        name: "Salary Report",
        kind: "table",
        columns: expCols(account),
        rows: byCat(["Salary"]),
        totals: true,
      },
      {
        name: "Rent and EMI Report",
        kind: "table",
        columns: expCols(account),
        rows: byCat(["Shop Rent", "₹5 Lakh EMI"]),
        totals: true,
      },
      {
        name: "Business Upgrade Expenses",
        kind: "table",
        columns: expCols(account),
        rows: byCat(["Business Upgrade"]),
        totals: true,
      },
      {
        name: "Canzo Development",
        kind: "table",
        columns: expCols(account),
        rows: byCat(["Canzo Development"]),
        totals: true,
      },
      {
        name: "Other Profit Expenses",
        kind: "table",
        columns: expCols(account),
        rows: byCat(["Other Expenses"]),
        totals: true,
      }
    );
  } else {
    for (const [cat, name] of [
      ["Chicken", "Chicken Purchases"],
      ["Paneer", "Paneer Purchases"],
      ["Fruits", "Fruits Purchases"],
      ["Vegetables", "Vegetable Purchases"],
      ["Eggs", "Egg Purchases"],
      ["Chapathi", "Chapathi Purchases"],
      ["Others", "Other Expenses"],
    ] as const) {
      sheets.push({
        name,
        kind: "table",
        columns: expCols(account),
        rows: byCat([cat]),
        totals: true,
      });
    }
  }

  sheets.push({
    name: "Complete Transaction History",
    kind: "table",
    columns: ledgerCols,
    rows: ledger(account, Number(s.opening), allocs, expenses),
    totals: false,
  });
  return sheets;
}

export const paymentCols: Col[] = [
  { header: "Transaction ID", key: "txn_id", width: 18 },
  { header: "Date", key: "payment_date", type: "date" },
  { header: "Client Name", key: "client_name", width: 24 },
  { header: "Phone", key: "client_phone", width: 14 },
  { header: "Payment Type", key: "kind" },
  { header: "Method", key: "method" },
  { header: "Paid Amount", key: "paid_amount", type: "money", width: 18 },
  { header: "Product Material", key: "product_amount", type: "money", width: 18 },
  { header: "Profit", key: "profit_amount", type: "money", width: 16 },
  { header: "Food 70% Open", key: "food_open_amount", type: "money", width: 16 },
  { header: "Food 30% Reserve", key: "food_reserve_amount", type: "money", width: 18 },
  { header: "Food Total", key: "food_amount", type: "money", width: 16 },
  { header: "Status", key: "statusLabel" },
  { header: "Notes", key: "notes", width: 28 },
];

export function paymentRows(allocs: FinanceAllocationRow[]) {
  return allocs.map((a) => ({
    ...a,
    kind: a.kind.charAt(0).toUpperCase() + a.kind.slice(1),
    paid_amount: a.status === "active" ? a.paid_amount : 0,
    product_amount: a.status === "active" ? a.product_amount : 0,
    profit_amount: a.status === "active" ? a.profit_amount : 0,
    food_open_amount: a.status === "active" ? a.food_open_amount : 0,
    food_reserve_amount: a.status === "active" ? a.food_reserve_amount : 0,
    food_amount: a.status === "active" ? a.food_amount : 0,
    statusLabel:
      a.status === "active"
        ? "Active"
        : `Removed: ${a.removed_reason ?? ""}`,
  }));
}

export const clientPlanCols: Col[] = [
  { header: "Code", key: "code", width: 12 },
  { header: "Client Name", key: "name", width: 24 },
  { header: "Phone", key: "phone", width: 14 },
  { header: "Plan Type", key: "type" },
  { header: "Meals", key: "mealsText", width: 24 },
  { header: "Days", key: "duration_days", type: "number" },
  { header: "Start Date", key: "start_date", type: "date" },
  { header: "End Date", key: "end_date", type: "date" },
  { header: "Package Amount", key: "total_amount", type: "money", width: 18 },
  { header: "Paid Amount", key: "paid_amount", type: "money", width: 16 },
  { header: "Balance", key: "balance_amount", type: "money", width: 16 },
];

export function clientPlanRows(data: AllData) {
  return data.subs.map((s) => {
    const c = data.clients.find((x) => x.id === s.client_id);
    const p = data.payments.find((x) => x.subscription_id === s.id);
    return {
      code: c?.code ?? "",
      name: c?.name ?? "",
      phone: c?.phone ?? "",
      type: s.type === "trial" ? "Trial" : "Package",
      mealsText: s.meals.map((m) => m.meal).join(" + "),
      duration_days: s.duration_days,
      start_date: s.start_date,
      end_date: s.end_date,
      total_amount: p?.total_amount ?? 0,
      paid_amount: p?.paid_amount ?? 0,
      balance_amount: p?.balance_amount ?? 0,
    };
  });
}
