import { clientStatus, subStatus, type AllData } from "./data";
import { todayISO, type MealName } from "./schedule";

export type FinAccount = "product" | "profit" | "food";

export const ACCOUNT_LABEL: Record<FinAccount, string> = {
  product: "Product Material",
  profit: "Profit",
  food: "Food Material",
};

export const PAYMENT_METHODS = [
  "UPI",
  "Cash",
  "Bank Transfer",
  "Card",
  "Cheque",
] as const;

export const PROFIT_CATEGORIES = [
  "Salary",
  "Shop Rent",
  "₹5 Lakh EMI",
  "Business Upgrade",
  "Canzo Development",
  "Other Expenses",
] as const;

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

export function inRange(date: string, r: [string | null, string | null]) {
  const d = date.slice(0, 10);
  return (!r[0] || d >= r[0]) && (!r[1] || d <= r[1]);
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
