import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, UtensilsCrossed, X } from "lucide-react";
import { toast } from "sonner";
import { DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ClientMenuDialog } from "@/components/ClientMenuDialog";
import { PlanFields, initialPlan, toPlanInput, validatePlan, type PlanState } from "@/components/PlanFields";
import {
  allDataQuery,
  DIET_OPTIONS,
  editPayment,
  logsFor,
  normalizeDietType,
  setClientStatus,
  skipsFor,
  updateClient,
  updateSubscription,
  type AllData,
  type Client,
  type DietType,
  type Subscription,
} from "@/lib/data";
import { editedSchedule, formatDate, inr, MEALS, todayISO } from "@/lib/schedule";

export function ClientEditBody({ client, onClose }: { client: Client; onClose: () => void }) {
  const { data, error } = useQuery(allDataQuery);
  return <DialogContent className="max-h-[90dvh] overflow-y-auto bg-background sm:max-w-3xl">
    <DialogHeader><DialogTitle>Edit {client.code}</DialogTitle></DialogHeader>
    {data ? <Editor client={client} data={data} onClose={onClose} /> : <p>{error ? "Could not load client details." : "Loading…"}</p>}
  </DialogContent>;
}

function Editor({ client, data, onClose }: { client: Client; data: AllData; onClose: () => void }) {
  const qc = useQueryClient();
  const subs = data.subs.filter((s) => s.client_id === client.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const [selected, setSelected] = useState(subs[0]?.id ?? "");
  const [info, setInfo] = useState<{
    name: string;
    phone: string;
    address: string;
    diet_type: DietType;
  }>({
    name: client.name,
    phone: client.phone,
    address: client.address,
    diet_type: normalizeDietType(client.diet_type),
  });
  const [status, setStatus] = useState(client.status === "inactive" ? "inactive" as const : "active" as const);
  const sub = subs.find((s) => s.id === selected);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const saveInfo = async () => {
    if (!info.name.trim() || !info.address.trim() || !/^\d{10}$/.test(info.phone)) throw new Error("Enter a name, delivery address and 10-digit mobile number.");
    if (
      info.name.trim() !== client.name ||
      info.phone !== client.phone ||
      info.address.trim() !== client.address ||
      info.diet_type !== normalizeDietType(client.diet_type)
    ) {
      await updateClient(client, {
        name: info.name.trim(),
        phone: info.phone,
        address: info.address.trim(),
        diet_type: info.diet_type,
      });
    }
    if (status !== client.status) await setClientStatus(client, status);
  };
  const finish = async (savePlan?: () => Promise<void>) => {
    setBusy(true);
    try {
      if (!info.name.trim() || !info.address.trim() || !/^\d{10}$/.test(info.phone)) throw new Error("Enter a name, delivery address and 10-digit mobile number.");
      await savePlan?.(); await saveInfo();
      await qc.invalidateQueries({ queryKey: ["all"] }); toast.success("Client details updated"); onClose();
    } catch (e) { await qc.invalidateQueries({ queryKey: ["all"] }); toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  return <div className="space-y-5">
    <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
      <div><Label htmlFor="edit-name">Full name</Label><Input id="edit-name" maxLength={100} value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} /></div>
      <div><Label htmlFor="edit-phone">Mobile (10 digits)</Label><Input id="edit-phone" type="tel" value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })} /></div>
      <div className="sm:col-span-2"><Label htmlFor="edit-address">Delivery address</Label><Input id="edit-address" maxLength={500} value={info.address} onChange={(e) => setInfo({ ...info, address: e.target.value })} /></div>
      <div className="sm:col-span-2">
        <Label className="mb-1.5 block">Diet preference</Label>
        <div className="grid grid-cols-3 gap-2">
          {DIET_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              type="button"
              size="sm"
              variant={info.diet_type === opt.value ? "default" : "outline"}
              onClick={() => setInfo({ ...info, diet_type: opt.value })}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
        <div className="flex items-center gap-2"><input id="edit-active" type="checkbox" checked={status === "active"} onChange={(e) => setStatus(e.target.checked ? "active" : "inactive")} /><Label htmlFor="edit-active">Active client</Label></div>
        <Button type="button" size="sm" variant="outline" onClick={() => setMenuOpen(true)}><UtensilsCrossed className="size-3.5" />Menu Update</Button>
      </div>
    </fieldset>
    {subs.length > 0 && <div><Label htmlFor="edit-plan">Plan</Label><select id="edit-plan" disabled={busy} className="h-10 w-full rounded-md border bg-card px-3 text-sm" value={selected} onChange={(e) => setSelected(e.target.value)}>{subs.map((s) => <option key={s.id} value={s.id}>{s.meals.map((m) => m.meal).join(", ")} · {s.type} · {formatDate(s.start_date)} · {s.status}</option>)}</select></div>}
    {sub ? <PlanEditor key={sub.id} sub={sub} data={data} busy={busy} finish={finish} /> : <Button disabled={busy} onClick={() => finish()}>Save changes</Button>}
    <ClientMenuDialog open={menuOpen} onOpenChange={setMenuOpen} client={client} data={data} />
  </div>;
}

