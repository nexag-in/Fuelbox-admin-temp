import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Ban, Box, CalendarIcon, Coffee, IndianRupee, Moon, Sun, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ClientTable } from "@/components/ClientTable";
import { DaySummary } from "@/components/DaySummary";
import { allDataQuery, clientStatus, deliverySummary, skipsFor, subDays, type AllData } from "@/lib/data";
import { daySummary, formatDate, inr, kitchenMeals, todayISO, type PlanDay } from "@/lib/schedule";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — TFBC Meal Box" },
      { name: "description", content: "Daily kitchen box counts, active clients and payment summary for TFBC Meal Box." },
      { property: "og:title", content: "Dashboard — TFBC Meal Box" },
      { property: "og:description", content: "Daily kitchen box counts, active clients and payment summary for TFBC Meal Box." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

type Mode = "day" | "month" | "range";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s: string) => { const p = s.split("-").map(Number); return new Date(p[0] ?? 2026, (p[1] ?? 1) - 1, p[2] ?? 1); };
const inRange = (d: string, from: string, to: string) => d >= from && d <= to;

function compute(data: AllData, from: string, to: string) {
  const inactiveIds = new Set(data.clients.filter((c) => c.status === "inactive").map((c) => c.id));
  const meal = { Breakfast: 0, Lunch: 0, Dinner: 0 };
  const skippedSet = new Set<string>();
  const activeSet = new Set<string>();
  const periodDays: PlanDay[] = [];
  for (const s of data.subs) {
    if (inactiveIds.has(s.client_id)) continue; // inactive clients get no boxes
    const days = subDays(data, s).filter((d) => inRange(d.date, from, to));
    periodDays.push(...days);
    const dates = days.map((d) => d.date);
    for (const d of days) for (const m of kitchenMeals(d)) meal[m] += 1;
    if (s.status !== "converted" && s.start_date <= to && s.end_date >= from) activeSet.add(s.client_id);
    if (s.status === "converted" && dates.length) activeSet.add(s.client_id);
    if (skipsFor(data, s.id).some((d) => inRange(d, from, to))
      || days.some((d) => d.meals.some((m) => m.status === "skipped"))) skippedSet.add(s.client_id);
  }
  const single = from === to;
  const active = single
    ? data.clients.filter((c) => ["active", "skipped"].includes(clientStatus(data, c.id, from))).length
    : activeSet.size;
  const kindOf = new Map(data.payments.map((p) => [p.id, p.kind]));
  return {
    total: data.clients.length,
    delivery: deliverySummary(data, from, to),
    days: daySummary(periodDays),
    active,
    inactive: data.clients.length - active,
    skippedClients: skippedSet.size,
    meal,
    boxes: meal.Breakfast + meal.Lunch + meal.Dinner,
    collected: data.entries.filter((e) => inRange(e.paid_on, from, to)).reduce((a, e) => a + e.amount, 0),
    pending: data.payments.reduce((a, p) => a + p.balance_amount, 0),
    received: data.entries.reduce((a, e) => a + e.amount, 0),
    trialReceived: data.entries.filter((e) => kindOf.get(e.payment_id) === "trial").reduce((a, e) => a + e.amount, 0),
    pkgReceived: data.entries.filter((e) => kindOf.get(e.payment_id) === "package").reduce((a, e) => a + e.amount, 0),
  };
}

