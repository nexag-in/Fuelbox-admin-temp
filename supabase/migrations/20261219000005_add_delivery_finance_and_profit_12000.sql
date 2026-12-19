-- Non-destructive migration: Add Delivery Finance account + Seed ₹12,000 Profit entry.
-- Preserves all existing tables, allocations, expenses, and opening balances.

ALTER TABLE public.fb_allocation_settings
  ADD COLUMN IF NOT EXISTS delivery_per_box NUMERIC(12,2) NOT NULL DEFAULT 8;

ALTER TABLE public.fb_finance_allocations
  ADD COLUMN IF NOT EXISTS delivery_amount NUMERIC(12,2) NOT NULL DEFAULT 0;

-- Allow 'delivery' account in fb_opening_balances and fb_finance_expenses
DO $$
DECLARE
  cname TEXT;
BEGIN
  FOR cname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'fb_opening_balances'
      AND con.contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE public.fb_opening_balances DROP CONSTRAINT %I', cname);
  END LOOP;

  ALTER TABLE public.fb_opening_balances
    ADD CONSTRAINT fb_opening_balances_account_check
    CHECK (account IN ('product', 'profit', 'food', 'delivery'));
END $$;

INSERT INTO public.fb_opening_balances (account, amount)
VALUES ('delivery', 0)
ON CONFLICT (account) DO NOTHING;

DO $$
DECLARE
  cname TEXT;
BEGIN
  FOR cname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'fb_finance_expenses'
      AND con.contype = 'c'
  LOOP
    EXECUTE format('ALTER TABLE public.fb_finance_expenses DROP CONSTRAINT %I', cname);
  END LOOP;

  ALTER TABLE public.fb_finance_expenses
    ADD CONSTRAINT fb_finance_expenses_account_check
    CHECK (account IN ('product', 'profit', 'food', 'delivery'));
END $$;

-- Idempotently add ₹12,000 Profit balance entry (never duplicates if run twice)
INSERT INTO public.fb_finance_allocations (
  txn_id, client_id, subscription_id, payment_id,
  client_name, client_code, client_phone, kind, boxes,
  paid_amount, product_amount, delivery_amount, profit_amount,
  food_amount, food_open_amount, food_reserve_amount,
  payment_date, method, notes, status, removed_reason, active
)
SELECT
  'PRF-BAL-12000', NULL, NULL, NULL,
  'Profit Balance Entry', '', '', 'balance', 0,
  0, 0, 0, 12000,
  0, 0, 0,
  '2026-12-19', 'Adjustment', 'Added ₹12,000 to Profit balance', 'active', NULL, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.fb_finance_allocations WHERE txn_id = 'PRF-BAL-12000'
);
