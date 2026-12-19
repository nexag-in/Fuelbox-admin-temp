import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DateFilter,
  Empty,
  Field,
  PageHeader,
  SchemaSetupNotice,
  StatusBadge,
} from "@/components/finance/FinanceUi";
import {
  ddmmyyyy,
  inRange,
  PAYMENT_METHODS,
  rangeDates,
  rupee,
  type RangeKey,
} from "@/lib/finance-utils";
import {
  removeManualAllocation,
  updateManualAllocation,
  useFinanceData,
  useInvalidateFinance,
  type FinanceAllocationRow,
} from "@/lib/finance-data";

export const Route = createFileRoute("/finance/history")({
  head: () => ({ meta: [{ title: "Payment History — TFBC Meal Box" }] }),
  component: HistoryPage,
});

function HistoryPage() {
  const { data: fin } = useFinanceData();
  const invalidate = useInvalidateFinance();
  const [range, setRange] = useState<RangeKey>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [kind, setKind] = useState("all");
  const [q, setQ] = useState("");
  const [showRemoved, setShowRemoved] = useState(false);

  const [editing, setEditing] = useState<FinanceAllocationRow | null>(null);
  const [editForm, setEditForm] = useState({
    paid_amount: "",
    product_amount: "",
    delivery_amount: "",
    profit_amount: "",
    food_open_amount: "",
    food_reserve_amount: "",
    payment_date: "",
    method: "UPI",
    notes: "",
  });
  const [removing, setRemoving] = useState<FinanceAllocationRow | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const r = rangeDates(range, from, to);
  const rows = (fin?.allocations ?? []).filter(
    (p) =>
      (showRemoved || p.status === "active") &&
      inRange(p.payment_date, r) &&
      (kind === "all" || p.kind === kind) &&
      `${p.txn_id} ${p.client_name} ${p.client_code} ${p.client_phone}`
        .toLowerCase()
        .includes(q.toLowerCase())
  );

  const act = rows.filter((p) => p.status === "active");
  const tot = act.reduce(
    (s, p) => ({
      amt: s.amt + Number(p.paid_amount),
      pr: s.pr + Number(p.product_amount),
      dlv: s.dlv + Number(p.delivery_amount ?? 0),
      pf: s.pf + Number(p.profit_amount),
      fd: s.fd + Number(p.food_amount),
    }),
    { amt: 0, pr: 0, dlv: 0, pf: 0, fd: 0 }
  );

  function openEdit(p: FinanceAllocationRow) {
    setEditing(p);
    setEditForm({
      paid_amount: String(p.paid_amount),
      product_amount: String(p.product_amount),
      delivery_amount: String(p.delivery_amount ?? 0),
      profit_amount: String(p.profit_amount),
      food_open_amount: String(p.food_open_amount),
      food_reserve_amount: String(p.food_reserve_amount),
      payment_date: p.payment_date,
      method: p.method || "UPI",
      notes: p.notes ?? "",
    });
  }

  async function saveEdit() {
    if (!editing || busy) return;
    setBusy(true);
    try {
      await updateManualAllocation(
        editing.id,
        {
          paid_amount: Number(editForm.paid_amount) || 0,
          product_amount: Number(editForm.product_amount) || 0,
          delivery_amount: Number(editForm.delivery_amount) || 0,
          profit_amount: Number(editForm.profit_amount) || 0,
          food_open_amount: Number(editForm.food_open_amount) || 0,
          food_reserve_amount: Number(editForm.food_reserve_amount) || 0,
          payment_date: editForm.payment_date,
          method: editForm.method,
          notes: editForm.notes,
        },
        Boolean(fin?.needsSchemaSetup)
      );
      toast.success("Transaction updated across all Finance dashboards");
      setEditing(null);
      invalidate();
    } catch (err) {
      toast.error((err as Error).message || "Failed to update");
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove() {
    if (!removing || !reason.trim() || busy) return;
    setBusy(true);
    try {
      await removeManualAllocation(
        removing.id,
        reason.trim(),
        Boolean(fin?.needsSchemaSetup)
      );
      toast.success("Transaction removed");
      setRemoving(null);
      setReason("");
      invalidate();
    } catch (err) {
      toast.error((err as Error).message || "Failed to remove");
    } finally {
      setBusy(false);
    }
  }

  const actions = (p: FinanceAllocationRow) =>
    p.status === "active" ? (
      <div className="flex shrink-0 gap-1">
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9"
          title="Edit transaction"
          onClick={() => openEdit(p)}
        >
          <Pencil className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9 text-destructive"
          title="Remove transaction"
          onClick={() => setRemoving(p)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    ) : (
      <span title={p.removed_reason ?? ""}>
        <StatusBadge status="removed" />
      </span>
    );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Payment History"
        subtitle={`${act.length} transactions · ${rupee(tot.amt)} received · Product ${rupee(tot.pr)} · Delivery ${rupee(tot.dlv)} · Profit ${rupee(tot.pf)} · Food ${rupee(tot.fd)}`}
      />
      <SchemaSetupNotice needsSchemaSetup={fin?.needsSchemaSetup} />

      <Card className="rounded-2xl border p-4 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Input
            placeholder="Search txn, client, phone"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="max-w-xs"
          />
          <DateFilter
            range={range}
            setRange={setRange}
            from={from}
            setFrom={setFrom}
            to={to}
            setTo={setTo}
          />
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger className="w-44 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All payment types</SelectItem>
              <SelectItem value="trial">Trial Payments</SelectItem>
              <SelectItem value="package">Package Payments</SelectItem>
              <SelectItem value="balance">Balance Payments</SelectItem>
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showRemoved}
              onChange={(e) => setShowRemoved(e.target.checked)}
            />
            Show removed
          </label>
        </div>

        <div className="divide-y md:hidden">
          {rows.map((p) => (
            <article key={p.id} className="py-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words font-semibold">
                    {p.client_name} · {rupee(p.paid_amount)}
                  </p>
                  <p className="text-sm capitalize">
                    {p.kind} · {p.method}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {p.txn_id} · {ddmmyyyy(p.payment_date)}
                  </p>
                </div>
                {actions(p)}
              </div>
              <dl className="mt-3 grid grid-cols-5 gap-2 text-xs">
                <div>
                  <dt className="text-muted-foreground">Product</dt>
                  <dd>{rupee(p.product_amount)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Delivery</dt>
                  <dd>{rupee(p.delivery_amount ?? 0)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Profit</dt>
                  <dd>{rupee(p.profit_amount)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Food 70%</dt>
                  <dd>{rupee(p.food_open_amount)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Food 30%</dt>
                  <dd>{rupee(p.food_reserve_amount)}</dd>
                </div>
              </dl>
              {p.notes && (
                <p className="mt-2 break-words text-sm">{p.notes}</p>
              )}
            </article>
          ))}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Txn ID</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Product</TableHead>
                <TableHead className="text-right">Delivery</TableHead>
                <TableHead className="text-right">Profit</TableHead>
                <TableHead className="text-right">Food 70%</TableHead>
                <TableHead className="text-right">Food 30%</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Method</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow
                  key={p.id}
                  className={p.status !== "active" ? "opacity-50" : ""}
                >
                  <TableCell className="font-mono text-xs">{p.txn_id}</TableCell>
                  <TableCell className="font-medium">{p.client_name}</TableCell>
                  <TableCell className="capitalize">{p.kind}</TableCell>
                  <TableCell className="text-right font-semibold">
                    {rupee(p.paid_amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(p.product_amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(p.delivery_amount ?? 0)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(p.profit_amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(p.food_open_amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(p.food_reserve_amount)}
                  </TableCell>
                  <TableCell>{ddmmyyyy(p.payment_date)}</TableCell>
                  <TableCell>{p.method}</TableCell>
                  <TableCell>{actions(p)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {!rows.length && <Empty>No transactions match these filters.</Empty>}
      </Card>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit {editing?.txn_id}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Paid Amount (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={editForm.paid_amount}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, paid_amount: e.target.value }))
                }
              />
            </Field>
            <Field label="Product Material (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={editForm.product_amount}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, product_amount: e.target.value }))
                }
              />
            </Field>
            <Field label="Delivery (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={editForm.delivery_amount}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, delivery_amount: e.target.value }))
                }
              />
            </Field>
            <Field label="Profit (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={editForm.profit_amount}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, profit_amount: e.target.value }))
                }
              />
            </Field>
            <Field label="Food 70% Open (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={editForm.food_open_amount}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    food_open_amount: e.target.value,
                  }))
                }
              />
            </Field>
            <Field label="Food 30% Reserve (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={editForm.food_reserve_amount}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    food_reserve_amount: e.target.value,
                  }))
                }
              />
            </Field>
            <Field label="Payment Date">
              <Input
                type="date"
                value={editForm.payment_date}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, payment_date: e.target.value }))
                }
              />
            </Field>
            <Field label="Payment Method">
              <Select
                value={editForm.method}
                onValueChange={(v) =>
                  setEditForm((f) => ({ ...f, method: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Notes">
                <Textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, notes: e.target.value }))
                  }
                />
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={saveEdit} disabled={busy}>
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {removing?.txn_id}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This payment split will be reversed across Product, Profit, and
            Food Material balances.
          </p>
          <Textarea
            placeholder="Reason for removal (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!reason.trim() || busy}
              onClick={confirmRemove}
            >
              Confirm Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
