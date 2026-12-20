-- Non-destructive migration for Daily Food Expense check ("No Expense Today / Nothing Bought") to unlock EOD.
CREATE TABLE IF NOT EXISTS public.fb_daily_food_checks (
  check_date DATE PRIMARY KEY,
  no_expense BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fb_daily_food_checks TO anon, authenticated;
GRANT ALL ON public.fb_daily_food_checks TO service_role;

ALTER TABLE public.fb_daily_food_checks ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_daily_food_checks FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
