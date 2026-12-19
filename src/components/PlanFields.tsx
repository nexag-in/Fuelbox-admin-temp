import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Pill, Section } from "@/components/AppShell";
import { GOALS, MEALS, computeEndDate, formatDate, inr, todayISO, type MealName, type Schedule } from "@/lib/schedule";
import type { PlanInput } from "@/lib/data";

export type PlanState = {
  goal: string;
  meals: Record<MealName, { on: boolean; time: string }>;
  type: "trial" | "package";
  duration: number;
  schedule: Schedule;
  start: string;
  skips: string[];
  total: string;
  paid: string;
  balance: string;
  balanceEdited: boolean;
  due: string;
};

export const initialPlan = (over: Partial<PlanState> = {}): PlanState => ({
  goal: "",
  meals: { Breakfast: { on: false, time: "" }, Lunch: { on: true, time: "" }, Dinner: { on: false, time: "" } },
  type: "trial",
  duration: 3,
  schedule: "mon_to_sat",
  start: todayISO(),
  skips: [],
  total: "",
  paid: "",
  balance: "",
  balanceEdited: false,
  due: "",
  ...over,
});

export function planSummary(p: PlanState) {
  const boxes = MEALS.filter((m) => p.meals[m.name].on).length;
  const end = computeEndDate(p.start, p.duration, p.schedule, p.skips);
  const total = Number(p.total) || 0;
  const paid = Number(p.paid) || 0;
  const balance = p.balanceEdited ? Number(p.balance) || 0 : Math.max(0, total - paid);
  return { boxes, end, total, paid, balance };
}

export function validatePlan(p: PlanState): string | null {
  if (!p.goal) return "Choose a goal";
  if (!MEALS.some((m) => p.meals[m.name].on)) return "Choose at least one meal";
  if (!p.start) return "Pick a start date";
  const max = p.type === "trial" ? 6 : 26;
  if (p.duration < 1 || p.duration > max) return `Duration must be 1–${max} days`;
  const { total, paid } = planSummary(p);
  if (total < 0 || paid < 0) return "Amounts can't be negative";
  return null;
}

export function toPlanInput(p: PlanState): PlanInput {
  const s = planSummary(p);
  return {
    type: p.type, goal: p.goal, schedule: p.schedule, start_date: p.start, duration_days: p.duration, skips: p.skips,
    meals: MEALS.filter((m) => p.meals[m.name].on).map((m) => ({ meal: m.name, time: p.meals[m.name].time.trim().slice(0, 20) })),
    total: s.total, paid: s.paid, balance: s.balance, due: p.due || null,
  };
}

