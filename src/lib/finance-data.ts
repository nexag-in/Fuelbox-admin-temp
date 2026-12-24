import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { inDateBounds, type FinAccount } from "./finance-utils";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export const FINANCE_SETUP_SQL = `-- Non-destructive migration for FuelBox Client Finance modules
CREATE TABLE IF NOT EXISTS public.fb_allocation_settings (
  id INT PRIMARY KEY DEFAULT 1,
  product_per_box NUMERIC(12,2) NOT NULL DEFAULT 20,
  delivery_per_box NUMERIC(12,2) NOT NULL DEFAULT 8,
  profit_per_box NUMERIC(12,2) NOT NULL DEFAULT 100,
  food_open_pct NUMERIC(5,2) NOT NULL DEFAULT 70,
  food_reserve_pct NUMERIC(5,2) NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.fb_allocation_settings (id, product_per_box, delivery_per_box, profit_per_box, food_open_pct, food_reserve_pct)
VALUES (1, 20, 8, 100, 70, 30) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.fb_opening_balances (
  account TEXT PRIMARY KEY CHECK (account IN ('product', 'profit', 'food', 'delivery')),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.fb_opening_balances (account, amount) VALUES ('product', 0), ('profit', 0), ('food', 0), ('delivery', 0)
ON CONFLICT (account) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.fb_finance_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  txn_id TEXT NOT NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL DEFAULT '',
  client_code TEXT NOT NULL DEFAULT '',
  client_phone TEXT NOT NULL DEFAULT '',
  kind VARCHAR(20) NOT NULL DEFAULT 'package',
  boxes INT NOT NULL DEFAULT 0,
  paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  product_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  delivery_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  profit_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  food_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  food_open_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  food_reserve_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  method TEXT NOT NULL DEFAULT 'UPI',
  notes TEXT NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  removed_reason TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fb_finance_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  txn_id TEXT NOT NULL,
  account TEXT NOT NULL CHECK (account IN ('product', 'profit', 'food', 'delivery')),
  uses_reserve BOOLEAN NOT NULL DEFAULT false,
  category TEXT NOT NULL,
  party TEXT NOT NULL DEFAULT '',
  item_name TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  quantity NUMERIC(12,3),
  unit TEXT NOT NULL DEFAULT '',
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT NOT NULL DEFAULT '',
  bill_path TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  removed_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fb_manual_income (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('receivable', 'received')),
  party TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  expected_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  received_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT NOT NULL DEFAULT '',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  removed_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.fb_allocation_settings, public.fb_opening_balances,
  public.fb_finance_allocations, public.fb_finance_expenses, public.fb_manual_income
TO anon, authenticated;

ALTER TABLE public.fb_allocation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_opening_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_finance_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_finance_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_manual_income ENABLE ROW LEVEL SECURITY;

CREATE POLICY "open access" ON public.fb_allocation_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "open access" ON public.fb_opening_balances FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "open access" ON public.fb_finance_allocations FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "open access" ON public.fb_finance_expenses FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "open access" ON public.fb_manual_income FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);`;

export type AllocationSettings = {
  id: number;
  product_per_box: number;
  delivery_per_box?: number;
  profit_per_box: number;
  food_open_pct: number;
  food_reserve_pct: number;
  updated_at: string;
};

export type OpeningBalanceRow = {
  account: FinAccount;
  amount: number;
  updated_at: string;
};

export type FinanceAllocationRow = {
  id: string;
  txn_id: string;
  client_id: string | null;
  subscription_id: string | null;
  payment_id: string | null;
  client_name: string;
  client_code: string;
  client_phone: string;
  kind: "trial" | "package" | "balance";
  boxes: number;
  paid_amount: number;
  product_amount: number;
  delivery_amount?: number;
  profit_amount: number;
  food_amount: number;
  food_open_amount: number;
  food_reserve_amount: number;
  payment_date: string;
  method: string;
  notes: string;
  status: "active" | "removed";
  removed_reason: string | null;
  active: boolean;
  created_at: string;
};

export type FinanceExpenseRow = {
  id: string;
  txn_id: string;
  account: FinAccount;
  uses_reserve: boolean;
  category: string;
  party: string;
  item_name: string;
  description: string;
  quantity: number | null;
  unit: string;
  amount: number;
  expense_date: string;
  notes: string;
  bill_path: string | null;
  status: "active" | "removed";
  removed_reason: string | null;
  created_at: string;
};

export type ManualIncomeRow = {
  id: string;
  kind: "receivable" | "received";
  party: string;
  description: string;
  expected_amount: number;
  received_amount: number;
  entry_date: string;
  notes: string;
  status: "active" | "removed";
  removed_reason: string | null;
  created_at: string;
};

