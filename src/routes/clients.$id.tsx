import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, MapPin, Phone, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DietTag, StatusTag } from "@/components/AppShell";
import { ActionDialogs, type DialogState } from "@/components/ActionDialogs";
import { ClientMenuDialog } from "@/components/ClientMenuDialog";
import { MenuSetupNotice } from "@/components/Step5MenuEditor";
import { PlanTracker } from "@/components/PlanTracker";
import { allDataQuery, clientStatus, skipsFor, subDays, subStatus } from "@/lib/data";
import {
  activeMealsForClient,
  DEFAULT_FIXED_3DAY_MENU,
  hydrateScheduleForMeals,
  useClientMenus,
  useFixedMenu,
  WEEKDAYS_3,
  WEEKDAYS_6,
} from "@/lib/client-menus";
import { formatDate, inr, todayISO } from "@/lib/schedule";

export const Route = createFileRoute("/clients/$id")({
  head: () => ({
    meta: [
      { title: "Client Profile — TFBC Meal Box" },
      { name: "description", content: "Client plans, skip dates and payment ledger." },
      { property: "og:title", content: "Client Profile — TFBC Meal Box" },
      { property: "og:description", content: "Client plans, skip dates and payment ledger." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClientPage,
});

function ClientPage() {
  const { id } = Route.useParams();
  const { data, isLoading } = useQuery(allDataQuery);
  const { data: menusData } = useClientMenus();
  const { data: fixedData } = useFixedMenu();
  const liveFixed = fixedData?.menu ?? DEFAULT_FIXED_3DAY_MENU;
  const [dlg, setDlg] = useState<DialogState>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const closeDlg = () => {
    const wasDelete = dlg?.kind === "delete";
    setDlg(null);
    if (wasDelete) navigate({ to: "/clients" });
  };
  if (isLoading || !data) return <p className="text-muted-foreground">Loading…</p>;
  const c = data.clients.find((x) => x.id === id);
  if (!c) return <p>Client not found. <Link to="/clients" className="text-primary underline">Back</Link></p>;

  const today = todayISO();
  const subs = data.subs.filter((s) => s.client_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const pays = data.payments.filter((p) => p.client_id === id);
  const lifetimePaid = pays.reduce((a, p) => a + p.paid_amount, 0);
  const outstanding = pays.reduce((a, p) => a + p.balance_amount, 0);
  const sumKind = (k: string) => {
    const l = pays.filter((p) => p.kind === k);
    return { total: l.reduce((a, p) => a + p.total_amount, 0), paid: l.reduce((a, p) => a + p.paid_amount, 0), bal: l.reduce((a, p) => a + p.balance_amount, 0) };
  };
  const trial = sumKind("trial"), pkg = sumKind("package");
  const latest = subs[0];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link to="/clients" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Clients</Link>
      <div className="rounded-2xl bg-gradient-primary p-6 text-primary-foreground shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded-lg bg-primary-foreground/15 px-2 py-1 font-mono text-sm">{c.code}</span>
            <h1 className="mt-2 text-3xl font-bold">{c.name}</h1>
            <p className="mt-1 flex items-center gap-1 text-sm opacity-90"><Phone className="size-3.5" />{c.phone}</p>
            <p className="flex items-center gap-1 text-sm opacity-90"><MapPin className="size-3.5" />{c.address}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {latest?.type === "trial" && latest.status !== "converted" && <Button variant="secondary" onClick={() => setDlg({ kind: "convert", sub: latest })}>Convert to Package</Button>}
            {latest?.type === "package" && <Button variant="secondary" onClick={() => setDlg({ kind: "renew", sub: latest })}>Renew Subscription</Button>}
            <Button variant="secondary" onClick={() => setMenuOpen(true)}><UtensilsCrossed className="size-4" />Menu Update</Button>
            <Button variant="secondary" onClick={() => setDlg({ kind: "edit", client: c })}>Edit</Button>
            <Button variant="secondary" onClick={() => setDlg({ kind: "status", client: c })}>{c.status === "inactive" ? "Reactivate" : "Mark Inactive"}</Button>
            <Button variant="secondary" className="text-destructive" onClick={() => setDlg({ kind: "delete", client: c })}>Delete</Button>
          </div>
        </div>
        <div className="mt-5 flex items-center gap-2"><StatusTag status={clientStatus(data, id, today)} /><DietTag diet={c.diet_type} /></div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Kpi k="Lifetime paid" v={inr(lifetimePaid)} />
        <Kpi k="Outstanding" v={inr(outstanding)} danger={outstanding > 0} />
        <Kpi k="Trial (total / paid / bal)" v={`${inr(trial.total)} / ${inr(trial.paid)} / ${inr(trial.bal)}`} small />
        <Kpi k="Packages (total / paid / bal)" v={`${inr(pkg.total)} / ${inr(pkg.paid)} / ${inr(pkg.bal)}`} small />
      </div>

      <h2 className="text-2xl font-bold">Plans & payments</h2>
      <div className="space-y-4">
        {subs.map((s) => {
          const pay = pays.find((p) => p.subscription_id === s.id);
          const entries = pay ? data.entries.filter((e) => e.payment_id === pay.id).sort((a, b) => a.paid_on.localeCompare(b.paid_on)) : [];
          const skips = skipsFor(data, s.id);
          const st = subStatus(s, today);
          return (
            <div key={s.id} className="rounded-2xl border bg-card p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-serif text-lg font-bold capitalize">{s.type}</span>
                    <StatusTag status={st} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {s.goal} · {s.duration_days} days · {s.schedule === "mon_to_fri" ? "Mon–Fri" : "Mon–Sat"} · {formatDate(s.start_date)} → {formatDate(s.end_date)}
                  </p>
                  <p className="text-sm text-muted-foreground">{s.meals.map((m) => `${m.meal}${m.time ? ` @ ${m.time}` : ""}`).join(" · ")}</p>
                  {skips.length > 0 && <p className="text-xs text-muted-foreground">Earlier full-day skips: {skips.map(formatDate).join(", ")}</p>}
                </div>
                <div className="flex gap-2">
                  {st !== "converted" && <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "skip", sub: s, skips })}>Skip / Reject</Button>}
                  {pay && pay.balance_amount > 0 && <Button size="sm" onClick={() => setDlg({ kind: "pay", payment: pay })}>Record Payment</Button>}
                  {pay && <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "editpay", payment: pay, entries })}>Edit Payment</Button>}
                </div>
              </div>
              {st !== "converted" && <div className="mt-4"><PlanTracker days={subDays(data, s, today)} today={today} /></div>}
              {pay && (
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-secondary p-3 text-sm">
                  <div><div className="text-xs text-muted-foreground">Total</div><b>{inr(pay.total_amount)}</b></div>
                  <div><div className="text-xs text-muted-foreground">Paid</div><b>{inr(pay.paid_amount)}</b></div>
                  <div><div className="text-xs text-muted-foreground">Balance{pay.balance_due_date && ` · due ${formatDate(pay.balance_due_date)}`}</div><b className={pay.balance_amount > 0 ? "text-destructive" : ""}>{inr(pay.balance_amount)}</b></div>
                </div>
              )}
              {entries.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm">
                  {entries.map((e) => <li key={e.id} className="flex justify-between border-b border-dashed py-1 last:border-0"><span>{formatDate(e.paid_on)}</span><span className="font-medium">{inr(e.amount)}</span></li>)}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">Assigned meal menu</h2>
        <Button size="sm" variant="outline" onClick={() => setMenuOpen(true)}><UtensilsCrossed className="size-4" />Menu Update</Button>
      </div>
      <MenuSetupNotice needsSchemaSetup={menusData?.needsSchemaSetup} />
      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        {(() => {
          const clientMenu = menusData?.byClientId[id];
          const meals = activeMealsForClient(data, id);
          const sched = hydrateScheduleForMeals(
            clientMenu?.menu_days,
            meals,
            liveFixed
          );
          const days = sched.mode === "6day" ? WEEKDAYS_6 : WEEKDAYS_3;
          return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {clientMenu?.is_customized ? (
                    sched.mode === "6day"
                      ? "Custom 6-Day Menu (Monday–Saturday · Protected)"
                      : "Custom 3-Day Menu (Monday–Wednesday · Protected)"
                  ) : (
                    "Fixed 3-Day Menu (Monday → Thu, Tuesday → Fri, Wednesday → Sat · Auto-Syncs)"
                  )}
                </span>
                <span>Meals: {meals.join(", ")}</span>
              </div>
              {days.map((day, idx) => (
                <div key={day} className="rounded-xl border bg-secondary/35 p-3">
                  <div className="text-xs font-semibold text-primary">
                    Day {idx + 1} · {day}
                    {sched.mode === "3day" && (
                      <span className="ml-2 font-normal text-muted-foreground">
                        (repeats on {day === "Monday" ? "Thursday" : day === "Tuesday" ? "Friday" : "Saturday"})
                      </span>
                    )}
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {meals.map((mealName) => {
                      const slot = sched.days[day]?.[mealName];
                      if (!slot) return null;
                      return (
                        <div key={mealName} className="rounded-lg bg-card p-2.5 text-xs">
                          <div className="font-semibold text-foreground">
                            {mealName}: {slot.dish || mealName}
                          </div>
                          {slot.items.length > 0 && (
                            <div className="mt-1 text-muted-foreground">
                              {slot.items.map((it) => `${it.name}${it.qty ? ` (${it.qty})` : ""}`).join(" · ")}
                            </div>
                          )}
                          {slot.notes && <div className="mt-1 italic text-muted-foreground">{slot.notes}</div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
      </div>

      <h2 className="text-2xl font-bold">Update history</h2>
      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        {data.audit.filter((a) => a.client_id === id).length === 0 && (
          <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
        )}
        <ul className="space-y-2">
          {data.audit.filter((a) => a.client_id === id).map((a) => (
            <li key={a.id} className="flex flex-col gap-0.5 border-b border-dashed pb-2 text-sm last:border-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between">
              <span><b>{a.action}</b>{a.details && <span className="text-muted-foreground"> — {a.details}</span>}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
            </li>
          ))}
        </ul>
      </div>
      <ClientMenuDialog open={menuOpen} onOpenChange={setMenuOpen} client={c} data={data} />
      <ActionDialogs state={dlg} onClose={closeDlg} />
    </div>
  );
}

const Kpi = ({ k, v, danger, small }: { k: string; v: string; danger?: boolean; small?: boolean }) => (
  <div className="rounded-2xl border bg-card p-4 shadow-sm">
    <div className="text-xs text-muted-foreground">{k}</div>
    <div className={`${small ? "text-sm" : "text-2xl"} font-bold ${danger ? "text-destructive" : ""}`}>{v}</div>
  </div>
);
