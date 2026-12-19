import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pill } from "@/components/AppShell";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ClientEditBody } from "@/components/ClientEditBody";
import { PlanFields, SummaryCard, initialPlan, toPlanInput, validatePlan, type PlanState } from "@/components/PlanFields";
import {
  allDataQuery, convertTrial, deleteClient, editPayment, logsFor, markMeals, recordPayment, renewSubscription, subDays, unmarkMeal,
  setClientStatus,
  type Client, type Payment, type PaymentEntry, type Subscription,
} from "@/lib/data";
import { addDays, formatDate, inr, mealKey, mealName, todayISO, type MealName } from "@/lib/schedule";

export type DialogState =
  | { kind: "skip"; sub: Subscription; skips: string[] }
  | { kind: "pay"; payment: Payment }
  | { kind: "editpay"; payment: Payment; entries: PaymentEntry[] }
  | { kind: "convert"; sub: Subscription }
  | { kind: "renew"; sub: Subscription }
  | { kind: "edit"; client: Client }
  | { kind: "status"; client: Client }
  | { kind: "delete"; client: Client }
  | null;

export function ActionDialogs({ state, onClose }: { state: DialogState; onClose: () => void }) {
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      {state?.kind === "skip" && <SkipBody sub={state.sub} skips={state.skips} onClose={onClose} />}
      {state?.kind === "pay" && <PayBody payment={state.payment} onClose={onClose} />}
      {state?.kind === "editpay" && <EditPayBody payment={state.payment} entries={state.entries} onClose={onClose} />}
      {(state?.kind === "convert" || state?.kind === "renew") && <PlanBody mode={state.kind} sub={state.sub} onClose={onClose} />}
      {state?.kind === "edit" && <ClientEditBody client={state.client} onClose={onClose} />}
      {state?.kind === "status" && <StatusBody client={state.client} onClose={onClose} />}
      {state?.kind === "delete" && <DeleteBody client={state.client} onClose={onClose} />}
    </Dialog>
  );
}

