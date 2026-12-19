CREATE TABLE public.meal_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.subscriptions(id),
  log_date date NOT NULL,
  meal_type text NOT NULL CHECK (meal_type IN ('breakfast','lunch','dinner')),
  status text NOT NULL DEFAULT 'skipped' CHECK (status IN ('delivered','skipped','rejected','scheduled')),
  action_type text CHECK (action_type IN ('skip','reject')),
  is_carry_forward boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX meal_logs_sub_idx ON public.meal_logs(subscription_id, log_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meal_logs TO anon, authenticated;
GRANT ALL ON public.meal_logs TO service_role;
ALTER TABLE public.meal_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "open access" ON public.meal_logs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);