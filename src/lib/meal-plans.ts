import { initialPlan, toPlanInput, validatePlan, type PlanState } from "@/components/PlanFields";
import { MEALS, computeEndDate, type MealName } from "@/lib/schedule";

export type MealPlans = Record<MealName, PlanState>;

export function initialMealPlans(): MealPlans {
  return Object.fromEntries(MEALS.map(({ name }) => [name, initialPlan({
    meals: { Breakfast: { on: name === "Breakfast", time: "" }, Lunch: { on: name === "Lunch", time: "" }, Dinner: { on: name === "Dinner", time: "" } },
  })])) as MealPlans;
}

export function selectedMealPlans(plans: MealPlans, selected: MealName[], goal: string) {
  return selected.map((meal) => ({ ...plans[meal], goal }));
}

export function validateMealPlans(plans: MealPlans, selected: MealName[], goal: string) {
  if (!goal) return "Choose a goal";
  if (!selected.length) return "Choose at least one meal";
  for (const meal of selected) {
    if (!Number.isInteger(plans[meal].duration)) return `${meal}: Enter a whole number of delivery days`;
    const error = validatePlan({ ...plans[meal], goal });
    if (error) return `${meal}: ${error}`;
  }
  return null;
}

export function mealPlanInputs(plans: MealPlans, selected: MealName[], goal: string) {
  return selectedMealPlans(plans, selected, goal).map(toPlanInput);
}

export function mealPlansSummary(plans: MealPlans, selected: MealName[], goal: string) {
  const inputs = mealPlanInputs(plans, selected, goal);
  const starts = inputs.map((p) => p.start_date).sort();
  const ends = inputs.map((p) => computeEndDate(p.start_date, p.duration_days, p.schedule, p.skips)).sort();
  return {
    boxes: inputs.reduce((sum, p) => sum + p.duration_days, 0),
    total: inputs.reduce((sum, p) => sum + p.total, 0),
    paid: inputs.reduce((sum, p) => sum + p.paid, 0),
    balance: inputs.reduce((sum, p) => sum + p.balance, 0),
    start: starts[0], end: ends.at(-1),
  };
}