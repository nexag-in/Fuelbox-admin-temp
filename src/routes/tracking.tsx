import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StatusTag } from "@/components/AppShell";
import { PlanTracker } from "@/components/PlanTracker";
import { DaySummary } from "@/components/DaySummary";
import { ActionDialogs, type DialogState } from "@/components/ActionDialogs";
import { allDataQuery, clientStatus, skipsFor, subDays, subStatus } from "@/lib/data";
import { daySummary, formatDate, todayISO } from "@/lib/schedule";

export const Route = createFileRoute("/tracking")({
  head: () => ({
    meta: [
      { title: "Tracking — TFBC Meal Box" },
      { name: "description", content: "Day-by-day delivery tracker for every running plan: delivered, skipped, rejected and upcoming meals." },
      { property: "og:title", content: "Tracking — TFBC Meal Box" },
      { property: "og:description", content: "Day-by-day delivery tracker for every running plan." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Tracking,
});

function Tracking() {
  const { data, isLoading } = useQuery(allDataQuery);
  const [q, setQ] = useState("");
  const [dlg, setDlg] = useState<DialogState>(null);
  if (isLoading || !data) return <p className="text-muted-foreground">Loading…</p>;
  const today = todayISO();
  const ql = q.toLowerCase();
  const rows = data.clients
    .filter((c) => c.status !== "inactive" && [c.code, c.name, c.phone].some((x) => x.toLowerCase().includes(ql)))
    .flatMap((c) => data.subs
      .filter((s) => s.client_id === c.id && (["active", "upcoming"].includes(subStatus(s, today)) || subDays(data, s, today).some((d) => d.meals.some((m) => m.status === "upcoming"))))
      .map((s) => ({ c, s })));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">Deliveries</p>
        <h1 className="text-3xl font-bold md:text-4xl">Tracking</h1>
        <p className="text-sm text-muted-foreground">Tap a day to see each meal. Skip carries the meal forward; reject does not.</p>
      </div>
      <Input placeholder="Search ID, name or mobile" value={q} onChange={(e) => setQ(e.target.value)} className="bg-card" />
      <DaySummary counts={daySummary(rows.flatMap(({ s }) => subDays(data, s, today)))} />
      {rows.length === 0 && <p className="text-muted-foreground">No running plans.</p>}
      {rows.map(({ c, s }) => (
        <div key={s.id} className="rounded-2xl border bg-card p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <Link to="/clients/$id" params={{ id: c.id }} className="font-semibold hover:underline">
                <span className="font-mono text-xs text-muted-foreground">{c.code}</span> {c.name}
              </Link>
              <p className="text-xs capitalize text-muted-foreground">{s.type} · {s.meals.map((m) => m.meal).join(", ")} · ends {formatDate(s.end_date)}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusTag status={clientStatus(data, c.id, today)} />
              <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "skip", sub: s, skips: skipsFor(data, s.id) })}>Skip / Reject</Button>
            </div>
          </div>
          <PlanTracker days={subDays(data, s, today)} today={today} showSummary />
        </div>
      ))}
      <ActionDialogs state={dlg} onClose={() => setDlg(null)} />
    </div>
  );
}
