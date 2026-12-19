-- Non-destructive migration to add Vegetarian / Non-Vegetarian / Eggetarian diet preference on clients.
-- All existing clients default to 'non_vegetarian'.

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS diet_type TEXT NOT NULL DEFAULT 'non_vegetarian'
  CHECK (diet_type IN ('vegetarian', 'non_vegetarian', 'eggetarian'));
