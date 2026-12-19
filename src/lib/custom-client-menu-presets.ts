import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  clientMenuKeys,
  saveClientMenu,
  useClientMenus,
  type ClientMenuSchedule,
  type MealMenuSlotEntry,
} from "./client-menus";
import { allDataQuery, type AllData } from "./data";
import type { MealName } from "./schedule";

export type CustomClientPresetKey =
  | "harish"
  | "rujith"
  | "avinash"
  | "kevin"
  | "ganesh_kumar";

export type CustomClientPreset = {
  key: CustomClientPresetKey;
  label: string;
  meals: MealName[];
  schedule: ClientMenuSchedule;
};

const rujithMonBreakfast: MealMenuSlotEntry = {
  dish: "Black Chana & Oats Breakfast",
  items: [
    { name: "Black Chana", qty: "50g" },
    { name: "Oats", qty: "50g" },
    { name: "Whole Egg", qty: "2 pcs" },
    { name: "Fruits", qty: "100g" },
  ],
};

const rujithTueBreakfast: MealMenuSlotEntry = {
  dish: "White Chana & Aval Breakfast",
  items: [
    { name: "White Chana", qty: "50g" },
    { name: "Aval", qty: "50g" },
    { name: "Whole Egg", qty: "2 pcs" },
    { name: "Fruits", qty: "100g" },
  ],
};

const rujithWedBreakfast: MealMenuSlotEntry = {
  dish: "Bread Omelette & Green Gram",
  items: [
    { name: "Bread Omelette", qty: "Eggs 2 pcs, Bread 2 pcs" },
    { name: "Green Gram", qty: "50g" },
    { name: "Dates", qty: "4 pcs" },
    { name: "Fruits", qty: "100g" },
  ],
};

const harishLunchAllDays: MealMenuSlotEntry = {
  dish: "Rice & Chicken",
  items: [
    { name: "Rice", qty: "150g" },
    { name: "Chicken", qty: "100g" },
    { name: "Carrot", qty: "100g" },
    { name: "Watermelon", qty: "100g" },
  ],
};

const harishMonDinner: MealMenuSlotEntry = {
  dish: "Soya Omelette & Chicken",
  items: [
    { name: "Soya Omelette", qty: "Soya 50g, Eggs 2 pcs" },
    { name: "Chicken", qty: "150g" },
    { name: "Green Gram", qty: "50g" },
    { name: "Fruits", qty: "100g" },
  ],
};

const harishTueDinner: MealMenuSlotEntry = {
  dish: "Green Gram Dosa & Chicken",
  items: [
    { name: "Green Gram Dosa", qty: "Green Gram 50g, Eggs 2 pcs, Oats 50g" },
    { name: "Chicken", qty: "150g" },
    { name: "Kidney Beans", qty: "50g" },
    { name: "Whole Egg", qty: "1 pc" },
    { name: "Fruits", qty: "100g" },
  ],
};

const harishWedDinner: MealMenuSlotEntry = {
  dish: "Pancake & Chicken",
  items: [
    { name: "Pancake", qty: "Oats 50g, Banana 1 pc, Eggs 2 pcs" },
    { name: "Chicken", qty: "150g" },
    { name: "White Chana", qty: "50g" },
    { name: "Whole Egg", qty: "1 pc" },
    { name: "Fruits", qty: "100g" },
  ],
};

const avinashDinnerAllDays: MealMenuSlotEntry = {
  dish: "Chapati, Sweet Potato & Chicken",
  items: [
    { name: "Chapati", qty: "2 pcs" },
    { name: "Sweet Potato", qty: "100g" },
    { name: "Chicken", qty: "150g" },
    { name: "Fruits", qty: "100g" },
  ],
};

function cloneSlot(slot: MealMenuSlotEntry): MealMenuSlotEntry {
  return {
    dish: slot.dish,
    items: slot.items.map((i) => ({ ...i })),
    ...(slot.notes ? { notes: slot.notes } : {}),
  };
}

