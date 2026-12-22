import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/finance/FinanceUi";
import {
  removeManualAllocation,
  updateManualAllocation,
  useInvalidateFinance,
  type FinanceAllocationRow,
} from "@/lib/finance-data";
import { PAYMENT_METHODS, rupee } from "@/lib/finance-utils";

const EXTRA_METHODS = ["Adjustment"] as const;

export function AllocationEditDialog({
  entry,
  onClose,
  useFallback,
}: {
  entry: FinanceAllocationRow | null;
  onClose: () => void;
  useFallback: boolean;
}) {
  const invalidate = useInvalidateFinance();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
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

  useEffect(() => {
    if (!entry) return;
    setForm({
      paid_amount: String(entry.paid_amount),
      product_amount: String(entry.product_amount),
      delivery_amount: String(entry.delivery_amount ?? 0),
      profit_amount: String(entry.profit_amount),
      food_open_amount: String(entry.food_open_amount),
      food_reserve_amount: String(entry.food_reserve_amount),
      payment_date: entry.payment_date,
      method: entry.method || "UPI",
      notes: entry.notes ?? "",
    });
  }, [entry]);

  async function saveEdit() {
    if (!entry || busy) return;
    setBusy(true);
    try {
      await updateManualAllocation(
        entry.id,
        {
          paid_amount: Number(form.paid_amount) || 0,
          product_amount: Number(form.product_amount) || 0,
          delivery_amount: Number(form.delivery_amount) || 0,
          profit_amount: Number(form.profit_amount) || 0,
          food_open_amount: Number(form.food_open_amount) || 0,
          food_reserve_amount: Number(form.food_reserve_amount) || 0,
          payment_date: form.payment_date,
          method: form.method,
          notes: form.notes,
        },
        useFallback
      );
      toast.success("Transaction updated across all Finance dashboards");
      onClose();
      invalidate();
    } catch (err) {
      toast.error((err as Error).message || "Failed to update entry");
    } finally {
      setBusy(false);
    }
  }

  const methods = Array.from(
    new Set([
      ...PAYMENT_METHODS,
      ...EXTRA_METHODS,
      ...(form.method ? [form.method] : []),
    ])
  );

  return (
    <Dialog open={!!entry} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Edit {entry?.txn_id}
            {entry?.client_name ? ` · ${entry.client_name}` : ""}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Paid Amount (₹)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={form.paid_amount}
              onChange={(e) =>
                setForm((f) => ({ ...f, paid_amount: e.target.value }))
              }
            />
          </Field>
          <Field label="Product Material (₹)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={form.product_amount}
              onChange={(e) =>
                setForm((f) => ({ ...f, product_amount: e.target.value }))
              }
            />
          </Field>
          <Field label="Delivery (₹)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={form.delivery_amount}
              onChange={(e) =>
                setForm((f) => ({ ...f, delivery_amount: e.target.value }))
              }
            />
          </Field>
          <Field label="Profit (₹)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={form.profit_amount}
              onChange={(e) =>
                setForm((f) => ({ ...f, profit_amount: e.target.value }))
              }
            />
          </Field>
          <Field label="Food 70% Open (₹)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={form.food_open_amount}
              onChange={(e) =>
                setForm((f) => ({ ...f, food_open_amount: e.target.value }))
              }
            />
          </Field>
          <Field label="Food 30% Reserve (₹)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={form.food_reserve_amount}
              onChange={(e) =>
                setForm((f) => ({ ...f, food_reserve_amount: e.target.value }))
              }
            />
          </Field>
          <Field label="Payment Date">
            <Input
              type="date"
              value={form.payment_date}
              onChange={(e) =>
                setForm((f) => ({ ...f, payment_date: e.target.value }))
              }
            />
          </Field>
          <Field label="Payment Method">
            <Select
              value={form.method}
              onValueChange={(v) => setForm((f) => ({ ...f, method: v }))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {methods.map((m) => (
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
                value={form.notes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, notes: e.target.value }))
                }
              />
            </Field>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={saveEdit} disabled={busy}>
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AllocationDeleteDialog({
  entry,
  onClose,
  useFallback,
  requireReason = false,
}: {
  entry: FinanceAllocationRow | null;
  onClose: () => void;
  useFallback: boolean;
  requireReason?: boolean;
}) {
  const invalidate = useInvalidateFinance();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!entry) setReason("");
  }, [entry]);

  async function confirmRemove() {
    if (!entry || busy) return;
    if (requireReason && !reason.trim()) return;
    setBusy(true);
    try {
      await removeManualAllocation(
        entry.id,
        reason.trim() || "Deleted from Recent Finance Split Entries",
        useFallback
      );
      toast.success("Transaction deleted and balances updated");
      setReason("");
      onClose();
      invalidate();
    } catch (err) {
      toast.error((err as Error).message || "Failed to delete entry");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!entry} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {entry?.txn_id}?</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {entry?.client_name ? `${entry.client_name} · ` : ""}
          {rupee(entry?.paid_amount ?? 0)} split will be reversed across Product,
          Delivery, Profit, and Food Material balances.
        </p>
        <Textarea
          placeholder={
            requireReason
              ? "Reason for removal (required)"
              : "Reason for deletion (optional)"
          }
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={(requireReason && !reason.trim()) || busy}
            onClick={confirmRemove}
          >
            Confirm Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
