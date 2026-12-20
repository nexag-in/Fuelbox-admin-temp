export type IngredientUnit = "g" | "pcs";

export type MasterIngredient = {
  name: string;
  unit: IngredientUnit;
  aliases?: string[];
};

export type MenuItemLike = {
  name: string;
  qty: string;
};

/**
 * Standardized master ingredient catalog (single source of truth for dropdowns & Kitchen aggregation).
 * Ordered alphabetically for fast visual scanning.
 */
export const MASTER_INGREDIENTS: readonly MasterIngredient[] = [
  { name: "Aval", unit: "g", aliases: ["poha", "flattened rice"] },
  { name: "Banana", unit: "pcs", aliases: ["bananas"] },
  {
    name: "Black Chana",
    unit: "g",
    aliases: ["black channa", "dry chana", "dry channa"],
  },
  {
    name: "Bread",
    unit: "pcs",
    aliases: ["bread slice", "bread slices", "whole wheat bread"],
  },
  { name: "Bread Omelette", unit: "pcs" },
  { name: "Brown Rice", unit: "g" },
  { name: "Carrot", unit: "g", aliases: ["carrots"] },
  {
    name: "Carrot & Beans",
    unit: "g",
    aliases: ["carrot and beans", "carrot & peas", "carrot and peas"],
  },
  {
    name: "Chapati",
    unit: "pcs",
    aliases: ["chapatis", "chapathi", "chapathis"],
  },
  { name: "Chicken", unit: "g", aliases: ["chicken breast"] },
  { name: "Dates", unit: "pcs", aliases: ["date"] },
  {
    name: "Egg",
    unit: "pcs",
    aliases: [
      "eggs",
      "whole egg",
      "whole eggs",
      "boiled egg",
      "boiled eggs",
    ],
  },
  {
    name: "Fruits",
    unit: "g",
    aliases: ["fruit", "fresh fruit", "fresh fruits", "mixed fruits"],
  },
  {
    name: "Green Gram",
    unit: "g",
    aliases: ["green grams", "moong", "green moong"],
  },
  { name: "Green Gram Dosa", unit: "pcs", aliases: ["pesarattu"] },
  { name: "Guava", unit: "g", aliases: ["guavas"] },
  { name: "Keerai", unit: "g", aliases: ["spinach", "greens"] },
  {
    name: "Kidney Beans",
    unit: "g",
    aliases: ["kidney bean", "rajma"],
  },
  { name: "Milk", unit: "g" },
  { name: "Oats", unit: "g", aliases: ["oat", "rolled oats"] },
  { name: "Pancake", unit: "pcs", aliases: ["pancakes"] },
  { name: "Paneer", unit: "g" },
  { name: "Pomegranate", unit: "g", aliases: ["pomegranates"] },
  { name: "Rice", unit: "g", aliases: ["white rice"] },
  { name: "Soya", unit: "g", aliases: ["soya chunks", "soya chunk"] },
  { name: "Soya Omelette", unit: "g", aliases: ["soya omlette"] },
  { name: "Sweet Potato", unit: "g", aliases: ["sweet potatoes"] },
  {
    name: "Veggies",
    unit: "g",
    aliases: [
      "veggie",
      "vegetable",
      "vegetables",
      "mixed veg",
      "mixed vegetables",
    ],
  },
  { name: "Watermelon", unit: "g" },
  { name: "White Chana", unit: "g", aliases: ["white channa"] },
];

const ALIAS_TO_ITEM = new Map<string, MasterIngredient>();
for (const ing of MASTER_INGREDIENTS) {
  ALIAS_TO_ITEM.set(ing.name.toLowerCase(), ing);
  for (const alias of ing.aliases ?? []) {
    ALIAS_TO_ITEM.set(alias.toLowerCase(), ing);
  }
}

function cleanSpaces(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}

function toTitleCase(s: string): string {
  return cleanSpaces(s)
    .split(" ")
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
}

/**
 * Normalize an ingredient name cleanly (case/whitespace/plurals/aliases -> canonical name).
 * Unknown user-added names are cleanly trimmed and Title-Cased.
 */
export function normalizeIngredientName(raw: string): string {
  const cleaned = cleanSpaces(raw);
  if (!cleaned) return "";
  const lower = cleaned.toLowerCase();
  const match = ALIAS_TO_ITEM.get(lower);
  if (match) return match.name;
  // Strip simple trailing 's' fallback (e.g., "carrots" -> "carrot")
  if (lower.endsWith("s") && lower.length > 3) {
    const singular = ALIAS_TO_ITEM.get(lower.slice(0, -1));
    if (singular) return singular.name;
  }
  return toTitleCase(cleaned);
}