export const PRESET_CUSTOM_CLIENT_MENUS: CustomClientPreset[] = [
  {
    key: "harish",
    label: "Harish",
    meals: ["Breakfast", "Lunch", "Dinner"],
    schedule: {
      mode: "6day",
      is_customized: true,
      days: {
        Monday: {
          Breakfast: cloneSlot(rujithMonBreakfast),
          Lunch: cloneSlot(harishLunchAllDays),
          Dinner: cloneSlot(harishMonDinner),
        },
        Tuesday: {
          Breakfast: cloneSlot(rujithTueBreakfast),
          Lunch: cloneSlot(harishLunchAllDays),
          Dinner: cloneSlot(harishTueDinner),
        },
        Wednesday: {
          Breakfast: cloneSlot(rujithWedBreakfast),
          Lunch: cloneSlot(harishLunchAllDays),
          Dinner: cloneSlot(harishWedDinner),
        },
        Thursday: {
          Breakfast: cloneSlot(rujithMonBreakfast),
          Lunch: cloneSlot(harishLunchAllDays),
          Dinner: cloneSlot(harishMonDinner),
        },
        Friday: {
          Breakfast: cloneSlot(rujithTueBreakfast),
          Lunch: cloneSlot(harishLunchAllDays),
          Dinner: cloneSlot(harishTueDinner),
        },
        Saturday: {
          Breakfast: cloneSlot(rujithWedBreakfast),
          Lunch: cloneSlot(harishLunchAllDays),
          Dinner: cloneSlot(harishWedDinner),
        },
      },
    },
  },
  {
    key: "rujith",
    label: "Rujith",
    meals: ["Breakfast"],
    schedule: {
      mode: "3day",
      is_customized: true,
      days: {
        Monday: { Breakfast: cloneSlot(rujithMonBreakfast) },
        Tuesday: { Breakfast: cloneSlot(rujithTueBreakfast) },
        Wednesday: { Breakfast: cloneSlot(rujithWedBreakfast) },
      },
    },
  },
  {
    key: "avinash",
    label: "Avinash",
    meals: ["Dinner"],
    schedule: {
      mode: "6day",
      is_customized: true,
      days: {
        Monday: { Dinner: cloneSlot(avinashDinnerAllDays) },
        Tuesday: { Dinner: cloneSlot(avinashDinnerAllDays) },
        Wednesday: { Dinner: cloneSlot(avinashDinnerAllDays) },
        Thursday: { Dinner: cloneSlot(avinashDinnerAllDays) },
        Friday: { Dinner: cloneSlot(avinashDinnerAllDays) },
        Saturday: { Dinner: cloneSlot(avinashDinnerAllDays) },
      },
    },
  },
  {
    key: "kevin",
    label: "Kevin",
    meals: ["Breakfast", "Lunch", "Dinner"],
    schedule: {
      mode: "3day",
      is_customized: true,
      days: {
        Monday: {
          Breakfast: {
            dish: "Black Chana, Oats & Milk",
            items: [
              { name: "Black Chana", qty: "50g" },
              { name: "Oats", qty: "100g" },
              { name: "Banana", qty: "1 pc" },
              { name: "Fruits", qty: "100g" },
              { name: "Milk", qty: "110g" },
            ],
          },
          Lunch: {
            dish: "Chicken & Brown Rice",
            items: [
              { name: "Chicken", qty: "100g" },
              { name: "Brown Rice", qty: "300g" },
              { name: "Veggies", qty: "200g" },
              { name: "Fruits", qty: "100g" },
            ],
          },
          Dinner: {
            dish: "Soya Omelette & Sweet Potato",
            items: [
              { name: "Soya Omelette", qty: "230g" },
              { name: "Sweet Potato", qty: "100g" },
              { name: "Fruits", qty: "100g" },
            ],
          },
        },
        Tuesday: {
          Breakfast: {
            dish: "White Chana, Aval & Milk",
            items: [
              { name: "Whole Egg", qty: "1 pc" },
              { name: "White Chana", qty: "50g" },
              { name: "Aval", qty: "50g" },
              { name: "Fruits", qty: "100g" },
              { name: "Milk", qty: "125g" },
            ],
          },
          Lunch: {
            dish: "Chapati & Paneer",
            items: [
              { name: "Whole Egg", qty: "1 pc" },
              { name: "Chapati", qty: "3 pcs" },
              { name: "Paneer", qty: "155g" },
              { name: "Veggies", qty: "100g" },
              { name: "Fruits", qty: "100g" },
            ],
          },
          Dinner: {
            dish: "Green Gram, Oats & Kidney Beans",
            items: [
              { name: "Whole Egg", qty: "1 pc" },
              { name: "Green Gram", qty: "50g" },
              { name: "Oats", qty: "50g" },
              { name: "Kidney Beans", qty: "50g" },
              { name: "Fruits", qty: "100g" },
              { name: "Milk", qty: "95g" },
            ],
          },
        },
        Wednesday: {
          Breakfast: {
            dish: "Bread, Eggs & Green Gram",
            items: [
              { name: "Bread Slice", qty: "3 pcs" },
              { name: "Whole Egg", qty: "2 pcs" },
              { name: "Dates", qty: "3 pcs" },
              { name: "Green Gram", qty: "50g" },
              { name: "Fruits", qty: "100g" },
            ],
          },
          Lunch: {
            dish: "Brown Rice & Soya",
            items: [
              { name: "Brown Rice", qty: "300g" },
              { name: "Soya", qty: "50g" },
              { name: "Veggies", qty: "200g" },
              { name: "Whole Egg", qty: "2 pcs" },
              { name: "Fruits", qty: "100g" },
            ],
          },
          Dinner: {
            dish: "Oats, Banana & White Chana",
            items: [
              { name: "Whole Egg", qty: "1 pc" },
              { name: "Oats", qty: "100g" },
              { name: "Banana", qty: "1 pc" },
              { name: "White Chana", qty: "50g" },
              { name: "Fruits", qty: "100g" },
              { name: "Milk", qty: "110g" },
            ],
          },
        },
      },
    },
  },
  {
    key: "ganesh_kumar",
    label: "Ganesh Kumar",
    meals: ["Lunch", "Dinner"],
    schedule: {
      mode: "3day",
      is_customized: true,
      days: {
        Monday: {
          Lunch: {
            dish: "Chicken & Brown Rice",
            items: [
              { name: "Chicken", qty: "200g" },
              { name: "Brown Rice", qty: "200g" },
              { name: "Veggies", qty: "100g" },
              { name: "Fruits", qty: "100g" },
            ],
          },
          Dinner: {
            dish: "Soya Omelette & Sweet Potato",
            items: [
              { name: "Soya Omelette", qty: "230g" },
              { name: "Sweet Potato", qty: "100g" },
              { name: "Fruits", qty: "100g" },
            ],
          },
        },
        Tuesday: {
          Lunch: {
            dish: "Chapati & Paneer",
            items: [
              { name: "Whole Egg", qty: "2 pcs" },
              { name: "Chapati", qty: "3 pcs" },
              { name: "Paneer", qty: "195g" },
              { name: "Veggies", qty: "200g" },
              { name: "Fruits", qty: "100g" },
            ],
          },
          Dinner: {
            dish: "Green Gram, Oats & Kidney Beans",
            items: [
              { name: "Whole Egg", qty: "1 pc" },
              { name: "Green Gram", qty: "50g" },
              { name: "Oats", qty: "50g" },
              { name: "Kidney Beans", qty: "50g" },
              { name: "Fruits", qty: "100g" },
              { name: "Milk", qty: "100g" },
            ],
          },
        },
        Wednesday: {
          Lunch: {
            dish: "Brown Rice & Soya",
            items: [
              { name: "Brown Rice", qty: "300g" },
              { name: "Soya", qty: "50g" },
              { name: "Veggies", qty: "200g" },
              { name: "Whole Egg", qty: "2 pcs" },
              { name: "Fruits", qty: "100g" },
            ],
          },
          Dinner: {
            dish: "Oats, Banana & White Chana",
            items: [
              { name: "Whole Egg", qty: "1 pc" },
              { name: "Oats", qty: "100g" },
              { name: "Banana", qty: "1 pc" },
              { name: "White Chana", qty: "50g" },
              { name: "Fruits", qty: "100g" },
              { name: "Milk", qty: "250g" },
            ],
          },
        },
      },
    },
  },
];

