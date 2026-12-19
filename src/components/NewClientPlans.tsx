import { Check, Coffee, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Section } from "@/components/AppShell";
import { planSummary, type PlanState } from "@/components/PlanFields";
import { GOALS, MEALS, formatDate, inr, type MealName } from "@/lib/schedule";
import { mealPlansSummary, type MealPlans } from "@/lib/meal-plans";

const icons = { Breakfast: Coffee, Lunch: Sun, Dinner: Moon };

export function NewClientPlans({ plans, selected, goal, onPlansChange, onSelectedChange, onGoalChange }: {
  plans: MealPlans; selected: MealName[]; goal: string;
  onPlansChange: (p: MealPlans) => void; onSelectedChange: (m: MealName[]) => void; onGoalChange: (g: string) => void;
}) {
  const set = (meal: MealName, patch: Partial<PlanState>) => onPlansChange({ ...plans, [meal]: { ...plans[meal], ...patch } });
  return <div className="space-y-5">
    <Section step="Step 1" title="Choose your goal">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {GOALS.map((g) => <Button key={g} variant={goal === g ? "default" : "outline"} className="h-auto min-h-12 whitespace-normal" aria-pressed={goal === g} onClick={() => onGoalChange(g)}>{g}</Button>)}
      </div>
    </Section>
    <Section step="Step 2" title="Delivery times">
      <div className="grid gap-4 sm:grid-cols-3">
        {MEALS.map((m) => <div key={m.name} className="min-w-0">
          <Label htmlFor={`new-time-${m.name}`} className="mb-2 block">{m.name}</Label>
          <Input id={`new-time-${m.name}`} placeholder={m.placeholder} maxLength={20} value={plans[m.name].meals[m.name].time}
            onChange={(e) => set(m.name, { meals: { ...plans[m.name].meals, [m.name]: { on: true, time: e.target.value } } })} />
        </div>)}
      </div>
    </Section>
    <Section step="Step 3" title="Customise meal plans">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {MEALS.map(({ name }) => {
          const Icon = icons[name]; const on = selected.includes(name);
          return <Button key={name} variant={on ? "default" : "outline"} aria-pressed={on} aria-label={`Select ${name}`}
            className="relative h-24 min-w-0 flex-col gap-2 rounded-lg px-1"
            onClick={() => onSelectedChange(on ? selected.filter((m) => m !== name) : MEALS.map((m) => m.name).filter((m) => selected.includes(m) || m === name))}>
            <Icon className="size-5" /><span>{name}</span>{on && <Check className="absolute right-2 top-2 size-3" />}
          </Button>;
        })}
      </div>
      <div className="divide-y">
        {selected.map((meal) => {
          const p = plans[meal]; const max = p.type === "trial" ? 6 : 26;
          return <fieldset key={meal} className="min-w-0 space-y-4 py-5 last:pb-0" aria-label={`${meal} plan`}>
            <legend className="sr-only">{meal} plan</legend>
            <h3 className="flex items-center gap-2 text-lg font-bold">{meal}<span className="text-xs font-normal text-muted-foreground">{p.duration} delivery days</span></h3>
            <div className="grid grid-cols-2 gap-2">
              <Button aria-pressed={p.type === "trial"} variant={p.type === "trial" ? "default" : "outline"} onClick={() => set(meal, { type: "trial", duration: Math.min(p.duration, 6) })}>Trial · 1–6 days</Button>
              <Button aria-pressed={p.type === "package"} variant={p.type === "package" ? "default" : "outline"} onClick={() => set(meal, { type: "package" })}>Package · 1–26 days</Button>
            </div>
            <div><Label htmlFor={`new-duration-${meal}`} className="mb-2 block">Duration (delivery days)</Label>
              <Input id={`new-duration-${meal}`} type="number" min={1} max={max} value={p.duration} onChange={(e) => set(meal, { duration: Number(e.target.value) })} /></div>
            <div className="grid grid-cols-2 gap-2">
              <Button className="h-auto min-h-11 whitespace-normal" aria-pressed={p.schedule === "mon_to_fri"} variant={p.schedule === "mon_to_fri" ? "default" : "outline"} onClick={() => set(meal, { schedule: "mon_to_fri" })}>Monday – Friday</Button>
              <Button className="h-auto min-h-11 whitespace-normal" aria-pressed={p.schedule === "mon_to_sat"} variant={p.schedule === "mon_to_sat" ? "default" : "outline"} onClick={() => set(meal, { schedule: "mon_to_sat" })}>Monday – Saturday</Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0"><Label htmlFor={`new-start-${meal}`} className="mb-2 block">Start date</Label><Input className="min-w-0" id={`new-start-${meal}`} type="date" value={p.start} onChange={(e) => set(meal, { start: e.target.value })} /></div>
              <div><Label className="mb-2 block">End date (auto)</Label><div className="flex h-9 items-center rounded-md border bg-accent px-3 text-sm font-semibold text-accent-foreground">{formatDate(planSummary(p).end)}</div></div>
            </div>
          </fieldset>;
        })}
      </div>
    </Section>
    <Section step="Step 4" title="Payment">
      <div className="divide-y">
        {selected.map((meal) => {
          const p = plans[meal]; const s = planSummary(p);
          return <fieldset key={meal} aria-label={`${meal} payment`} className="space-y-3 py-4 first:pt-0 last:pb-0">
            <legend className="sr-only">{meal} payment</legend><h3 className="font-semibold">{meal} · {p.type === "trial" ? "Trial" : "Package"}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor={`new-total-${meal}`} className="mb-2 block">Total amount (₹)</Label><Input id={`new-total-${meal}`} type="number" min={0} value={p.total} onChange={(e) => set(meal, { total: e.target.value })} /></div>
              <div><Label htmlFor={`new-paid-${meal}`} className="mb-2 block">Paid amount (₹)</Label><Input id={`new-paid-${meal}`} type="number" min={0} value={p.paid} onChange={(e) => set(meal, { paid: e.target.value })} /></div>
              <div><Label htmlFor={`new-balance-${meal}`} className="mb-2 block">Balance (₹)</Label><Input id={`new-balance-${meal}`} type="number" min={0} value={p.balanceEdited ? p.balance : s.balance} onChange={(e) => set(meal, { balance: e.target.value, balanceEdited: true })} />{p.balanceEdited && <Button variant="link" size="sm" className="h-7 px-0" onClick={() => set(meal, { balanceEdited: false })}>Reset to auto</Button>}</div>
              <div className="min-w-0"><Label htmlFor={`new-due-${meal}`} className="mb-2 block">Balance due date</Label><Input id={`new-due-${meal}`} className="min-w-0" type="date" disabled={s.balance <= 0} value={p.due} onChange={(e) => set(meal, { due: e.target.value })} /></div>
            </div>
          </fieldset>;
        })}
      </div>
    </Section>
  </div>;
}