export function getIngredientDefaultUnit(name: string): IngredientUnit {
  const canon = normalizeIngredientName(name);
  const found = MASTER_INGREDIENTS.find(
    (m) => m.name.toLowerCase() === canon.toLowerCase()
  );
  return found?.unit ?? "g";
}

function normalizeUnitToken(rawUnit: string): string {
  const u = rawUnit.trim().toLowerCase();
  if (!u) return "";
  if (u === "g" || u === "gm" || u === "gms" || u === "gram" || u === "grams") {
    return "g";
  }
  if (u === "pc" || u === "pcs" || u === "piece" || u === "pieces") {
    return "pcs";
  }
  if (u === "kg" || u === "kgs") return "kg";
  if (u === "ml") return "ml";
  if (u === "l" || u === "ltr") return "l";
  return u;
}

export function formatQtyForUnit(num: number, unit: string): string {
  const rounded = Math.round(num * 100) / 100;
  if (!unit) return String(rounded);
  if (unit === "g") return `${rounded}g`;
  if (unit === "pcs") return rounded === 1 ? "1 pc" : `${rounded} pcs`;
  return `${rounded} ${unit}`;
}

/**
 * Parse a quantity string like "150g", "2 pcs", "1 pc", "2", "0".
 * When `itemName` is supplied and quantity is a positive unitless number (e.g. "2" for Egg),
 * defaults cleanly to that ingredient's standard unit (`pcs` or `g`).
 */
export function parseQtyUnit(
  qtyText: string,
  itemName?: string
): { num: number; unit: string } | null {
  const trimmed = qtyText.trim();
  const m = trimmed.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]*)$/);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num)) return null;
  let unit = normalizeUnitToken(m[2] ?? "");
  if (!unit && itemName && num > 0) {
    unit = getIngredientDefaultUnit(itemName);
  }
  return { num, unit };
}

export function formatTotalQty(num: number, unit: string): string {
  return formatQtyForUnit(num, unit);
}

/** Parse one fragment like "soya 50 g" or "eggs 2" or "whole egg 1 pc" -> normalized MenuItemLike. */
function parseSubIngredientFragment(part: string): MenuItemLike | null {
  const cleaned = cleanSpaces(part);
  if (!cleaned) return null;
  const m = cleaned.match(
    /^(.+?)\s+(\d+(?:\.\d+)?)\s*(g|gm|gms|grams|gram|kg|kgs|ml|l|pcs|pc|piece|pieces|tbsp|tsp)?$/i
  );
  if (!m) {
    const canon = normalizeIngredientName(cleaned);
    return canon ? { name: canon, qty: "1 pc" } : null;
  }
  const rawName = cleanSpaces(m[1] ?? "");
  const num = Number(m[2]);
  const canon = normalizeIngredientName(rawName);
  if (!canon || !Number.isFinite(num)) return null;
  const rawUnit = normalizeUnitToken(m[3] ?? "");
  const unit = rawUnit || getIngredientDefaultUnit(canon);
  return {
    name: canon,
    qty: formatQtyForUnit(num, unit),
  };
}

/**
 * Globally expands any menu items containing bracketed sub-ingredients
 * (e.g. `Soya omelette (soya 50 g, eggs 2)` or `{ name: "Soya Omelette", qty: "Soya 50g, Eggs 2 pcs" }`)
 * into individual normalized items, while preserving single weighed items (like `Soya Omelette 230g`).
 */
