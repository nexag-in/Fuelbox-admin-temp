import {
  clientStatus,
  normalizeDietType,
  subDays,
  subStatus,
  type AllData,
  type Client,
} from "./data";
import type { MealName, PlanDay } from "./schedule";

export type BoxDietGroup = "veg" | "non_veg";

export type DailyBoxEntry = {
  client: Client;
  meal: MealName;
  dietGroup: BoxDietGroup;
};

export type DailyBoxClientRow = {
  client: Client;
  meals: MealName[];
  dietGroup: BoxDietGroup;
};

export type MealDietCounts = {
  total: number;
  veg: number;
  nonVeg: number;
};

export type DailyBoxesSummary = {
  all: MealDietCounts;
  byMeal: Record<MealName, MealDietCounts>;
  filteredCounts: MealDietCounts;
  clientRows: DailyBoxClientRow[];
};

const MEAL_ORDER: MealName[] = ["Breakfast", "Lunch", "Dinner"];

export function getBoxDietGroup(diet: unknown): BoxDietGroup {
  return normalizeDietType(diet) === "vegetarian" ? "veg" : "non_veg";
}

export function computeDailyBoxes(
  data: AllData,
  date: string,
  filter: MealName | "all" = "all"
): DailyBoxesSummary {
  const entries: DailyBoxEntry[] = [];

  for (const client of data.clients) {
    if (client.status === "inactive") continue;
    const st = clientStatus(data, client.id, date);
    if (st !== "active" && st !== "skipped") continue;

    const dietGroup = getBoxDietGroup(client.diet_type);

    for (const sub of data.subs.filter(
      (s) =>
        s.client_id === client.id &&
        s.status !== "converted" &&
        subStatus(s, date) === "active"
    )) {
      const days: PlanDay[] = subDays(data, sub, date);
      const day = days.find((d) => d.date === date);
      if (!day) continue;

      for (const m of day.meals) {
        if (m.status === "skipped" || m.status === "rejected") continue;
        entries.push({ client, meal: m.meal, dietGroup });
      }
    }
  }

  const empty = (): MealDietCounts => ({ total: 0, veg: 0, nonVeg: 0 });
  const all = empty();
  const byMeal: Record<MealName, MealDietCounts> = {
    Breakfast: empty(),
    Lunch: empty(),
    Dinner: empty(),
  };

  for (const e of entries) {
    all.total += 1;
    byMeal[e.meal].total += 1;
    if (e.dietGroup === "veg") {
      all.veg += 1;
      byMeal[e.meal].veg += 1;
    } else {
      all.nonVeg += 1;
      byMeal[e.meal].nonVeg += 1;
    }
  }

  const filteredEntries =
    filter === "all" ? entries : entries.filter((e) => e.meal === filter);

  const filteredCounts = empty();
  const byClient = new Map<
    string,
    { client: Client; meals: Set<MealName>; dietGroup: BoxDietGroup }
  >();

  for (const e of filteredEntries) {
    filteredCounts.total += 1;
    if (e.dietGroup === "veg") filteredCounts.veg += 1;
    else filteredCounts.nonVeg += 1;

    const prev = byClient.get(e.client.id);
    if (prev) {
      prev.meals.add(e.meal);
    } else {
      byClient.set(e.client.id, {
        client: e.client,
        meals: new Set([e.meal]),
        dietGroup: e.dietGroup,
      });
    }
  }

  const clientRows: DailyBoxClientRow[] = Array.from(byClient.values()).map(
    (r) => ({
      client: r.client,
      meals: MEAL_ORDER.filter((m) => r.meals.has(m)),
      dietGroup: r.dietGroup,
    })
  );

  return {
    all,
    byMeal,
    filteredCounts,
    clientRows,
  };
}