export function MealPlansSummary({ plans, selected, goal, children }: { plans: MealPlans; selected: MealName[]; goal: string; children: React.ReactNode }) {
  const s = mealPlansSummary(plans, selected, goal);
  return <div className="rounded-2xl bg-gradient-primary p-5 text-primary-foreground shadow-sm">
    <p className="text-xs uppercase tracking-widest opacity-80">Summary</p>
    <p className="mt-2 font-semibold">{goal || "—"}</p>
    <div className="my-4 divide-y divide-primary-foreground/25">
      {selected.map((m) => <div key={m} className="py-3 first:pt-0"><div className="flex justify-between gap-2 text-sm font-semibold"><span>{m}</span><span>{plans[m].type === "trial" ? "Trial" : "Package"} · {plans[m].duration} days</span></div><p className="mt-1 text-xs opacity-80">{formatDate(plans[m].start)} → {formatDate(planSummary(plans[m]).end)}</p></div>)}
    </div>
    <div className="space-y-2 text-sm">
      {[["Total boxes", String(s.boxes)], ["Total", inr(s.total)], ["Paid", inr(s.paid)], ["Balance", inr(s.balance)]].map(([label, value]) => <div key={label} className="flex justify-between gap-2"><span className="opacity-80">{label}</span><span className="font-semibold">{value}</span></div>)}
    </div>
    {children}
  </div>;
}