function PlanEditor({ sub, data, busy, finish }: { sub: Subscription; data: AllData; busy: boolean; finish: (save: () => Promise<void>) => Promise<void> }) {
  const payment = data.payments.find((p) => p.subscription_id === sub.id);
  const entries = data.entries.filter((e) => e.payment_id === payment?.id);
  const legacy = skipsFor(data, sub.id);
  const logs = logsFor(data, sub.id);
  const [plan, setPlan] = useState<PlanState>(() => initialPlan({
    goal: sub.goal, type: sub.type, duration: sub.duration_days, schedule: sub.schedule, start: sub.start_date, skips: legacy,
    meals: Object.fromEntries(MEALS.map(({ name }) => [name, { on: sub.meals.some((m) => m.meal === name), time: sub.meals.find((m) => m.meal === name)?.time ?? "" }])) as PlanState["meals"],
  }));
  const [total, setTotal] = useState(String(payment?.total_amount ?? 0));
  const [due, setDue] = useState(payment?.balance_due_date ?? "");
  const [rows, setRows] = useState(entries.map((e) => ({ id: e.id, amount: String(e.amount), paid_on: e.paid_on })));
  const paid = rows.reduce((n, r) => n + (Number(r.amount) || 0), 0);
  const balance = Math.max(0, (Number(total) || 0) - paid);
  let end = sub.end_date, scheduleError = "";
  try { end = editedSchedule(plan.start, plan.duration, plan.schedule, legacy, toPlanInput(plan).meals.map((m) => m.meal), logs).end; }
  catch (e) { scheduleError = (e as Error).message; }
  const save = () => finish(async () => {
    const error = sub.duration_days === 0 && sub.status === "converted" ? null : validatePlan(plan);
    if (error || scheduleError) throw new Error(error || scheduleError);
    if (!Number.isFinite(Number(total)) || Number(total) < 0 || rows.some((r) => !Number.isFinite(Number(r.amount)) || Number(r.amount) <= 0 || !r.paid_on)) throw new Error("Enter valid payment amounts and dates.");
    await updateSubscription(sub, toPlanInput(plan), legacy, logs);
    if (payment) await editPayment({ ...payment, kind: plan.type }, entries, Number(total), due || null, rows.map((r) => ({ ...r, amount: Number(r.amount) })));
  });
  return <fieldset disabled={busy} className="space-y-4 min-w-0">
    {sub.duration_days > 0 ? <PlanFields value={plan} onChange={setPlan} hidePayment lockSkips lockType={sub.status === "converted"} endDate={end} /> : <p className="text-sm text-muted-foreground">Converted trial · 0 delivered days</p>}
    {legacy.length > 0 && <p className="text-xs text-muted-foreground">Earlier full-day skips: {legacy.map(formatDate).join(", ")}</p>}
    {scheduleError && <p role="alert" className="text-sm text-destructive">{scheduleError}</p>}
    {payment && <div className="space-y-3 border-t pt-4">
      <h3 className="text-lg font-bold">Payment</h3>
      <div><Label htmlFor="edit-total">Total amount (₹)</Label><Input id="edit-total" type="number" min={0} value={total} onChange={(e) => setTotal(e.target.value)} /></div>
      {rows.map((r, i) => <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-end gap-2">
        <div><Label htmlFor={`amount-${r.id}`}>Received (₹)</Label><Input id={`amount-${r.id}`} type="number" min={0} value={r.amount} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, amount: e.target.value } : x))} /></div>
        <div className="min-w-0"><Label htmlFor={`date-${r.id}`}>Received on</Label><Input className="min-w-0" id={`date-${r.id}`} type="date" value={r.paid_on} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, paid_on: e.target.value } : x))} /></div>
        <Button size="icon" variant="ghost" aria-label="Remove payment" onClick={() => setRows(rows.filter((x) => x.id !== r.id))}><X className="size-4" /></Button>
      </div>)}
      <Button variant="outline" onClick={() => setRows([...rows, { id: crypto.randomUUID(), amount: "", paid_on: todayISO() }])}><Plus className="size-4" />Add payment</Button>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm"><span>Paid: <b>{inr(paid)}</b></span><span>Balance: <b>{inr(balance)}</b></span></div>
      {balance > 0 && <div><Label htmlFor="edit-due">Balance due date</Label><Input id="edit-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>}
    </div>}
    <Button className="w-full" disabled={busy || !!scheduleError} onClick={save}>{busy ? "Saving…" : "Save changes"}</Button>
  </fieldset>;
}