export type AccountSummary = {
  opening: number;
  allocated: number;
  expenses: number;
  purchases: number;
  balance: number;
  foodOpenAllocated: number;
  foodReserveAllocated: number;
  foodOpenExpenses: number;
  foodReserveExpenses: number;
  foodOpenBalance: number;
  foodReserveBalance: number;
};

export type DailyFoodCheckRow = {
  check_date: string;
  no_expense: boolean;
  updated_at: string;
};

export type FinanceData = {
  needsSchemaSetup: boolean;
  settings: AllocationSettings;
  openingBalances: Record<FinAccount, number>;
  allocations: FinanceAllocationRow[];
  expenses: FinanceExpenseRow[];
  manualIncome: ManualIncomeRow[];
  dailyFoodChecks?: DailyFoodCheckRow[];
};

const FALLBACK_KEY = "tfbc_finance_fallback_v1";
const FOOD_CHECK_FALLBACK_KEY = "tfbc_daily_food_checks_fallback_v1";

function readFoodCheckFallback(): DailyFoodCheckRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FOOD_CHECK_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as DailyFoodCheckRow[]) : [];
  } catch {
    return [];
  }
}

function writeFoodCheckFallback(rows: DailyFoodCheckRow[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FOOD_CHECK_FALLBACK_KEY, JSON.stringify(rows));
  } catch {
    // ignore storage errors
  }
}

function defaultFallbackState(): Omit<FinanceData, "needsSchemaSetup"> {
  return {
    settings: {
      id: 1,
      product_per_box: 20,
      delivery_per_box: 8,
      profit_per_box: 100,
      food_open_pct: 70,
      food_reserve_pct: 30,
      updated_at: new Date().toISOString(),
    },
    openingBalances: { product: 0, profit: 0, food: 0, delivery: 0 },
    allocations: [],
    expenses: [],
    manualIncome: [],
  };
}

function readFallback(): Omit<FinanceData, "needsSchemaSetup"> {
  if (typeof window === "undefined") return defaultFallbackState();
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (!raw) return defaultFallbackState();
    const parsed = JSON.parse(raw);
    return {
      ...defaultFallbackState(),
      ...parsed,
    };
  } catch {
    return defaultFallbackState();
  }
}

function writeFallback(next: Omit<FinanceData, "needsSchemaSetup">) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function isMissingColumnError(err: unknown, colName: string): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  const msg = (e.message ?? "").toLowerCase();
  return (
    (e.code === "42703" || e.code === "PGRST204") &&
    msg.includes(colName.toLowerCase())
  );
}

function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string; status?: number };
  const msg = (e.message ?? "").toLowerCase();
  return (
    e.code === "PGRST205" ||
    e.code === "42P01" ||
    e.status === 404 ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

export const financeKeys = {
  all: ["finance-all"] as const,
};

function makeTxn(prefix: string) {
  const d = new Date();
  const ymd = `${d.getFullYear().toString().slice(-2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${ymd}-${rand}`;
}

export async function fetchFinanceData(): Promise<FinanceData> {
  const [setRes, obRes, alRes, exRes, incRes] = await Promise.all([
    db.from("fb_allocation_settings").select("*").eq("id", 1).maybeSingle(),
    db.from("fb_opening_balances").select("*"),
    db
      .from("fb_finance_allocations")
      .select("*")
      .order("payment_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5000),
    db
      .from("fb_finance_expenses")
      .select("*")
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5000),
    db
      .from("fb_manual_income")
      .select("*")
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5000),
  ]);

  const missing = [setRes, obRes, alRes, exRes, incRes].some(
    (r) => r.error && isMissingTableError(r.error)
  );
  if (missing) {
    return {
      needsSchemaSetup: true,
      ...readFallback(),
      dailyFoodChecks: readFoodCheckFallback(),
    };
  }
  for (const r of [setRes, obRes, alRes, exRes, incRes]) {
    if (r.error) throw r.error;
  }

  const chkRes = await db
    .from("fb_daily_food_checks")
    .select("*")
    .order("check_date", { ascending: false })
    .limit(1000);
  const dailyFoodChecks: DailyFoodCheckRow[] =
    chkRes.error && isMissingTableError(chkRes.error)
      ? readFoodCheckFallback()
      : ((chkRes.data ?? []) as DailyFoodCheckRow[]).map((c) => ({
          check_date: String(c.check_date).slice(0, 10),
          no_expense: Boolean(c.no_expense),
          updated_at: c.updated_at ?? new Date().toISOString(),
        }));

  const ob: Record<FinAccount, number> = {
    product: 0,
    profit: 0,
    food: 0,
    delivery: 0,
  };
  for (const row of (obRes.data ?? []) as OpeningBalanceRow[]) {
    ob[row.account] = Number(row.amount || 0);
  }

  const sRow = setRes.data;
  const settings: AllocationSettings = sRow
    ? {
        id: Number(sRow.id ?? 1),
        product_per_box: Number(sRow.product_per_box ?? 20),
        delivery_per_box: Number(sRow.delivery_per_box ?? 8),
        profit_per_box: Number(sRow.profit_per_box ?? 100),
        food_open_pct: Number(sRow.food_open_pct ?? 70),
        food_reserve_pct: Number(sRow.food_reserve_pct ?? 30),
        updated_at: sRow.updated_at ?? new Date().toISOString(),
      }
    : defaultFallbackState().settings;

  const allocations: FinanceAllocationRow[] = (alRes.data ?? []).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (a: any) => ({
      ...a,
      boxes: Number(a.boxes ?? 0),
      paid_amount: Number(a.paid_amount ?? 0),
      product_amount: Number(a.product_amount ?? 0),
      delivery_amount: Number(a.delivery_amount ?? 0),
      profit_amount: Number(a.profit_amount ?? 0),
      food_amount: Number(a.food_amount ?? 0),
      food_open_amount: Number(a.food_open_amount ?? 0),
      food_reserve_amount: Number(a.food_reserve_amount ?? 0),
    })
  );

  const expenses: FinanceExpenseRow[] = (exRes.data ?? []).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (e: any) => ({
      ...e,
      quantity: e.quantity == null ? null : Number(e.quantity),
      amount: Number(e.amount ?? 0),
      uses_reserve: Boolean(e.uses_reserve),
    })
  );

  const manualIncome: ManualIncomeRow[] = (incRes.data ?? []).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (m: any) => ({
      ...m,
      expected_amount: Number(m.expected_amount ?? 0),
      received_amount: Number(m.received_amount ?? 0),
    })
  );

  return {
    needsSchemaSetup: false,
    settings,
    openingBalances: ob,
    allocations,
    expenses,
    manualIncome,
    dailyFoodChecks,
  };
}

