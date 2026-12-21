-- Non-destructive menu reset (Fresh Start):
-- Clears ONLY client menu assignments and resets the default Fixed 3-Day Menu to empty.
-- Preserves all clients, subscriptions, meal slots, Veg/Non-Veg diet types, Finance, and Delivery logs.

DELETE FROM public.fb_client_menus;

INSERT INTO public.fb_fixed_menu (id, menu_data, updated_at)
VALUES (
  1,
  '{
    "Monday": {
      "Breakfast": { "dish": "", "items": [] },
      "Lunch": { "dish": "", "items": [] },
      "Dinner": { "dish": "", "items": [] }
    },
    "Tuesday": {
      "Breakfast": { "dish": "", "items": [] },
      "Lunch": { "dish": "", "items": [] },
      "Dinner": { "dish": "", "items": [] }
    },
    "Wednesday": {
      "Breakfast": { "dish": "", "items": [] },
      "Lunch": { "dish": "", "items": [] },
      "Dinner": { "dish": "", "items": [] }
    }
  }'::jsonb,
  now()
)
ON CONFLICT (id) DO UPDATE
SET menu_data = EXCLUDED.menu_data,
    updated_at = now();
