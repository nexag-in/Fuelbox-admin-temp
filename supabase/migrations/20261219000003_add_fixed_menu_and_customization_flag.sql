-- Non-destructive migration for Editable Fixed 3-Day Master Menu and Selective Client Sync flag.
-- Preserves all existing tables and data.

CREATE TABLE IF NOT EXISTS public.fb_fixed_menu (
  id INT PRIMARY KEY DEFAULT 1,
  menu_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fb_client_menus
  ADD COLUMN IF NOT EXISTS is_customized BOOLEAN NOT NULL DEFAULT false;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fb_fixed_menu TO anon, authenticated;
GRANT ALL ON public.fb_fixed_menu TO service_role;

ALTER TABLE public.fb_fixed_menu ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_fixed_menu FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