export function PlanFields({ value: p, onChange, lockType, stepOffset = 0, hidePayment = false, lockSkips = false, endDate }: {
  value: PlanState; onChange: (p: PlanState) => void; lockType?: boolean; stepOffset?: number;
  hidePayment?: boolean; lockSkips?: boolean; endDate?: string;
}) {
  const set = (patch: Partial<PlanState>) => onChange({ ...p, ...patch });
  const s = useMemo(() => planSummary(p), [p]);
  const max = p.type === "trial" ? 6 : 26;
  const [skipInput, setSkipInput] = useState("");

  useEffect(() => {
    if (p.duration > max) set({ duration: max });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.type]);

  const step = (n: number) => `Step ${n + stepOffset}`;

  return (
    <div className="space-y-5">
      <Section step={step(1)} title="Choose your goal">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {GOALS.map((g) => (
            <Pill key={g} active={p.goal === g} onClick={() => set({ goal: g })}>{g}</Pill>
          ))}
        </div>
      </Section>

      <Section step={step(2)} title="Meals & delivery time" right={
        <span className="rounded-full bg-accent px-3 py-1 text-sm font-semibold text-accent-foreground">{s.boxes} box{s.boxes === 1 ? "" : "es"}/day</span>
      }>
        <div className="grid gap-3 md:grid-cols-3">
          {MEALS.map((m) => {
            const st = p.meals[m.name];
            return (
              <div key={m.name} className="space-y-2">
                <Pill className="w-full" active={st.on} onClick={() => set({ meals: { ...p.meals, [m.name]: { ...st, on: !st.on } } })}>
                  <div>{m.name}</div>
                  <div className="text-xs opacity-75">{m.hint}</div>
                </Pill>
                {st.on && (
                  <Input
                    placeholder={`HH:MM AM/PM e.g. ${m.placeholder}`}
                    value={st.time}
                    maxLength={20}
                    onChange={(e) => set({ meals: { ...p.meals, [m.name]: { ...st, time: e.target.value } } })}
                  />
                )}
              </div>
            );
          })}
        </div>
      </Section>

      <Section step={step(3)} title="Plan, duration & schedule">
        <div className="space-y-5">
          {!lockType && (
            <div className="grid grid-cols-2 gap-3">
              <Pill active={p.type === "trial"} onClick={() => set({ type: "trial" })}>Trial Plan<div className="text-xs opacity-75">1–6 days</div></Pill>
              <Pill active={p.type === "package"} onClick={() => set({ type: "package" })}>Package Plan<div className="text-xs opacity-75">1–26 days</div></Pill>
            </div>
          )}
          <div>
            <Label className="mb-2 block">Duration (delivery days)</Label>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: max }, (_, i) => i + 1).map((d) => (
                <button key={d} type="button" onClick={() => set({ duration: d })}
                  className={`size-10 rounded-xl border text-sm font-semibold transition-colors ${p.duration === d ? "border-primary bg-primary text-primary-foreground" : "bg-secondary hover:border-primary/40"}`}>
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Pill active={p.schedule === "mon_to_fri"} onClick={() => set({ schedule: "mon_to_fri" })}>Monday – Friday<div className="text-xs opacity-75">Sat & Sun off</div></Pill>
            <Pill active={p.schedule === "mon_to_sat"} onClick={() => set({ schedule: "mon_to_sat" })}>Monday – Saturday<div className="text-xs opacity-75">Sunday off</div></Pill>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label className="mb-2 block">Start date</Label>
              <Input type="date" value={p.start} onChange={(e) => set({ start: e.target.value })} />
            </div>
            <div>
              <Label className="mb-2 block">End date (auto)</Label>
              <div className="flex h-9 items-center rounded-md border bg-accent px-3 text-sm font-semibold text-accent-foreground">{formatDate(endDate ?? s.end)}</div>
            </div>
          </div>
          {!lockSkips && <div>
            <Label className="mb-2 block">Skip dates (end date moves forward)</Label>
            <div className="flex gap-2">
              <Input type="date" value={skipInput} min={p.start} onChange={(e) => setSkipInput(e.target.value)} />
              <button type="button" className="rounded-md border px-4 text-sm font-medium hover:bg-secondary"
                onClick={() => { if (skipInput && !p.skips.includes(skipInput)) set({ skips: [...p.skips, skipInput].sort() }); setSkipInput(""); }}>
                Add
              </button>
            </div>
            {p.skips.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {p.skips.map((d) => (
                  <span key={d} className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs">
                    {formatDate(d)}
                    <button type="button" onClick={() => set({ skips: p.skips.filter((x) => x !== d) })}><X className="size-3" /></button>
                  </span>
                ))}
              </div>
            )}
          </div>}
        </div>
      </Section>

      {!hidePayment && <Section step={step(4)} title="Payment">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label className="mb-2 block">Total amount (₹)</Label>
            <Input type="number" min={0} value={p.total} onChange={(e) => set({ total: e.target.value })} />
          </div>
          <div>
            <Label className="mb-2 block">Paid amount (₹)</Label>
            <Input type="number" min={0} value={p.paid} onChange={(e) => set({ paid: e.target.value })} />
          </div>
          <div>
            <Label className="mb-2 block">Balance (₹) {p.balanceEdited && <button type="button" className="ml-2 text-xs text-primary underline" onClick={() => set({ balanceEdited: false })}>auto</button>}</Label>
            <Input type="number" min={0} value={p.balanceEdited ? p.balance : String(s.balance)}
              onChange={(e) => set({ balance: e.target.value, balanceEdited: true })} />
          </div>
          <div>
            <Label className="mb-2 block">Balance due date</Label>
            <Input type="date" disabled={s.balance <= 0} value={p.due} onChange={(e) => set({ due: e.target.value })} />
          </div>
        </div>
      </Section>}
    </div>
  );
}

export function SummaryCard({ p, extra }: { p: PlanState; extra?: React.ReactNode }) {
  const s = planSummary(p);
  return (
    <div className="rounded-2xl bg-gradient-primary p-5 text-primary-foreground shadow-sm">
      <p className="text-xs uppercase tracking-widest opacity-80">Summary</p>
      <div className="mt-3 space-y-2 text-sm">
        <Row k="Plan" v={`${p.type === "trial" ? "Trial" : "Package"} · ${p.duration} days`} />
        <Row k="Goal" v={p.goal || "—"} />
        <Row k="Boxes / day" v={String(s.boxes)} />
        <Row k="Total boxes" v={String(s.boxes * p.duration)} />
        <Row k="Start" v={formatDate(p.start)} />
        <Row k="End" v={formatDate(s.end)} />
        <div className="my-2 border-t border-primary-foreground/25" />
        <Row k="Total" v={inr(s.total)} />
        <Row k="Paid" v={inr(s.paid)} />
        <Row k="Balance" v={inr(s.balance)} bold />
      </div>
      {extra}
    </div>
  );
}

const Row = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <div className="flex justify-between gap-2"><span className="opacity-80">{k}</span><span className={bold ? "text-base font-bold" : "font-medium"}>{v}</span></div>
);
