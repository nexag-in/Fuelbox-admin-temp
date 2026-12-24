import { clientStatus, subStatus, type AllData } from "./data";
import { todayISO, type MealName } from "./schedule";

export type FinAccount = "product" | "profit" | "food" | "delivery";

export const ACCOUNT_LABEL: Record<FinAccount, string> = {
  product: "Product Material",
  profit: "Profit",
  food: "Food Material",
  delivery: "Delivery",
};

export const DELIVERY_CATEGORIES = ["Petrol", "Service"] as const;

export function formatExpenseDetails(e: {
  party?: string | null;
  item_name?: string | null;
  description?: string | null;
  quantity?: number | null;
  unit?: string | null;
}): string {
  const text = [e.item_name, e.description, e.party]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(" · ");
  const qty =
    e.quantity != null
      ? `${e.quantity}${e.unit ? ` ${e.unit}` : ""}`
      : "";
  if (text && qty) return `${qty} · ${text}`;
  return text || qty || "—";
}

export const PAYMENT_METHODS = [
  "UPI",
  "Cash",
  "Bank Transfer",
  "Card",
  "Cheque",
] as const;

export const PROFIT_CATEGORIES = [
  "Food Material",
  "Product Material",
  "Salary",
  "Shop Rent",
  "₹5 Lakh EMI",
  "Business Upgrade",
  "Canzo Development",
  "Other Expenses",
] as const;

export function isProfitLinkedExpenseFor(
  e: { account: FinAccount; category: string },
  targetAccount: "food" | "product"
): boolean {
  return (
    e.account === "profit" &&
    (targetAccount === "food"
      ? e.category === "Food Material"
      : e.category === "Product Material")
  );
}

export const FOOD_CATEGORIES = [
  "Chicken",
  "Paneer",
  "Fruits",
  "Vegetables",
  "Eggs",
  "Chapathi",
  "Others",
] as const;

const inrFmt = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export const rupee = (n: number | string | null | undefined) =>
  inrFmt.format(Number(n ?? 0));

export function ddmmyyyy(d: string | Date | null | undefined) {
  if (!d) return "";
  const s = typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10);
  const [y, m, day] = s.split("-");
  return `${day}-${m}-${y}`;
}

export type RangeKey =
  | "all"
  | "today"
  | "yesterday"
  | "week"
  | "month"
  | "custom";

export function rangeDates(
  key: RangeKey,
  from?: string,
  to?: string
): [string | null, string | null] {
  const t = new Date();
  const iso = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  if (key === "today") return [iso(t), iso(t)];
  if (key === "yesterday") {
    const y = new Date(t);
    y.setDate(t.getDate() - 1);
    return [iso(y), iso(y)];
  }
  if (key === "week") {
    const s = new Date(t);
    s.setDate(t.getDate() - ((t.getDay() + 6) % 7));
    return [iso(s), iso(t)];
  }
  if (key === "month")
    return [iso(new Date(t.getFullYear(), t.getMonth(), 1)), iso(t)];
  if (key === "custom") return [from || null, to || null];
  return [null, null];
}

export type FinanceFilterMode = "all" | "today" | "day" | "month" | "range";

export type FinanceDateFilter = {
  mode: FinanceFilterMode;
  from: string | null;
  to: string | null;
};

export function createFinanceDateFilter(
  mode: FinanceFilterMode = "all",
  today = todayISO()
): FinanceDateFilter {
  if (mode === "all") return { mode: "all", from: null, to: null };
  if (mode === "today" || mode === "day") return { mode, from: today, to: today };
  const [y = 2026, m = 1, d = 1] = today.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const iso = (x: Date) =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  if (mode === "month") {
    return {
      mode: "month",
      from: iso(new Date(dt.getFullYear(), dt.getMonth(), 1)),
      to: iso(new Date(dt.getFullYear(), dt.getMonth() + 1, 0)),
    };
  }
  return {
    mode: "range",
    from: iso(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - 6)),
    to: today,
  };
}

export function inDateBounds(
  date: string,
  from: string | null | undefined,
  to: string | null | undefined
): boolean {
  const d = date.slice(0, 10);
  return (!from || d >= from) && (!to || d <= to);
}

export function inRange(date: string, r: [string | null, string | null]) {
  return inDateBounds(date, r[0], r[1]);
}

export function paymentStatus(total: number, received: number) {
  if (received <= 0) return "Pending";
  if (total - received <= 0) return "Fully Paid";
  return "Partially Paid";
}

export function totalBoxes(days: number, mealCount: number) {
  return days * mealCount;
}

/** Collect ALL currently active meal slots across all non-converted active subscriptions for a client. */
export function activeClientMealNames(
  data: AllData,
  clientId: string,
  on = todayISO()
): MealName[] {
  const activeSubs = data.subs.filter(
    (s) =>
      s.client_id === clientId &&
      s.status !== "converted" &&
      subStatus(s, on) === "active"
  );
  const subs = activeSubs.length
    ? activeSubs
    : data.subs.filter(
        (s) => s.client_id === clientId && s.status !== "converted"
      );
  const set = new Set<MealName>();
  for (const s of subs) {
    for (const m of s.meals) set.add(m.meal);
  }
  return (["Breakfast", "Lunch", "Dinner"] as MealName[]).filter((m) =>
    set.has(m)
  );
}

/** Strict filter matching the existing Clients Dashboard: only clients currently Active (excluding paused/inactive, expired/ended, completed, or not-yet-started upcoming). */
export function getActiveClients(data: AllData, on = todayISO()) {
  return data.clients.filter((c) => {
    const st = clientStatus(data, c.id, on);
    return st === "active" || st === "skipped";
  });
}