export function expandMenuItems(items: MenuItemLike[]): MenuItemLike[] {
  const expanded: MenuItemLike[] = [];

  for (const raw of items) {
    const rawName = cleanSpaces(raw.name ?? "");
    const rawQty = cleanSpaces(raw.qty ?? "");
    if (!rawName && !rawQty) continue;

    // Case 1: Name has bracketed sub-ingredients: "Dish (ing 50g, ing2 2)"
    const parenMatch = rawName.match(/^(.+?)\(([^)]+)\)\s*$/);
    if (parenMatch) {
      const inner = cleanSpaces(parenMatch[2] ?? "");
      const parts = inner
        .split(",")
        .map((p) => parseSubIngredientFragment(p))
        .filter((x): x is MenuItemLike => Boolean(x));
      if (parts.length > 0 && parts.some((p) => /\d/.test(p.qty))) {
        expanded.push(...parts);
        continue;
      }
    }

    // Case 2: Qty is NOT a simple number+unit, and looks like comma-separated sub-ingredients ("Soya 50g, Eggs 2 pcs")
    const simpleQty = parseQtyUnit(rawQty, rawName);
    if (!simpleQty && rawQty) {
      // Strip optional surrounding parens in qty
      const unwrappedQty = rawQty.replace(/^\((.+)\)$/, "$1");
      const subParts = unwrappedQty
        .split(",")
        .map((p) => parseSubIngredientFragment(p))
        .filter((x): x is MenuItemLike => Boolean(x));
      if (subParts.length > 0 && /\d/.test(unwrappedQty)) {
        expanded.push(...subParts);
        continue;
      }
    }

    // Case 3: Standard single item (normalize name + keep qty cleanly formatted)
    const canon = normalizeIngredientName(rawName);
    if (!canon) continue;
    const normalizedQty =
      simpleQty && simpleQty.num > 0
        ? formatQtyForUnit(simpleQty.num, simpleQty.unit)
        : rawQty || "0";
    expanded.push({ name: canon, qty: normalizedQty });
  }

  return expanded;
}

/** Combine two quantity strings when merging duplicate rows in the same meal. */
export function combineItemQtys(
  qtyA: string,
  qtyB: string,
  itemName: string
): string {
  const a = parseQtyUnit(qtyA, itemName);
  const b = parseQtyUnit(qtyB, itemName);
  if (a && b) {
    if (a.num === 0) return qtyB.trim() || "0";
    if (b.num === 0) return qtyA.trim() || "0";
    const unit = a.unit || b.unit || getIngredientDefaultUnit(itemName);
    if (a.unit === b.unit || !a.unit || !b.unit) {
      return formatQtyForUnit(a.num + b.num, unit);
    }
  }
  return qtyA.trim() && qtyA.trim() !== "0" ? qtyA.trim() : qtyB.trim() || "0";
}

/** Deduplicate identical normalized ingredients within a single meal slot by summing compatible quantities. */
export function mergeDuplicateMenuItems(items: MenuItemLike[]): MenuItemLike[] {
  const byKey = new Map<string, MenuItemLike>();
  for (const item of items) {
    const canon = normalizeIngredientName(item.name);
    if (!canon) continue;
    const parsed = parseQtyUnit(item.qty, canon);
    const key = `${canon.toLowerCase()}|${parsed?.unit ?? "raw"}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, {
        name: canon,
        qty:
          parsed && parsed.num > 0
            ? formatQtyForUnit(parsed.num, parsed.unit)
            : item.qty.trim() || "0",
      });
    } else {
      prev.qty = combineItemQtys(prev.qty, item.qty, canon);
    }
  }
  return Array.from(byKey.values());
}

/**
 * When an admin picks an ingredient in any menu editor dropdown:
 * - Normalizes the name
 * - Applies standard unit if numeric > 0
 * - Automatically merges into an existing matching row in the same meal slot (never allows duplicate rows!)
 */
export function applyIngredientSelectionToMeal(
  items: MenuItemLike[],
  rowIndex: number,
  chosenName: string
): { items: MenuItemLike[]; merged: boolean; finalName: string } {
  const finalName = normalizeIngredientName(chosenName);
  const unit = getIngredientDefaultUnit(finalName);
  const current = items[rowIndex] ?? { name: "", qty: "0" };

  // Format current row qty cleanly with the ingredient's standard unit if > 0
  const parsedCurr = parseQtyUnit(current.qty, finalName);
  const formattedQty =
    parsedCurr && parsedCurr.num > 0
      ? formatQtyForUnit(parsedCurr.num, unit)
      : current.qty.trim() || "0";

  const duplicateIdx = items.findIndex(
    (it, idx) =>
      idx !== rowIndex &&
      normalizeIngredientName(it.name).toLowerCase() === finalName.toLowerCase()
  );

  if (duplicateIdx !== -1) {
    const next = items
      .map((it, idx) => {
        if (idx !== duplicateIdx) return it;
        return {
          name: finalName,
          qty: combineItemQtys(it.qty, formattedQty, finalName),
        };
      })
      .filter((_, idx) => idx !== rowIndex);
    return { items: next, merged: true, finalName };
  }

  return {
    items: items.map((it, idx) =>
      idx === rowIndex ? { name: finalName, qty: formattedQty } : it
    ),
    merged: false,
    finalName,
  };
}