function SkipBody({ sub, skips, onClose }: { sub: Subscription; skips: string[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { data } = useQuery(allDataQuery);
  const today = todayISO();
  const [date, setDate] = useState(today);
  const [action, setAction] = useState<"skip" | "reject">("skip");
  const [picked, setPicked] = useState<MealName[]>([]);
  const [busy, setBusy] = useState(false);
  const logs = data ? logsFor(data, sub.id) : [];
  const days = data ? subDays(data, sub, today) : [];
  const day = days.find((d) => d.date === date);
  const free = (day?.meals ?? []).filter((m) => m.status === "upcoming").map((m) => m.meal);
  const toggle = (m: MealName) => setPicked(picked.includes(m) ? picked.filter((x) => x !== m) : [...picked, m]);
  const full = free.length > 0 && free.every((m) => picked.includes(m));
  const marks = logs.filter((l) => !l.is_carry_forward).sort((a, b) => b.log_date.localeCompare(a.log_date));

  const run = async (fn: () => Promise<void>, msg: string) => {
    setBusy(true);
    try { await fn(); await qc.invalidateQueries({ queryKey: ["all"] }); toast.success(msg); setPicked([]); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const save = () => run(() => markMeals(sub, skips, logs, date, picked.filter((m) => free.includes(m)), action),
    action === "skip" ? "Skipped — meals carried forward" : "Marked rejected");

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle className="font-serif">Skip or reject meals</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(["skip", "reject"] as const).map((a) => (
            <button key={a} type="button" onClick={() => setAction(a)}
              className={`rounded-xl border p-3 text-left text-sm ${action === a ? "border-primary bg-primary text-primary-foreground" : "bg-secondary"}`}>
              <b>{a === "skip" ? "Skip" : "Reject"}</b>
              <div className="text-xs opacity-80">{a === "skip" ? "Prior notice · carried forward" : "At delivery · not carried forward"}</div>
            </button>
          ))}
        </div>
        <div>
          <Label>Date</Label>
          <Input type="date" min={sub.start_date} value={date} onChange={(e) => { setDate(e.target.value); setPicked([]); }} />
          {!day && <p className="mt-1 text-xs text-destructive">No delivery on this date.</p>}
        </div>
        {day && (
          <div className="flex flex-wrap gap-2">
            <Pill active={full} onClick={() => setPicked(full ? [] : free)}>Full Day</Pill>
            {day.meals.map((m) => (
              <Pill key={m.meal} active={picked.includes(m.meal)} onClick={() => free.includes(m.meal) && toggle(m.meal)}
                className={free.includes(m.meal) ? "" : "opacity-40"}>{m.meal}</Pill>
            ))}
          </div>
        )}
        <Button className="w-full" disabled={!picked.length || busy || !day} onClick={save}>
          {action === "skip" ? "Save skip" : "Save reject"}
        </Button>
        {skips.length > 0 && (
          <p className="text-xs text-muted-foreground">Earlier full-day skips (kept as they were): {skips.map(formatDate).join(", ")}</p>
        )}
        {marks.length > 0 && (
          <div>
            <p className="mb-1 text-xs text-muted-foreground">Marked meals</p>
            <div className="flex flex-wrap gap-2">
              {marks.map((l) => (
                <span key={l.id} className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs ${l.status === "rejected" ? "bg-day-reject text-primary-foreground" : l.status === "delivered" ? "bg-day-done text-primary-foreground" : "bg-day-skip"}`}>
                  {formatDate(l.log_date)} · {mealName(l.meal_type)} · {l.status}
                  <button disabled={busy} onClick={() => run(() => unmarkMeal(sub, skips, logs, l), "Removed")} aria-label="Remove"><X className="size-3" /></button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </DialogContent>
  );
}

function PayBody({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState(String(payment.balance_amount));
  const [date, setDate] = useState(todayISO());
  const [due, setDue] = useState(payment.balance_due_date ?? "");
  const [busy, setBusy] = useState(false);
  const amt = Number(amount) || 0;

  const save = async () => {
    if (amt <= 0) { toast.error("Enter an amount"); return; }
    setBusy(true);
    try {
      await recordPayment(payment, amt, date, due || null);
      await qc.invalidateQueries({ queryKey: ["all"] });
      toast.success("Payment recorded");
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <DialogContent>
      <DialogHeader><DialogTitle className="font-serif">Record payment · {payment.kind}</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <Stat k="Total" v={inr(payment.total_amount)} />
          <Stat k="Paid" v={inr(payment.paid_amount)} />
          <Stat k="Balance" v={inr(payment.balance_amount)} />
        </div>
        <div><Label className="mb-2 block">Amount received (₹)</Label><Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div><Label className="mb-2 block">Received on</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        {payment.balance_amount - amt > 0 && (
          <div><Label className="mb-2 block">Next due date for remaining {inr(payment.balance_amount - amt)}</Label><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>
        )}
        <Button className="w-full" disabled={busy} onClick={save}>Save payment</Button>
      </div>
    </DialogContent>
  );
}

function EditPayBody({ payment, entries, onClose }: { payment: Payment; entries: PaymentEntry[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [total, setTotal] = useState(String(payment.total_amount));
  const [due, setDue] = useState(payment.balance_due_date ?? "");
  const [rows, setRows] = useState(entries.map((e) => ({ id: e.id, amount: String(e.amount), paid_on: e.paid_on })));
  const [busy, setBusy] = useState(false);
  const paid = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const tot = Number(total) || 0;
  const bal = Math.max(0, tot - paid);
  const set = (i: number, k: "amount" | "paid_on", v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const save = async () => {
    if (rows.some((r) => !(Number(r.amount) > 0) || !r.paid_on)) { toast.error("Each payment needs an amount and date"); return; }
    setBusy(true);
    try {
      await editPayment(payment, entries, tot, due || null, rows.map((r) => ({ id: r.id, amount: Number(r.amount), paid_on: r.paid_on })));
      await qc.invalidateQueries({ queryKey: ["all"] });
      toast.success("Payment updated");
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle className="font-serif">Edit payments · {payment.kind}</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div><Label className="mb-2 block">Total amount (₹)</Label><Input type="number" min={0} value={total} onChange={(e) => setTotal(e.target.value)} /></div>
        <div className="space-y-2">
          <Label className="block">Amounts received</Label>
          {rows.length === 0 && <p className="text-sm text-muted-foreground">No payments received yet.</p>}
          {rows.map((r, i) => (
            <div key={r.id} className="flex gap-2">
              <Input type="number" min={0} className="w-28" value={r.amount} onChange={(e) => set(i, "amount", e.target.value)} />
              <Input type="date" value={r.paid_on} onChange={(e) => set(i, "paid_on", e.target.value)} />
              <Button variant="ghost" size="icon" aria-label="Remove payment" onClick={() => setRows(rows.filter((_, j) => j !== i))}><X className="size-4" /></Button>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <Stat k="Total" v={inr(tot)} />
          <Stat k="Paid" v={inr(paid)} />
          <Stat k="Balance" v={inr(bal)} />
        </div>
        {bal > 0 && <div><Label className="mb-2 block">Due date for balance</Label><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>}
        <Button className="w-full" disabled={busy} onClick={save}>Save changes</Button>
      </div>
    </DialogContent>
  );
}

const Stat = ({ k, v }: { k: string; v: string }) => (
  <div className="rounded-xl bg-secondary p-2"><div className="text-xs text-muted-foreground">{k}</div><div className="font-semibold">{v}</div></div>
);

function PlanBody({ mode, sub, onClose }: { mode: "convert" | "renew"; sub: Subscription; onClose: () => void }) {
  const qc = useQueryClient();
  const meals = { Breakfast: { on: false, time: "" }, Lunch: { on: false, time: "" }, Dinner: { on: false, time: "" } } as PlanState["meals"];
  for (const m of sub.meals) meals[m.meal as MealName] = { on: true, time: m.time };
  const nextStart = sub.end_date >= todayISO() ? addDays(sub.end_date, 1) : todayISO();
  const [plan, setPlan] = useState<PlanState>(() =>
    initialPlan({ goal: sub.goal, meals, schedule: sub.schedule, type: "package", duration: 26, start: mode === "convert" ? todayISO() : nextStart }),
  );
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const err = validatePlan(plan);
    if (err) { toast.error(err); return; }
    setBusy(true);
    try {
      if (mode === "convert") await convertTrial(sub, toPlanInput(plan));
      else await renewSubscription(sub.client_id, toPlanInput(plan));
      await qc.invalidateQueries({ queryKey: ["all"] });
      toast.success(mode === "convert" ? "Converted to package" : "Subscription renewed");
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto bg-background">
      <DialogHeader><DialogTitle className="font-serif text-2xl">{mode === "convert" ? "Convert to Package" : "Renew Subscription"}</DialogTitle></DialogHeader>
      {mode === "convert" && <p className="text-sm text-muted-foreground">The trial will be marked converted. Its payments stay on record.</p>}
      <PlanFields value={plan} onChange={setPlan} lockType />
      <SummaryCard p={plan} />
      <Button size="lg" disabled={busy} onClick={save}>{mode === "convert" ? "Convert & save" : "Renew & save"}</Button>
    </DialogContent>
  );
}

function StatusBody({ client, onClose }: { client: Client; onClose: () => void }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const toInactive = client.status !== "inactive";

  const save = async () => {
    setBusy(true);
    try {
      await setClientStatus(client, toInactive ? "inactive" : "active");
      await qc.invalidateQueries({ queryKey: ["all"] });
      toast.success(toInactive ? "Client marked inactive" : "Client reactivated");
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <DialogContent>
      <DialogHeader><DialogTitle className="font-serif">{toInactive ? "Mark inactive" : "Reactivate"} · {client.name}</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">
        {toInactive
          ? "The client stays on record with all plans and payments, but no boxes are counted for the kitchen and they show as Inactive. You can reactivate anytime."
          : "The client becomes active again and their boxes are counted for the kitchen."}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
        <Button className="flex-1" variant={toInactive ? "destructive" : "default"} disabled={busy} onClick={save}>
          {toInactive ? "Mark inactive" : "Reactivate"}
        </Button>
      </div>
    </DialogContent>
  );
}

function DeleteBody({ client, onClose }: { client: Client; onClose: () => void }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await deleteClient(client);
      await qc.invalidateQueries({ queryKey: ["all"] });
      toast.success("Client deleted");
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <DialogContent>
      <DialogHeader><DialogTitle className="font-serif">Delete {client.name} ({client.code})?</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">
        This permanently removes the client and all their plans, skip dates and payments. This cannot be undone.
        If you only want to pause them, use <b>Mark inactive</b> instead.
      </p>
      <div>
        <Label className="mb-2 block">Type <b>{client.code}</b> to confirm</Label>
        <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={client.code} />
      </div>
      <div className="flex gap-2">
        <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
        <Button variant="destructive" className="flex-1" disabled={busy || confirm.trim() !== client.code} onClick={save}>Delete forever</Button>
      </div>
    </DialogContent>
  );
}