export function matchCustomClientPreset(
  clientName: string
): CustomClientPreset | null {
  const n = clientName.trim().toLowerCase();
  if (!n) return null;
  if (/\bharish\b/.test(n)) {
    return PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "harish") ?? null;
  }
  if (/\brujith\b/.test(n)) {
    return PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "rujith") ?? null;
  }
  if (/\bavinash\b/.test(n)) {
    return PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "avinash") ?? null;
  }
  if (/\bkevin\b/.test(n)) {
    return PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "kevin") ?? null;
  }
  if (/\bganesh\s*kumar\b/.test(n) || n === "ganesh") {
    return (
      PRESET_CUSTOM_CLIENT_MENUS.find((p) => p.key === "ganesh_kumar") ?? null
    );
  }
  return null;
}

export async function applyPresetCustomClientMenus(
  clientData: AllData,
  useMenusFallback: boolean
): Promise<{ updatedNames: string[] }> {
  const updatedNames: string[] = [];
  for (const client of clientData.clients) {
    const preset = matchCustomClientPreset(client.name);
    if (!preset) continue;
    await saveClientMenu(
      client.id,
      preset.schedule,
      preset.meals,
      useMenusFallback,
      true
    );
    updatedNames.push(`${client.name} (${client.code})`);
  }
  return { updatedNames };
}