function Dashboard() {
  const { data, isLoading, error } = useQuery(allDataQuery);
  const today = todayISO();
  const [mode, setMode] = useState<Mode>("day");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [open, setOpen] = useState(false);
  const m = useMemo(() => (data ? compute(data, from, to) : null), [data, from, to]);

  const pickMode = (v: Mode) => {
    setMode(v);
    const t = parse(today);
    if (v === "day") { setFrom(today); setTo(today); }
    if (v === "month") { setFrom(iso(new Date(t.getFullYear(), t.getMonth(), 1))); setTo(iso(new Date(t.getFullYear(), t.getMonth() + 1, 0))); }
    if (v === "range") { setFrom(iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 6))); setTo(today); }
  };
  const label = mode === "day"
    ? (from === today ? "Today" : formatDate(from))
    : mode === "month"
      ? parse(from).toLocaleDateString("en-IN", { month: "long", year: "numeric" })
      : `${formatDate(from)} → ${formatDate(to)}`;
  const period = mode === "day" ? (from === today ? "today" : "that day") : mode === "month" ? "this month" : "in range";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Operations</p>
          <h1 className="text-3xl font-bold md:text-4xl">Dashboard</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border bg-card p-1">
            {(["day", "month", "range"] as Mode[]).map((v) => (
              <button key={v} onClick={() => pickMode(v)}
                className={`rounded-full px-3 py-1 text-sm font-medium ${mode === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
                {v === "day" ? "Day" : v === "month" ? "Month" : "From – To"}
              </button>
            ))}
          </div>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" className="bg-card"><CalendarIcon className="size-4" />{label}</Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              {mode === "day" && (
                <Calendar mode="single" selected={parse(from)} defaultMonth={parse(from)} className="p-3 pointer-events-auto"
                  onSelect={(d) => { if (d) { setFrom(iso(d)); setTo(iso(d)); setOpen(false); } }} />
              )}
              {mode === "month" && (
                <div className="p-3">
                  <p className="mb-2 text-xs text-muted-foreground">Tap any day to choose its whole month</p>
                  <Calendar mode="single" selected={parse(from)} defaultMonth={parse(from)} captionLayout="dropdown" className="pointer-events-auto"
                    onSelect={(d) => { if (d) { setFrom(iso(new Date(d.getFullYear(), d.getMonth(), 1))); setTo(iso(new Date(d.getFullYear(), d.getMonth() + 1, 0))); setOpen(false); } }} />
                </div>
              )}
              {mode === "range" && (
                <Calendar mode="range" selected={{ from: parse(from), to: parse(to) }} defaultMonth={parse(from)} numberOfMonths={1} className="p-3 pointer-events-auto"
                  onSelect={(r) => { if (r?.from) { setFrom(iso(r.from)); setTo(iso(r.to ?? r.from)); } }} />
              )}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {isLoading && <p className="text-muted-foreground">Loading…</p>}
      {error && <p className="text-destructive">Couldn't load data.</p>}
      {m && data && (
        <>
          <div className="rounded-2xl bg-gradient-primary p-6 text-primary-foreground shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="text-sm opacity-85">Boxes to prepare {period} · {label}</p>
                <p className="font-serif text-6xl font-bold">{m.boxes}</p>
                <p className="text-xs opacity-75">After removing skipped clients</p>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <MealStat icon={Coffee} k="Breakfast" v={m.meal.Breakfast} />
                <MealStat icon={Sun} k="Lunch" v={m.meal.Lunch} />
                <MealStat icon={Moon} k="Dinner" v={m.meal.Dinner} />
              </div>
            </div>
          </div>

          <DaySummary counts={m.days} />

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4" aria-label="Delivery status totals">
            <Kpi icon={Box} k={`Total scheduled boxes ${period}`} v={m.delivery.total} />
            <Kpi icon={Box} k={`Delivered boxes ${period}`} v={m.delivery.delivered} accent />
            <Kpi icon={Box} k={`Not delivered yet ${period}`} v={m.delivery.pending} warn={m.delivery.pending > 0} />
            <Kpi icon={Ban} k={`Skipped boxes ${period}`} v={m.delivery.skipped} />
            <Kpi icon={Ban} k={`Rejected boxes ${period}`} v={m.delivery.rejected} />
            <Kpi icon={Users} k={`New customers ${period}`} v={m.delivery.newClients} />
            <Kpi icon={CalendarIcon} k={`Updates ${period}`} v={m.delivery.updates} />
          </div>

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Kpi icon={Users} k="Total clients" v={m.total} />
            <Kpi icon={Users} k={`Active ${period}`} v={m.active} accent />
            <Kpi icon={Users} k="Inactive / not scheduled" v={m.inactive} />
            <Kpi icon={Ban} k={`Skipped ${period}`} v={m.skippedClients} warn={m.skippedClients > 0} />
            <Kpi icon={Box} k={`Boxes ${period}`} v={m.boxes} />
            <Kpi icon={IndianRupee} k={`Collected ${period}`} v={inr(m.collected)} accent />
            <Kpi icon={IndianRupee} k="Pending balance (all)" v={inr(m.pending)} warn={m.pending > 0} />
            <Kpi icon={IndianRupee} k="Total received (lifetime)" v={inr(m.received)} accent />
            <Kpi icon={IndianRupee} k="Trial received (lifetime)" v={inr(m.trialReceived)} />
            <Kpi icon={IndianRupee} k="Package received (lifetime)" v={inr(m.pkgReceived)} />
          </div>

          <ClientTable data={data} on={to} />
        </>
      )}
    </div>
  );
}

function MealStat({ icon: Icon, k, v }: { icon: typeof Sun; k: string; v: number }) {
  return (
    <div className="rounded-xl bg-primary-foreground/15 px-4 py-3 text-center">
      <Icon className="mx-auto size-4 opacity-80" />
      <div className="text-2xl font-bold">{v}</div>
      <div className="text-xs opacity-80">{k}</div>
    </div>
  );
}

function Kpi({ icon: Icon, k, v, accent, warn }: { icon: typeof Sun; k: string; v: string | number; accent?: boolean; warn?: boolean }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="size-3.5" />{k}</div>
      <div className={`mt-1 text-2xl font-bold ${accent ? "text-primary" : ""} ${warn ? "text-destructive" : ""}`}>{v}</div>
    </div>
  );
}
