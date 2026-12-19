import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Ban, Check, ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { allDataQuery, deliveryRows, deliverySummary, logsFor, markDelivered, markMeals, skipsFor, unmarkMeal } from "@/lib/data";
import { addDays, formatDate, mealKey, MEALS, todayISO, type DayMealStatus } from "@/lib/schedule";

export const Route = createFileRoute("/status")({
  head: () => ({ meta: [
    { title: "Delivery Status — TFBC Meal Box" },
    { name: "description", content: "Daily client meal orders and manually confirmed delivery, skip and rejection status for TFBC Meal Box." },
    { property: "og:title", content: "Delivery Status — TFBC Meal Box" },
    { property: "og:description", content: "Date-selected meal orders with manually confirmed delivery outcomes." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: DeliveryStatus,
});

const LABEL: Record<DayMealStatus, string> = { delivered: "Delivered", upcoming: "Pending", skipped: "Skipped", rejected: "Rejected" };
const COLOR: Record<DayMealStatus, string> = { delivered: "bg-day-done text-primary-foreground", upcoming: "bg-day-upcoming text-foreground", skipped: "bg-day-skip text-foreground", rejected: "bg-day-reject text-primary-foreground" };

function DeliveryStatus() {
  const { data, isLoading, error } = useQuery(allDataQuery);
  const qc = useQueryClient();
  const [date, setDate] = useState(todayISO());
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = data ? deliveryRows(data, date) : [];
  const summary = data ? deliverySummary(data, date) : null;
  const query = q.trim().toLowerCase();
  const filteredRows = query
    ? rows.filter((r) => [r.client.name, r.client.code, r.client.phone].some((s) => s.toLowerCase().includes(query)))
    : rows;
  const mealGroups = MEALS.map(({ name }) => ({
    meal: name,
    rows: filteredRows.filter((r) => r.meal === name),
  })).filter((g) => g.rows.length > 0);

  const update = async (row: (typeof rows)[number], action: "deliver" | "skip" | "reject" | "undo") => {
    if (!data || busy) return;
    setBusy(true);
    try {
      const logs = logsFor(data, row.sub.id);
      const skips = skipsFor(data, row.sub.id);
      if (action === "undo") {
        const mark = logs.find((l) => !l.is_carry_forward && l.log_date === date && l.meal_type === mealKey(row.meal));
        if (!mark) throw new Error("No manual status to undo.");
        await unmarkMeal(row.sub, skips, logs, mark);
      } else if (action === "deliver") {
        await markDelivered(row.sub, skips, logs, date, row.meal);
      } else {
        await markMeals(row.sub, skips, logs, date, [row.meal], action);
      }
      await qc.invalidateQueries({ queryKey: ["all"] });
      toast.success(action === "undo" ? "Status reset to pending" : action === "deliver" ? "Marked delivered" : action === "skip" ? "Skipped and carried forward" : "Marked rejected");
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Deliveries</p><h1 className="text-3xl font-bold md:text-4xl">Status</h1></div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Previous day" disabled={busy} onClick={() => setDate(addDays(date, -1))}><ChevronLeft /></Button>
          <Input type="date" aria-label="Delivery date" className="w-40 bg-card" value={date} disabled={busy} onChange={(e) => { if (e.target.value) setDate(e.target.value); }} />
          <Button variant="outline" size="icon" aria-label="Next day" disabled={busy} onClick={() => setDate(addDays(date, 1))}><ChevronRight /></Button>
        </div>
      </div>
      <h2 className="text-lg font-semibold">{formatDate(date)}</h2>
      {isLoading && <p className="text-muted-foreground">Loading…</p>}
      {error && <p className="text-destructive">Couldn’t load delivery orders.</p>}
      {summary && <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5" aria-label="Daily box totals">
        {[
          ["Total boxes", summary.total], ["Delivered", summary.delivered], ["Pending", summary.pending], ["Skipped", summary.skipped], ["Rejected", summary.rejected],
        ].map(([label, value]) => <div key={label} className="border-b py-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{value}</dd></div>)}
      </dl>}
      <Input aria-label="Search clients" placeholder="Search ID, name or mobile" value={q} onChange={(e) => setQ(e.target.value)} className="bg-card" />
      {data && mealGroups.length === 0 && <p className="py-6 text-muted-foreground">No client orders for this date.</p>}
      {mealGroups.map((group) => (
        <section key={group.meal} className="rounded-lg border bg-card p-4 shadow-sm" aria-label={`${group.meal} orders`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
            <div className="flex items-center gap-2.5">
              <h3 className="font-serif text-lg font-bold">{group.meal}</h3>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-foreground">
                {group.rows.length} {group.rows.length === 1 ? "box" : "boxes"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
              <span>Delivered {group.rows.filter((r) => r.status === "delivered").length}</span>
              <span>· Pending {group.rows.filter((r) => r.status === "upcoming").length}</span>
              <span>· Skipped {group.rows.filter((r) => r.status === "skipped").length}</span>
              <span>· Rejected {group.rows.filter((r) => r.status === "rejected").length}</span>
            </div>
          </div>
          <div className="divide-y">
            {group.rows.map((row) => {
              const mealTime = row.sub.meals.find((m) => m.meal === row.meal)?.time;
              return (
                <div key={`${row.sub.id}-${row.meal}`} className="space-y-3 py-3" aria-label={`${row.client.code} ${row.meal} order`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link to="/clients/$id" params={{ id: row.client.id }} className="min-w-0 break-words font-semibold hover:underline">
                        {row.client.name} <span className="font-mono text-xs text-muted-foreground">{row.client.code}</span>
                      </Link>
                      <p className="text-xs capitalize text-muted-foreground">
                        {row.meal} · {row.sub.type}{mealTime ? ` · ${mealTime}` : ""}{row.carry ? " · Carried forward" : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded px-2 py-1 text-xs font-semibold ${COLOR[row.status]}`}>{LABEL[row.status]}</span>
                  </div>
                  {row.status === "upcoming" ? (
                    <div className="grid grid-cols-3 gap-2">
                      <Button size="sm" disabled={busy} onClick={() => update(row, "deliver")}><Check />Delivered</Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => update(row, "skip")}><Ban />Skip</Button>
                      <Button size="sm" variant="destructive" disabled={busy} onClick={() => update(row, "reject")}><X />Reject</Button>
                    </div>
                  ) : (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => update(row, "undo")}><RotateCcw />Undo {LABEL[row.status].toLowerCase()}</Button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}