const PRESET_SYNC_STORAGE_KEY = "tfbc_preset_5_custom_menus_v1";

function readAppliedIds(mode: "db" | "fb"): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(PRESET_SYNC_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { db?: string[]; fb?: string[] };
    return new Set(parsed[mode] ?? []);
  } catch {
    return new Set();
  }
}

function markAppliedIds(mode: "db" | "fb", ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(PRESET_SYNC_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as { db?: string[]; fb?: string[] }) : {};
    const next = Array.from(new Set([...(parsed[mode] ?? []), ...ids]));
    window.localStorage.setItem(
      PRESET_SYNC_STORAGE_KEY,
      JSON.stringify({ ...parsed, [mode]: next })
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Automatically applies the 5 preset customized client menus once per client
 * (tracking applied IDs in localStorage so later Menu Update edits are preserved).
 */
export function useSyncPresetCustomMenusOnce() {
  const qc = useQueryClient();
  const { data: clientData } = useQuery(allDataQuery);
  const { data: menusData } = useClientMenus();
  const syncingRef = useRef(false);

  useEffect(() => {
    if (!clientData || !menusData || syncingRef.current) return;
    const useFallback = Boolean(menusData.needsSchemaSetup);
    const mode: "db" | "fb" = useFallback ? "fb" : "db";
    const applied = readAppliedIds(mode);
    const pending = clientData.clients
      .map((client) => ({ client, preset: matchCustomClientPreset(client.name) }))
      .filter(
        (x): x is { client: (typeof clientData.clients)[number]; preset: CustomClientPreset } =>
          Boolean(x.preset) && !applied.has(x.client.id)
      );

    if (pending.length === 0) return;

    syncingRef.current = true;
    (async () => {
      try {
        const doneIds: string[] = [];
        for (const { client, preset } of pending) {
          await saveClientMenu(
            client.id,
            preset.schedule,
            preset.meals,
            useFallback,
            true
          );
          doneIds.push(client.id);
        }
        if (doneIds.length > 0) {
          markAppliedIds(mode, doneIds);
          await qc.invalidateQueries({ queryKey: clientMenuKeys.all });
        }
      } catch {
        // leave unmarked so next load retries cleanly
      } finally {
        syncingRef.current = false;
      }
    })();
  }, [clientData, menusData, qc]);
}
