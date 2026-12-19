-- Non-destructive migration for Step 5 Custom Meal Plan / Menu Assignment
-- Preserves all existing tables and data.

CREATE TABLE IF NOT EXISTS public.fb_client_menus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL UNIQUE REFERENCES public.clients(id) ON DELETE CASCADE,
  menu_days JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fb_client_menus TO anon, authenticated;
GRANT ALL ON public.fb_client_menus TO service_role;

ALTER TABLE public.fb_client_menus ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_client_menus FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
