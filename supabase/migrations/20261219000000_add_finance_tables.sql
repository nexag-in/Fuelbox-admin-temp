-- Non-destructive migration for FuelBox Client Finance & Kitchen modules.
-- Preserves all existing tables (clients, subscriptions, skip_dates, payments, payment_entries, meal_logs, audit_log).

CREATE TABLE IF NOT EXISTS public.fb_allocation_settings (
  id INT PRIMARY KEY DEFAULT 1,
  product_per_box NUMERIC(12,2) NOT NULL DEFAULT 20,
  profit_per_box NUMERIC(12,2) NOT NULL DEFAULT 100,
  food_open_pct NUMERIC(5,2) NOT NULL DEFAULT 70,
  food_reserve_pct NUMERIC(5,2) NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.fb_allocation_settings (id, product_per_box, profit_per_box, food_open_pct, food_reserve_pct)
VALUES (1, 20, 100, 70, 30)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.fb_opening_balances (
  account TEXT PRIMARY KEY CHECK (account IN ('product', 'profit', 'food')),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.fb_opening_balances (account, amount) VALUES
  ('product', 0),
  ('profit', 0),
  ('food', 0)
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
  account TEXT NOT NULL CHECK (account IN ('product', 'profit', 'food')),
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
  public.fb_allocation_settings,
  public.fb_opening_balances,
  public.fb_finance_allocations,
  public.fb_finance_expenses,
  public.fb_manual_income
TO anon, authenticated;

GRANT ALL ON
  public.fb_allocation_settings,
  public.fb_opening_balances,
  public.fb_finance_allocations,
  public.fb_finance_expenses,
  public.fb_manual_income
TO service_role;

ALTER TABLE public.fb_allocation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_opening_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_finance_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_finance_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_manual_income ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_allocation_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_opening_balances FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_finance_allocations FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_finance_expenses FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_manual_income FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