export async function setFoodNoExpenseForDate(
  date: string,
  noExpense: boolean,
  useFallback: boolean
): Promise<void> {
  const now = new Date().toISOString();
  const upsertFallback = () => {
    const existing = readFoodCheckFallback().filter((r) => r.check_date !== date);
    writeFoodCheckFallback([
      { check_date: date, no_expense: noExpense, updated_at: now },
      ...existing,
    ]);
  };
  if (useFallback) {
    upsertFallback();
    return;
  }
  const { error } = await db
    .from("fb_daily_food_checks")
    .upsert(
      { check_date: date, no_expense: noExpense, updated_at: now },
      { onConflict: "check_date" }
    );
  if (error) {
    if (isMissingTableError(error)) {
      upsertFallback();
      return;
    }
    throw error;
  }
}

export function useFinanceData() {
  return useQuery({
    queryKey: financeKeys.all,
    queryFn: fetchFinanceData,
  });
}

export function useInvalidateFinance() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: financeKeys.all });
    qc.invalidateQueries({ queryKey: ["all"] });
  };
}

export function useRealtimeFinanceSync(enabled = true) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const ch = supabase
      .channel(`tfbc-fin-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fb_finance_allocations" },
        () => qc.invalidateQueries({ queryKey: financeKeys.all })
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fb_finance_expenses" },
        () => qc.invalidateQueries({ queryKey: financeKeys.all })
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fb_opening_balances" },
        () => qc.invalidateQueries({ queryKey: financeKeys.all })
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fb_manual_income" },
        () => qc.invalidateQueries({ queryKey: financeKeys.all })
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fb_daily_food_checks" },
        () => qc.invalidateQueries({ queryKey: financeKeys.all })
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc, enabled]);
}

function allocationAmountForAccount(
  a: FinanceAllocationRow,
  account: FinAccount
): number {
  if (account === "product") return Number(a.product_amount ?? 0);
  if (account === "profit") return Number(a.profit_amount ?? 0);
  if (account === "delivery") return Number(a.delivery_amount ?? 0);
  return Number(a.food_amount ?? 0);
}

export function computeAccountSummary(
  data: FinanceData | undefined,
  account: FinAccount,
  range?: { from?: string | null | undefined; to?: string | null | undefined }
): AccountSummary {
  if (!data) {
    return {
      opening: 0,
      allocated: 0,
      expenses: 0,
      purchases: 0,
      balance: 0,
      foodOpenAllocated: 0,
      foodReserveAllocated: 0,
      foodOpenExpenses: 0,
      foodReserveExpenses: 0,
      foodOpenBalance: 0,
      foodReserveBalance: 0,
    };
  }
  const baseOpening = Number(data.openingBalances[account] ?? 0);
  const activeAllocs = data.allocations.filter((a) => a.status === "active" && a.active);
  const activeExps = data.expenses.filter(
    (e) => e.status === "active" && e.account === account
  );

  const from = range?.from ?? null;
  const to = range?.to ?? null;
  const hasRange = Boolean(from || to);

  const priorAllocated = hasRange && from
    ? activeAllocs
        .filter((a) => a.payment_date.slice(0, 10) < from)
        .reduce((s, a) => s + allocationAmountForAccount(a, account), 0)
    : 0;
  const priorExpenses = hasRange && from
    ? activeExps
        .filter((e) => e.expense_date.slice(0, 10) < from)
        .reduce((s, e) => s + Number(e.amount), 0)
    : 0;

  const periodAllocs = hasRange
    ? activeAllocs.filter((a) => inDateBounds(a.payment_date, from, to))
    : activeAllocs;
  const periodExps = hasRange
    ? activeExps.filter((e) => inDateBounds(e.expense_date, from, to))
    : activeExps;

  const opening = baseOpening + priorAllocated - priorExpenses;
  const allocated = periodAllocs.reduce(
    (s, a) => s + allocationAmountForAccount(a, account),
    0
  );
  const expenses = periodExps.reduce((s, e) => s + Number(e.amount), 0);
  const purchases = periodExps.length;
  const balance = opening + allocated - expenses;

  const foodAllocs = periodAllocs;
  const priorFoodOpenAlloc = hasRange && from
    ? activeAllocs
        .filter((a) => a.payment_date.slice(0, 10) < from)
        .reduce((s, a) => s + Number(a.food_open_amount || 0), 0)
    : 0;
  const priorFoodReserveAlloc = hasRange && from
    ? activeAllocs
        .filter((a) => a.payment_date.slice(0, 10) < from)
        .reduce((s, a) => s + Number(a.food_reserve_amount || 0), 0)
    : 0;

  const foodOpenAllocated = foodAllocs.reduce(
    (s, a) => s + Number(a.food_open_amount || 0),
    0
  );
  const foodReserveAllocated = foodAllocs.reduce(
    (s, a) => s + Number(a.food_reserve_amount || 0),
    0
  );
  const foodExpsAll = data.expenses.filter(
    (e) => e.status === "active" && e.account === "food"
  );
  const priorFoodOpenExp = hasRange && from
    ? foodExpsAll
        .filter((e) => !e.uses_reserve && e.expense_date.slice(0, 10) < from)
        .reduce((s, e) => s + Number(e.amount), 0)
    : 0;
  const priorFoodReserveExp = hasRange && from
    ? foodExpsAll
        .filter((e) => e.uses_reserve && e.expense_date.slice(0, 10) < from)
        .reduce((s, e) => s + Number(e.amount), 0)
    : 0;
  const periodFoodExps = hasRange
    ? foodExpsAll.filter((e) => inDateBounds(e.expense_date, from, to))
    : foodExpsAll;

  const foodOpenExpenses = periodFoodExps
    .filter((e) => !e.uses_reserve)
    .reduce((s, e) => s + Number(e.amount), 0);
  const foodReserveExpenses = periodFoodExps
    .filter((e) => e.uses_reserve)
    .reduce((s, e) => s + Number(e.amount), 0);

  return {
    opening,
    allocated,
    expenses,
    purchases,
    balance,
    foodOpenAllocated,
    foodReserveAllocated,
    foodOpenExpenses,
    foodReserveExpenses,
    foodOpenBalance:
      baseOpening +
      priorFoodOpenAlloc -
      priorFoodOpenExp +
      foodOpenAllocated -
      foodOpenExpenses,
    foodReserveBalance:
      priorFoodReserveAlloc -
      priorFoodReserveExp +
      foodReserveAllocated -
      foodReserveExpenses,
  };
}

export type SaveAllocationInput = {
  clientId: string;
  clientName: string;
  clientCode: string;
  clientPhone: string;
  subscriptionId?: string | null;
  paymentId?: string | null;
  kind: "trial" | "package" | "balance";
  boxes: number;
  paidAmount: number;
  productAmount: number;
  deliveryAmount?: number;
  profitAmount: number;
  foodOpenAmount: number;
  foodReserveAmount: number;
  paymentDate: string;
  method: string;
  notes: string;
  txnIdOverride?: string;
};

export async function saveManualAllocation(
  input: SaveAllocationInput,
  useFallback: boolean
): Promise<FinanceAllocationRow> {
  const foodAmount = Number(input.foodOpenAmount) + Number(input.foodReserveAmount);
  const payload = {
    txn_id: input.txnIdOverride || makeTxn("PAY"),
    client_id: input.clientId || null,
    subscription_id: input.subscriptionId ?? null,
    payment_id: input.paymentId ?? null,
    client_name: input.clientName,
    client_code: input.clientCode,
    client_phone: input.clientPhone,
    kind: input.kind,
    boxes: Math.max(0, Math.round(Number(input.boxes) || 0)),
    paid_amount: Number(input.paidAmount),
    product_amount: Number(input.productAmount),
    delivery_amount: Number(input.deliveryAmount ?? 0),
    profit_amount: Number(input.profitAmount),
    food_amount: foodAmount,
    food_open_amount: Number(input.foodOpenAmount),
    food_reserve_amount: Number(input.foodReserveAmount),
    payment_date: input.paymentDate,
    method: input.method,
    notes: input.notes,
    status: "active" as const,
    removed_reason: null,
    active: true,
  };

  if (useFallback) {
    const fb = readFallback();
    const row: FinanceAllocationRow = {
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      ...payload,
    };
    fb.allocations = [row, ...fb.allocations];
    writeFallback(fb);
    return row;
  }

  let { data, error } = await db
    .from("fb_finance_allocations")
    .insert(payload)
    .select()
    .single();
  if (error && isMissingColumnError(error, "delivery_amount")) {
    const { delivery_amount: _omit, ...withoutDelivery } = payload;
    const retry = await db
      .from("fb_finance_allocations")
      .insert(withoutDelivery)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }
  if (error) throw error;
  return {
    ...(data as FinanceAllocationRow),
    delivery_amount: Number((data as FinanceAllocationRow).delivery_amount ?? 0),
  };
}

export async function updateManualAllocation(
  id: string,
  patch: {
    paid_amount: number;
    product_amount: number;
    delivery_amount?: number;
    profit_amount: number;
    food_open_amount: number;
    food_reserve_amount: number;
    payment_date: string;
    method: string;
    notes: string;
  },
  useFallback: boolean
) {
  const food_amount =
    Number(patch.food_open_amount) + Number(patch.food_reserve_amount);
  const next = {
    ...patch,
    delivery_amount: Number(patch.delivery_amount ?? 0),
    food_amount,
  };
  if (useFallback) {
    const fb = readFallback();
    fb.allocations = fb.allocations.map((a) =>
      a.id === id ? { ...a, ...next } : a
    );
    writeFallback(fb);
    return;
  }
  let { error } = await db
    .from("fb_finance_allocations")
    .update(next)
    .eq("id", id);
  if (error && isMissingColumnError(error, "delivery_amount")) {
    const { delivery_amount: _omit, ...withoutDelivery } = next;
    const retry = await db
      .from("fb_finance_allocations")
      .update(withoutDelivery)
      .eq("id", id);
    error = retry.error;
  }
  if (error) throw error;
}

export async function removeManualAllocation(
  id: string,
  reason: string,
  useFallback: boolean
) {
  if (useFallback) {
    const fb = readFallback();
    fb.allocations = fb.allocations.map((a) =>
      a.id === id
        ? { ...a, status: "removed", active: false, removed_reason: reason }
        : a
    );
    writeFallback(fb);
    return;
  }
  const { error } = await db
    .from("fb_finance_allocations")
    .update({ status: "removed", active: false, removed_reason: reason })
    .eq("id", id);
  if (error) throw error;
}

export type AddExpenseInput = {
  account: FinAccount;
  uses_reserve?: boolean;
  category: string;
  party: string;
  item_name: string;
  description: string;
  quantity: number | null;
  unit: string;
  amount: number;
  expense_date: string;
  notes: string;
  bill_path?: string | null;
  txnIdOverride?: string;
};

export async function addFinanceExpense(
  input: AddExpenseInput,
  useFallback: boolean
): Promise<FinanceExpenseRow> {
  const prefix =
    input.account === "product"
      ? "PRD"
      : input.account === "profit"
        ? "PRF"
        : input.account === "delivery"
          ? "DLV"
          : "FOD";
  const payload = {
    txn_id: input.txnIdOverride || makeTxn(prefix),
    account: input.account,
    uses_reserve: Boolean(input.uses_reserve),
    category: input.category,
    party: input.party,
    item_name: input.item_name,
    description: input.description,
    quantity: input.quantity,
    unit: input.unit,
    amount: Number(input.amount),
    expense_date: input.expense_date,
    notes: input.notes,
    bill_path: input.bill_path ?? null,
    status: "active" as const,
    removed_reason: null,
  };
  if (useFallback) {
    const fb = readFallback();
    const row: FinanceExpenseRow = {
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      ...payload,
    };
    fb.expenses = [row, ...fb.expenses];
    writeFallback(fb);
    return row;
  }
  const { data, error } = await db
    .from("fb_finance_expenses")
    .insert(payload)
    .select()
    .single();
  if (error) throw error;
  return data as FinanceExpenseRow;
}

export async function updateFinanceExpense(
  id: string,
  patch: Partial<AddExpenseInput>,
  useFallback: boolean
) {
  if (useFallback) {
    const fb = readFallback();
    fb.expenses = fb.expenses.map((e) =>
      e.id === id ? { ...e, ...patch } : e
    );
    writeFallback(fb);
    return;
  }
  const { error } = await db
    .from("fb_finance_expenses")
    .update(patch)
    .eq("id", id);
  if (error) throw error;
}

export async function removeFinanceExpense(
  id: string,
  reason: string,
  useFallback: boolean
) {
  if (useFallback) {
    const fb = readFallback();
    fb.expenses = fb.expenses.map((e) =>
      e.id === id ? { ...e, status: "removed", removed_reason: reason } : e
    );
    writeFallback(fb);
    return;
  }
  const { error } = await db
    .from("fb_finance_expenses")
    .update({ status: "removed", removed_reason: reason })
    .eq("id", id);
  if (error) throw error;
}

export async function setOpeningBalance(
  account: FinAccount,
  amount: number,
  useFallback: boolean
) {
  if (useFallback) {
    const fb = readFallback();
    fb.openingBalances[account] = Number(amount);
    writeFallback(fb);
    return;
  }
  const { error } = await db
    .from("fb_opening_balances")
    .upsert(
      { account, amount: Number(amount), updated_at: new Date().toISOString() },
      { onConflict: "account" }
    );
  if (error) throw error;
}

export async function addManualIncome(
  input: {
    kind: "receivable" | "received";
    party: string;
    description: string;
    expected_amount: number;
    received_amount: number;
    entry_date: string;
    notes: string;
  },
  useFallback: boolean
) {
  if (useFallback) {
    const fb = readFallback();
    const row: ManualIncomeRow = {
      id: crypto.randomUUID(),
      ...input,
      status: "active",
      removed_reason: null,
      created_at: new Date().toISOString(),
    };
    fb.manualIncome = [row, ...fb.manualIncome];
    writeFallback(fb);
    return row;
  }
  const { data, error } = await db
    .from("fb_manual_income")
    .insert({ ...input, status: "active" })
    .select()
    .single();
  if (error) throw error;
  return data as ManualIncomeRow;
}

export async function updateManualIncome(
  id: string,
  patch: Partial<{
    kind: "receivable" | "received";
    party: string;
    description: string;
    expected_amount: number;
    received_amount: number;
    entry_date: string;
    notes: string;
  }>,
  useFallback: boolean
) {
  if (useFallback) {
    const fb = readFallback();
    fb.manualIncome = fb.manualIncome.map((m) =>
      m.id === id ? { ...m, ...patch } : m
    );
    writeFallback(fb);
    return;
  }
  const { error } = await db
    .from("fb_manual_income")
    .update(patch)
    .eq("id", id);
  if (error) throw error;
}

export async function removeManualIncome(
  id: string,
  reason: string,
  useFallback: boolean
) {
  if (useFallback) {
    const fb = readFallback();
    fb.manualIncome = fb.manualIncome.map((m) =>
      m.id === id ? { ...m, status: "removed", removed_reason: reason } : m
    );
    writeFallback(fb);
    return;
  }
  const { error } = await db
    .from("fb_manual_income")
    .update({ status: "removed", removed_reason: reason })
    .eq("id", id);
  if (error) throw error;
}

export async function updateAllocationSettings(
  patch: {
    product_per_box: number;
    profit_per_box: number;
    food_open_pct: number;
    food_reserve_pct: number;
  },
  useFallback: boolean
) {
  if (useFallback) {
    const fb = readFallback();
    fb.settings = {
      ...fb.settings,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    writeFallback(fb);
    return;
  }
  const { error } = await db
    .from("fb_allocation_settings")
    .upsert({
      id: 1,
      ...patch,
      updated_at: new Date().toISOString(),
    });
  if (error) throw error;
}

export const PROFIT_12K_TXN_ID = "PRF-BAL-12000";
const PROFIT_12K_STORAGE_KEY = "tfbc_profit_12k_seeded_v1";

function isProfit12kMarked(mode: "db" | "fb"): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(PROFIT_12K_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { db?: boolean; fb?: boolean };
    return Boolean(parsed[mode]);
  } catch {
    return false;
  }
}

function markProfit12kSeeded(mode: "db" | "fb") {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(PROFIT_12K_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as { db?: boolean; fb?: boolean }) : {};
    window.localStorage.setItem(
      PROFIT_12K_STORAGE_KEY,
      JSON.stringify({ ...parsed, [mode]: true })
    );
  } catch {
    // ignore storage errors
  }
}

export async function ensureProfit12kEntry(
  fin: FinanceData,
  useFallback: boolean
): Promise<boolean> {
  if (fin.allocations.some((a) => a.txn_id === PROFIT_12K_TXN_ID)) {
    return false;
  }
  await saveManualAllocation(
    {
      txnIdOverride: PROFIT_12K_TXN_ID,
      clientId: "",
      clientName: "Profit Balance Entry",
      clientCode: "",
      clientPhone: "",
      subscriptionId: null,
      paymentId: null,
      kind: "balance",
      boxes: 0,
      paidAmount: 0,
      productAmount: 0,
      deliveryAmount: 0,
      profitAmount: 12000,
      foodOpenAmount: 0,
      foodReserveAmount: 0,
      paymentDate: "2026-12-19",
      method: "Adjustment",
      notes: "Added ₹12,000 to Profit balance",
    },
    useFallback
  );
  return true;
}

/**
 * Idempotently seeds the ₹12,000 Profit entry once per storage mode so Profit Management
 * immediately shows ₹12,000 and never duplicates or resurrects if manually edited/removed.
 */
export function useSeedProfit12kOnce() {
  const qc = useQueryClient();
  const { data: fin } = useFinanceData();
  const busyRef = useRef(false);

  useEffect(() => {
    if (!fin || busyRef.current) return;
    const useFallback = Boolean(fin.needsSchemaSetup);
    const mode: "db" | "fb" = useFallback ? "fb" : "db";
    if (isProfit12kMarked(mode)) return;

    busyRef.current = true;
    (async () => {
      try {
        const created = await ensureProfit12kEntry(fin, useFallback);
        markProfit12kSeeded(mode);
        if (created) {
          await qc.invalidateQueries({ queryKey: financeKeys.all });
        }
      } catch {
        // retry on next mount if transient error
      } finally {
        busyRef.current = false;
      }
    })();
  }, [fin, qc]);
}

export const FOOD_NEG_FIX_TXN_ID = "PRF-FIX-FOOD-NEG";
const NEG_RECONCILE_STORAGE_KEY = "tfbc_neg_balances_reconciled_v1";

const round2Fin = (n: number) => Math.round(n * 100) / 100;

export type FoodFundingDecision =
  | { kind: "direct_food" }
  | { kind: "needs_profit_confirm"; fromFood70: number; fromProfit: number }
  | { kind: "blocked"; message: string };

export function evaluateFoodExpenseFunding(params: {
  amount: number;
  foodOpenBalance: number;
  profitBalance: number;
}): FoodFundingDecision {
  const amt = round2Fin(params.amount);
  const avail70 = Math.max(0, round2Fin(params.foodOpenBalance));
  const availProfit = Math.max(0, round2Fin(params.profitBalance));

  if (amt <= 0) {
    return { kind: "blocked", message: "Enter a valid amount" };
  }
  if (amt <= avail70 + 0.001) {
    return { kind: "direct_food" };
  }
  const shortfall = round2Fin(amt - avail70);
  if (availProfit + 0.001 < shortfall) {
    return { kind: "blocked", message: "Insufficient amount to add this expense." };
  }
  return {
    kind: "needs_profit_confirm",
    fromFood70: avail70,
    fromProfit: shortfall,
  };
}

export async function addFoodExpenseWithProfitFallback(params: {
  fin: FinanceData;
  input: Omit<AddExpenseInput, "account">;
  allowProfitFallback: boolean;
  useFallback: boolean;
}): Promise<{ splitToProfit: number; paidFromFood: number }> {
  const { fin, input, allowProfitFallback, useFallback } = params;
  const foodSum = computeAccountSummary(fin, "food");
  const profitSum = computeAccountSummary(fin, "profit");

  if (input.uses_reserve) {
    if (input.amount > Math.max(0, foodSum.foodReserveBalance) + 0.001) {
      throw new Error("Insufficient amount to add this expense.");
    }
    await addFinanceExpense({ ...input, account: "food" }, useFallback);
    return { splitToProfit: 0, paidFromFood: input.amount };
  }

  const plan = evaluateFoodExpenseFunding({
    amount: input.amount,
    foodOpenBalance: foodSum.foodOpenBalance,
    profitBalance: profitSum.balance,
  });

  if (plan.kind === "blocked") {
    throw new Error(plan.message);
  }

  if (plan.kind === "direct_food") {
    await addFinanceExpense({ ...input, account: "food" }, useFallback);
    return { splitToProfit: 0, paidFromFood: input.amount };
  }

  if (!allowProfitFallback) {
    throw new Error("Insufficient amount to add this expense.");
  }

  const noteTag = `[70% Food: ${plan.fromFood70}, 30% Profit: ${plan.fromProfit}]`;
  const mergedNotes = [input.notes, noteTag].filter(Boolean).join(" · ");

  if (plan.fromFood70 > 0) {
    await addFinanceExpense(
      {
        ...input,
        account: "food",
        amount: plan.fromFood70,
        notes: mergedNotes,
      },
      useFallback
    );
  }

  const foodDesc = [input.category, input.item_name, input.description]
    .filter(Boolean)
    .join(" · ");
  await addFinanceExpense(
    {
      ...input,
      account: "profit",
      uses_reserve: false,
      category: "Food Material",
      item_name: foodDesc || "Food Material",
      description: input.description || input.category,
      amount: plan.fromProfit,
      notes: mergedNotes,
    },
    useFallback
  );

  return { splitToProfit: plan.fromProfit, paidFromFood: plan.fromFood70 };
}

/**
 * One-time automatic settlement of any pre-existing negative Food or Product balances:
 * - Negative Food balance resets to ₹0 and deducts that exact deficit from Profit.
 * - Negative Product balance resets cleanly to ₹0.
 */
export async function reconcileNegativeBalancesOnce(
  fin: FinanceData,
  useFallback: boolean
): Promise<boolean> {
  let changed = false;

  const foodSum = computeAccountSummary(fin, "food");
  const rawFoodMin = Math.min(foodSum.foodOpenBalance, foodSum.balance);
  if (
    rawFoodMin < -0.001 &&
    !fin.expenses.some((e) => e.txn_id === FOOD_NEG_FIX_TXN_ID)
  ) {
    const deficit = round2Fin(-rawFoodMin);
    await setOpeningBalance(
      "food",
      round2Fin(Number(fin.openingBalances.food ?? 0) + deficit),
      useFallback
    );
    await addFinanceExpense(
      {
        txnIdOverride: FOOD_NEG_FIX_TXN_ID,
        account: "profit",
        uses_reserve: false,
        category: "Food Material",
        party: "",
        item_name: "Negative Food Balance Settlement",
        description: "One-time settlement of negative Food Material balance",
        quantity: null,
        unit: "",
        amount: deficit,
        expense_date: new Date().toISOString().slice(0, 10),
        notes: "One-time settlement from 30% Profit so Food Material starts at ₹0",
      },
      useFallback
    );
    changed = true;
  }

  const prodSum = computeAccountSummary(fin, "product");
  if (prodSum.balance < -0.001) {
    const prodDeficit = round2Fin(-prodSum.balance);
    await setOpeningBalance(
      "product",
      round2Fin(Number(fin.openingBalances.product ?? 0) + prodDeficit),
      useFallback
    );
    changed = true;
  }

  return changed;
}

export function useReconcileNegativeBalancesOnce() {
  const qc = useQueryClient();
  const { data: fin } = useFinanceData();
  const busyRef = useRef(false);

  useEffect(() => {
    if (!fin || busyRef.current) return;
    const useFallback = Boolean(fin.needsSchemaSetup);
    const mode: "db" | "fb" = useFallback ? "fb" : "db";
    try {
      const raw = window.localStorage.getItem(NEG_RECONCILE_STORAGE_KEY);
      if (raw && (JSON.parse(raw) as { db?: boolean; fb?: boolean })[mode]) {
        const prodBal = computeAccountSummary(fin, "product").balance;
        const foodOpen = computeAccountSummary(fin, "food").foodOpenBalance;
        if (prodBal >= 0 && foodOpen >= 0) return;
      }
    } catch {
      // continue check
    }

    const foodSum = computeAccountSummary(fin, "food");
    const prodSum = computeAccountSummary(fin, "product");
    if (foodSum.foodOpenBalance >= 0 && foodSum.balance >= 0 && prodSum.balance >= 0) {
      return;
    }

    busyRef.current = true;
    (async () => {
      try {
        const changed = await reconcileNegativeBalancesOnce(fin, useFallback);
        try {
          const raw = window.localStorage.getItem(NEG_RECONCILE_STORAGE_KEY);
          const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
          window.localStorage.setItem(
            NEG_RECONCILE_STORAGE_KEY,
            JSON.stringify({ ...parsed, [mode]: true })
          );
        } catch {
          // ignore
        }
        if (changed) {
          await qc.invalidateQueries({ queryKey: financeKeys.all });
        }
      } catch {
        // retry on next mount if transient error
      } finally {
        busyRef.current = false;
      }
    })();
  }, [fin, qc]);
}
