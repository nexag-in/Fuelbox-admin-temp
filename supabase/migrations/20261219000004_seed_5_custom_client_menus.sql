-- Non-destructive seed for 5 Customized Client Menus (is_customized = true)
-- Clients: Harish, Rujith, Avinash, Kevin, Ganesh Kumar
-- Ensures fb_fixed_menu and fb_client_menus.is_customized exist before upserting.

CREATE TABLE IF NOT EXISTS public.fb_fixed_menu (
  id INT PRIMARY KEY DEFAULT 1,
  menu_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fb_client_menus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL UNIQUE REFERENCES public.clients(id) ON DELETE CASCADE,
  menu_days JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_customized BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.fb_client_menus
  ADD COLUMN IF NOT EXISTS is_customized BOOLEAN NOT NULL DEFAULT false;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fb_fixed_menu, public.fb_client_menus TO anon, authenticated;
GRANT ALL ON public.fb_fixed_menu, public.fb_client_menus TO service_role;

ALTER TABLE public.fb_fixed_menu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fb_client_menus ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_fixed_menu FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE POLICY "open access" ON public.fb_client_menus FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Harish (3 Meals: Breakfast 3-day repeat, Lunch Mon-Sat identical, Dinner 3-day repeat)
INSERT INTO public.fb_client_menus (client_id, menu_days, is_customized, updated_at)
SELECT id, $harish_json${
  "mode": "6day",
  "is_customized": true,
  "days": {
    "Monday": {
      "Breakfast": { "dish": "Black Chana & Oats Breakfast", "items": [{ "name": "Black Chana", "qty": "50g" }, { "name": "Oats", "qty": "50g" }, { "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Fruits", "qty": "100g" }] },
      "Lunch": { "dish": "Rice & Chicken", "items": [{ "name": "Rice", "qty": "150g" }, { "name": "Chicken", "qty": "100g" }, { "name": "Carrot", "qty": "100g" }, { "name": "Watermelon", "qty": "100g" }] },
      "Dinner": { "dish": "Soya Omelette & Chicken", "items": [{ "name": "Soya Omelette", "qty": "Soya 50g, Eggs 2 pcs" }, { "name": "Chicken", "qty": "150g" }, { "name": "Green Gram", "qty": "50g" }, { "name": "Fruits", "qty": "100g" }] }
    },
    "Tuesday": {
      "Breakfast": { "dish": "White Chana & Aval Breakfast", "items": [{ "name": "White Chana", "qty": "50g" }, { "name": "Aval", "qty": "50g" }, { "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Fruits", "qty": "100g" }] },
      "Lunch": { "dish": "Rice & Chicken", "items": [{ "name": "Rice", "qty": "150g" }, { "name": "Chicken", "qty": "100g" }, { "name": "Carrot", "qty": "100g" }, { "name": "Watermelon", "qty": "100g" }] },
      "Dinner": { "dish": "Green Gram Dosa & Chicken", "items": [{ "name": "Green Gram Dosa", "qty": "Green Gram 50g, Eggs 2 pcs, Oats 50g" }, { "name": "Chicken", "qty": "150g" }, { "name": "Kidney Beans", "qty": "50g" }, { "name": "Whole Egg", "qty": "1 pc" }, { "name": "Fruits", "qty": "100g" }] }
    },
    "Wednesday": {
      "Breakfast": { "dish": "Bread Omelette & Green Gram", "items": [{ "name": "Bread Omelette", "qty": "Eggs 2 pcs, Bread 2 pcs" }, { "name": "Green Gram", "qty": "50g" }, { "name": "Dates", "qty": "4 pcs" }, { "name": "Fruits", "qty": "100g" }] },
      "Lunch": { "dish": "Rice & Chicken", "items": [{ "name": "Rice", "qty": "150g" }, { "name": "Chicken", "qty": "100g" }, { "name": "Carrot", "qty": "100g" }, { "name": "Watermelon", "qty": "100g" }] },
      "Dinner": { "dish": "Pancake & Chicken", "items": [{ "name": "Pancake", "qty": "Oats 50g, Banana 1 pc, Eggs 2 pcs" }, { "name": "Chicken", "qty": "150g" }, { "name": "White Chana", "qty": "50g" }, { "name": "Whole Egg", "qty": "1 pc" }, { "name": "Fruits", "qty": "100g" }] }
    },
    "Thursday": {
      "Breakfast": { "dish": "Black Chana & Oats Breakfast", "items": [{ "name": "Black Chana", "qty": "50g" }, { "name": "Oats", "qty": "50g" }, { "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Fruits", "qty": "100g" }] },
      "Lunch": { "dish": "Rice & Chicken", "items": [{ "name": "Rice", "qty": "150g" }, { "name": "Chicken", "qty": "100g" }, { "name": "Carrot", "qty": "100g" }, { "name": "Watermelon", "qty": "100g" }] },
      "Dinner": { "dish": "Soya Omelette & Chicken", "items": [{ "name": "Soya Omelette", "qty": "Soya 50g, Eggs 2 pcs" }, { "name": "Chicken", "qty": "150g" }, { "name": "Green Gram", "qty": "50g" }, { "name": "Fruits", "qty": "100g" }] }
    },
    "Friday": {
      "Breakfast": { "dish": "White Chana & Aval Breakfast", "items": [{ "name": "White Chana", "qty": "50g" }, { "name": "Aval", "qty": "50g" }, { "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Fruits", "qty": "100g" }] },
      "Lunch": { "dish": "Rice & Chicken", "items": [{ "name": "Rice", "qty": "150g" }, { "name": "Chicken", "qty": "100g" }, { "name": "Carrot", "qty": "100g" }, { "name": "Watermelon", "qty": "100g" }] },
      "Dinner": { "dish": "Green Gram Dosa & Chicken", "items": [{ "name": "Green Gram Dosa", "qty": "Green Gram 50g, Eggs 2 pcs, Oats 50g" }, { "name": "Chicken", "qty": "150g" }, { "name": "Kidney Beans", "qty": "50g" }, { "name": "Whole Egg", "qty": "1 pc" }, { "name": "Fruits", "qty": "100g" }] }
    },
    "Saturday": {
      "Breakfast": { "dish": "Bread Omelette & Green Gram", "items": [{ "name": "Bread Omelette", "qty": "Eggs 2 pcs, Bread 2 pcs" }, { "name": "Green Gram", "qty": "50g" }, { "name": "Dates", "qty": "4 pcs" }, { "name": "Fruits", "qty": "100g" }] },
      "Lunch": { "dish": "Rice & Chicken", "items": [{ "name": "Rice", "qty": "150g" }, { "name": "Chicken", "qty": "100g" }, { "name": "Carrot", "qty": "100g" }, { "name": "Watermelon", "qty": "100g" }] },
      "Dinner": { "dish": "Pancake & Chicken", "items": [{ "name": "Pancake", "qty": "Oats 50g, Banana 1 pc, Eggs 2 pcs" }, { "name": "Chicken", "qty": "150g" }, { "name": "White Chana", "qty": "50g" }, { "name": "Whole Egg", "qty": "1 pc" }, { "name": "Fruits", "qty": "100g" }] }
    }
  }
}$harish_json$::jsonb, true, now()
FROM public.clients WHERE LOWER(name) ~ '\mharish\M'
ON CONFLICT (client_id) DO UPDATE SET menu_days = EXCLUDED.menu_days, is_customized = true, updated_at = now();

-- 2. Rujith (Breakfast Only: 3-day repeat Mon->Thu, Tue->Fri, Wed->Sat)
INSERT INTO public.fb_client_menus (client_id, menu_days, is_customized, updated_at)
SELECT id, $rujith_json${
  "mode": "3day",
  "is_customized": true,
  "days": {
    "Monday": {
      "Breakfast": { "dish": "Black Chana & Oats Breakfast", "items": [{ "name": "Black Chana", "qty": "50g" }, { "name": "Oats", "qty": "50g" }, { "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Fruits", "qty": "100g" }] }
    },
    "Tuesday": {
      "Breakfast": { "dish": "White Chana & Aval Breakfast", "items": [{ "name": "White Chana", "qty": "50g" }, { "name": "Aval", "qty": "50g" }, { "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Fruits", "qty": "100g" }] }
    },
    "Wednesday": {
      "Breakfast": { "dish": "Bread Omelette & Green Gram", "items": [{ "name": "Bread Omelette", "qty": "Eggs 2 pcs, Bread 2 pcs" }, { "name": "Green Gram", "qty": "50g" }, { "name": "Dates", "qty": "4 pcs" }, { "name": "Fruits", "qty": "100g" }] }
    }
  }
}$rujith_json$::jsonb, true, now()
FROM public.clients WHERE LOWER(name) ~ '\mrujith\M'
ON CONFLICT (client_id) DO UPDATE SET menu_days = EXCLUDED.menu_days, is_customized = true, updated_at = now();

-- 3. Avinash (Dinner Only: Same for ALL 6 days Mon-Sat)
INSERT INTO public.fb_client_menus (client_id, menu_days, is_customized, updated_at)
SELECT id, $avinash_json${
  "mode": "6day",
  "is_customized": true,
  "days": {
    "Monday": { "Dinner": { "dish": "Chapati, Sweet Potato & Chicken", "items": [{ "name": "Chapati", "qty": "2 pcs" }, { "name": "Sweet Potato", "qty": "100g" }, { "name": "Chicken", "qty": "150g" }, { "name": "Fruits", "qty": "100g" }] } },
    "Tuesday": { "Dinner": { "dish": "Chapati, Sweet Potato & Chicken", "items": [{ "name": "Chapati", "qty": "2 pcs" }, { "name": "Sweet Potato", "qty": "100g" }, { "name": "Chicken", "qty": "150g" }, { "name": "Fruits", "qty": "100g" }] } },
    "Wednesday": { "Dinner": { "dish": "Chapati, Sweet Potato & Chicken", "items": [{ "name": "Chapati", "qty": "2 pcs" }, { "name": "Sweet Potato", "qty": "100g" }, { "name": "Chicken", "qty": "150g" }, { "name": "Fruits", "qty": "100g" }] } },
    "Thursday": { "Dinner": { "dish": "Chapati, Sweet Potato & Chicken", "items": [{ "name": "Chapati", "qty": "2 pcs" }, { "name": "Sweet Potato", "qty": "100g" }, { "name": "Chicken", "qty": "150g" }, { "name": "Fruits", "qty": "100g" }] } },
    "Friday": { "Dinner": { "dish": "Chapati, Sweet Potato & Chicken", "items": [{ "name": "Chapati", "qty": "2 pcs" }, { "name": "Sweet Potato", "qty": "100g" }, { "name": "Chicken", "qty": "150g" }, { "name": "Fruits", "qty": "100g" }] } },
    "Saturday": { "Dinner": { "dish": "Chapati, Sweet Potato & Chicken", "items": [{ "name": "Chapati", "qty": "2 pcs" }, { "name": "Sweet Potato", "qty": "100g" }, { "name": "Chicken", "qty": "150g" }, { "name": "Fruits", "qty": "100g" }] } }
  }
}$avinash_json$::jsonb, true, now()
FROM public.clients WHERE LOWER(name) ~ '\mavinash\M'
ON CONFLICT (client_id) DO UPDATE SET menu_days = EXCLUDED.menu_days, is_customized = true, updated_at = now();

-- 4. Kevin (3 Meals: Breakfast, Lunch, Dinner - 3-day repeat Mon->Thu, Tue->Fri, Wed->Sat)
INSERT INTO public.fb_client_menus (client_id, menu_days, is_customized, updated_at)
SELECT id, $kevin_json${
  "mode": "3day",
  "is_customized": true,
  "days": {
    "Monday": {
      "Breakfast": { "dish": "Black Chana, Oats & Milk", "items": [{ "name": "Black Chana", "qty": "50g" }, { "name": "Oats", "qty": "100g" }, { "name": "Banana", "qty": "1 pc" }, { "name": "Fruits", "qty": "100g" }, { "name": "Milk", "qty": "110g" }] },
      "Lunch": { "dish": "Chicken & Brown Rice", "items": [{ "name": "Chicken", "qty": "100g" }, { "name": "Brown Rice", "qty": "300g" }, { "name": "Veggies", "qty": "200g" }, { "name": "Fruits", "qty": "100g" }] },
      "Dinner": { "dish": "Soya Omelette & Sweet Potato", "items": [{ "name": "Soya Omelette", "qty": "230g" }, { "name": "Sweet Potato", "qty": "100g" }, { "name": "Fruits", "qty": "100g" }] }
    },
    "Tuesday": {
      "Breakfast": { "dish": "White Chana, Aval & Milk", "items": [{ "name": "Whole Egg", "qty": "1 pc" }, { "name": "White Chana", "qty": "50g" }, { "name": "Aval", "qty": "50g" }, { "name": "Fruits", "qty": "100g" }, { "name": "Milk", "qty": "125g" }] },
      "Lunch": { "dish": "Chapati & Paneer", "items": [{ "name": "Whole Egg", "qty": "1 pc" }, { "name": "Chapati", "qty": "3 pcs" }, { "name": "Paneer", "qty": "155g" }, { "name": "Veggies", "qty": "100g" }, { "name": "Fruits", "qty": "100g" }] },
      "Dinner": { "dish": "Green Gram, Oats & Kidney Beans", "items": [{ "name": "Whole Egg", "qty": "1 pc" }, { "name": "Green Gram", "qty": "50g" }, { "name": "Oats", "qty": "50g" }, { "name": "Kidney Beans", "qty": "50g" }, { "name": "Fruits", "qty": "100g" }, { "name": "Milk", "qty": "95g" }] }
    },
    "Wednesday": {
      "Breakfast": { "dish": "Bread, Eggs & Green Gram", "items": [{ "name": "Bread Slice", "qty": "3 pcs" }, { "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Dates", "qty": "3 pcs" }, { "name": "Green Gram", "qty": "50g" }, { "name": "Fruits", "qty": "100g" }] },
      "Lunch": { "dish": "Brown Rice & Soya", "items": [{ "name": "Brown Rice", "qty": "300g" }, { "name": "Soya", "qty": "50g" }, { "name": "Veggies", "qty": "200g" }, { "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Fruits", "qty": "100g" }] },
      "Dinner": { "dish": "Oats, Banana & White Chana", "items": [{ "name": "Whole Egg", "qty": "1 pc" }, { "name": "Oats", "qty": "100g" }, { "name": "Banana", "qty": "1 pc" }, { "name": "White Chana", "qty": "50g" }, { "name": "Fruits", "qty": "100g" }, { "name": "Milk", "qty": "110g" }] }
    }
  }
}$kevin_json$::jsonb, true, now()
FROM public.clients WHERE LOWER(name) ~ '\mkevin\M'
ON CONFLICT (client_id) DO UPDATE SET menu_days = EXCLUDED.menu_days, is_customized = true, updated_at = now();

-- 5. Ganesh Kumar (2 Meals: Lunch & Dinner - 3-day repeat Mon->Thu, Tue->Fri, Wed->Sat)
INSERT INTO public.fb_client_menus (client_id, menu_days, is_customized, updated_at)
SELECT id, $ganesh_json${
  "mode": "3day",
  "is_customized": true,
  "days": {
    "Monday": {
      "Lunch": { "dish": "Chicken & Brown Rice", "items": [{ "name": "Chicken", "qty": "200g" }, { "name": "Brown Rice", "qty": "200g" }, { "name": "Veggies", "qty": "100g" }, { "name": "Fruits", "qty": "100g" }] },
      "Dinner": { "dish": "Soya Omelette & Sweet Potato", "items": [{ "name": "Soya Omelette", "qty": "230g" }, { "name": "Sweet Potato", "qty": "100g" }, { "name": "Fruits", "qty": "100g" }] }
    },
    "Tuesday": {
      "Lunch": { "dish": "Chapati & Paneer", "items": [{ "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Chapati", "qty": "3 pcs" }, { "name": "Paneer", "qty": "195g" }, { "name": "Veggies", "qty": "200g" }, { "name": "Fruits", "qty": "100g" }] },
      "Dinner": { "dish": "Green Gram, Oats & Kidney Beans", "items": [{ "name": "Whole Egg", "qty": "1 pc" }, { "name": "Green Gram", "qty": "50g" }, { "name": "Oats", "qty": "50g" }, { "name": "Kidney Beans", "qty": "50g" }, { "name": "Fruits", "qty": "100g" }, { "name": "Milk", "qty": "100g" }] }
    },
    "Wednesday": {
      "Lunch": { "dish": "Brown Rice & Soya", "items": [{ "name": "Brown Rice", "qty": "300g" }, { "name": "Soya", "qty": "50g" }, { "name": "Veggies", "qty": "200g" }, { "name": "Whole Egg", "qty": "2 pcs" }, { "name": "Fruits", "qty": "100g" }] },
      "Dinner": { "dish": "Oats, Banana & White Chana", "items": [{ "name": "Whole Egg", "qty": "1 pc" }, { "name": "Oats", "qty": "100g" }, { "name": "Banana", "qty": "1 pc" }, { "name": "White Chana", "qty": "50g" }, { "name": "Fruits", "qty": "100g" }, { "name": "Milk", "qty": "250g" }] }
    }
  }
}$ganesh_json$::jsonb, true, now()
FROM public.clients WHERE LOWER(name) ~ '\mganesh\s*kumar\M' OR LOWER(TRIM(name)) = 'ganesh'
ON CONFLICT (client_id) DO UPDATE SET menu_days = EXCLUDED.menu_days, is_customized = true, updated_at = now();
