import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
import { Field, PageHeader } from "./FinanceUi";
import {
  DELIVERY_CATEGORIES,
  FOOD_CATEGORIES,
  PROFIT_CATEGORIES,
  rupee,
  type FinAccount,
} from "@/lib/finance-utils";
import { todayISO } from "@/lib/schedule";
import {
  addFinanceExpense,
  computeAccountSummary,
  updateFinanceExpense,
  useFinanceData,
  useInvalidateFinance,
  type FinanceExpenseRow,
} from "@/lib/finance-data";

const TITLES: Record<FinAccount, string> = {
  product: "Add Product Purchase Expense",
  profit: "Add Profit Expense",
  food: "Add Food Material Expense",
  delivery: "Add Delivery Expense",
};

const emptyForm = () => ({
  category: "",
  party: "",
  item: "",
  description: "",
  quantity: "",
  amount: "",
  date: todayISO(),
  notes: "",
  usesReserve: false,
});

export function ExpenseForm({
  account,
  expense,
  onDone,
}: {
  account: FinAccount;
  expense?: FinanceExpenseRow;
  onDone?: () => void;
}) {
  const { data: fin } = useFinanceData();
  const s = computeAccountSummary(fin, account);
  const invalidate = useInvalidateFinance();

  const [f, setF] = useState(
    expense
      ? {
          category: expense.category,
          party: expense.party ?? "",
          item: expense.item_name ?? "",
          description: expense.description ?? "",
          quantity: expense.quantity == null ? "" : String(expense.quantity),
          amount: String(expense.amount),
          date: expense.expense_date,
          notes: expense.notes ?? "",
          usesReserve: Boolean(expense.uses_reserve),
        }
      : {
          ...emptyForm(),
          category: account === "product" ? "Product Purchase" : "",
        }
  );
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const set =
    (k: keyof Omit<typeof f, "usesReserve">) =>
    (e: { target: { value: string } }) =>
      setF((p) => ({ ...p, [k]: e.target.value }));

  const cat = f.category;
  const showUpload = account !== "food";
  const qtyLabel =
    account === "food" && ["Chicken", "Paneer"].includes(cat)
      ? "Quantity (KG)"
      : "Quantity";
  const unit =
    account === "food"
      ? ["Chicken", "Paneer"].includes(cat)
        ? "KG"
        : cat === "Eggs" || cat === "Chapathi"
          ? "Nos"
          : ""
      : account === "product"
        ? "Nos"
        : account === "delivery" && cat === "Petrol"
          ? "Liters"
          : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const amount = Number(f.amount);
    if (!cat) {
      toast.error("Please select a category");
      return;
    }
    if (!(amount > 0)) {
      toast.error("Enter a valid amount");
      return;
    }
    if (account === "product" && (!f.party.trim() || !f.item.trim())) {
      toast.error("Supplier and product name are required");
      return;
    }
    if (account === "delivery" && cat === "Petrol" && !(Number(f.quantity) > 0)) {
      toast.error("Enter valid liters");
      return;
    }
    if (account === "delivery" && cat === "Service" && !f.description.trim()) {
      toast.error("Service details are required");
      return;
    }
    if (account === "profit" && !f.party.trim()) {
      toast.error("Paid To is required");
      return;
    }
    if (account === "profit" && cat === "Other Expenses" && !f.item.trim()) {
      toast.error("Enter the custom expense name");
      return;
    }
    if (
      account === "food" &&
      ["Chicken", "Paneer", "Fruits", "Vegetables", "Others"].includes(cat) &&
      !f.item.trim()
    ) {
      toast.error("Please fill in the item details");
      return;
    }
    if (f.quantity && Number(f.quantity) < 0) {
      toast.error("Quantity cannot be negative");
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      let bill_path: string | null = expense?.bill_path ?? null;
      if (file) {
        const path = `${account}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { error: upErr } = await supabase.storage
          .from("bills")
          .upload(path, file);
        if (upErr) {
          toast.error(`Bill upload skipped: ${upErr.message}`);
        } else {
          bill_path = path;
        }
      }

      const isDeliveryPetrol = account === "delivery" && cat === "Petrol";
      const isDeliveryService = account === "delivery" && cat === "Service";

      const payload = {
        account,
        uses_reserve: account === "food" ? f.usesReserve : false,
        category: cat,
        party: isDeliveryPetrol || isDeliveryService ? "" : f.party.trim(),
        item_name: isDeliveryPetrol || isDeliveryService ? "" : f.item.trim(),
        description: isDeliveryPetrol ? "" : f.description.trim(),
        quantity: isDeliveryService
          ? null
          : f.quantity
            ? Number(f.quantity)
            : null,
        unit,
        amount,
        expense_date: f.date,
        notes: f.notes.trim(),
        bill_path,
      };

      const useFallback = Boolean(fin?.needsSchemaSetup);
      if (expense) {
        await updateFinanceExpense(expense.id, payload, useFallback);
        toast.success("Expense updated");
        invalidate();
        onDone?.();
        return;
      }

      const saved = await addFinanceExpense(payload, useFallback);
      toast.success(`Saved ${saved.txn_id} – ${rupee(amount)} deducted`);
      setF({
        ...emptyForm(),
        category: account === "product" ? "Product Purchase" : "",
      });
      setFile(null);
      invalidate();
      onDone?.();
    } catch (err) {
      toast.error((err as Error).message || "Failed to save expense");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {!expense && (
        <PageHeader
          title={TITLES[account]}
          subtitle={`Available balance: ${rupee(s.balance)}`}
        />
      )}
      <div
        className={
          expense
            ? ""
            : "max-w-3xl rounded-2xl border bg-card p-5 shadow-sm sm:p-6"
        }
      >
        <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
          {account !== "product" && (
            <Field
              label={account === "food" ? "Select Category" : "Expense Category"}
            >
              <Select
                value={cat}
                onValueChange={(v) =>
                  setF((p) => ({
                    ...p,
                    category: v,
                    item: "",
                    description: "",
                    quantity: "",
                  }))
                }
              >
                <SelectTrigger className="bg-card">
                  <SelectValue placeholder="Choose…" />
                </SelectTrigger>
                <SelectContent>
                  {(account === "food"
                    ? FOOD_CATEGORIES
                    : account === "delivery"
                      ? DELIVERY_CATEGORIES
                      : PROFIT_CATEGORIES
                  ).map(
                    (c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </Field>
          )}

          {account === "product" && (
            <>
              <Field label="Company / Supplier Name">
                <Input
                  value={f.party}
                  onChange={set("party")}
                  placeholder="ABC Packaging Company"
                />
              </Field>
              <Field label="Product Name">
                <Input
                  value={f.item}
                  onChange={set("item")}
                  placeholder="Meal Box Containers"
                />
              </Field>
              <Field label="Quantity">
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={f.quantity}
                  onChange={set("quantity")}
                />
              </Field>
            </>
          )}

          {account === "profit" && cat && (
            <>
              {cat === "Other Expenses" && (
                <Field label="Custom Expense Name">
                  <Input value={f.item} onChange={set("item")} />
                </Field>
              )}
              <Field label="Paid To / Recipient Name">
                <Input value={f.party} onChange={set("party")} />
              </Field>
              <Field label="Reason / Description">
                <Input value={f.description} onChange={set("description")} />
              </Field>
            </>
          )}

          {account === "delivery" && cat === "Petrol" && (
            <Field label="Liters">
              <Input
                type="number"
                min="0"
                step="any"
                placeholder="e.g. 5"
                value={f.quantity}
                onChange={set("quantity")}
                required
              />
            </Field>
          )}

          {account === "delivery" && cat === "Service" && (
            <Field label="Service Details">
              <Input
                value={f.description}
                onChange={set("description")}
                placeholder="What service was done…"
                required
              />
            </Field>
          )}

          {account === "delivery" && cat && cat !== "Petrol" && cat !== "Service" && (
            <>
              <Field label="Delivery Partner / Recipient">
                <Input
                  value={f.party}
                  onChange={set("party")}
                  placeholder="Partner name…"
                />
              </Field>
              <Field label="Route / Details">
                <Input
                  value={f.item}
                  onChange={set("item")}
                  placeholder="Morning route, fuel, bonus…"
                />
              </Field>
              <Field label="Description">
                <Input value={f.description} onChange={set("description")} />
              </Field>
            </>
          )}

          {account === "food" && cat && (
            <>
              {cat === "Chicken" && (
                <Field label="Chicken Details / Type">
                  <Input
                    value={f.item}
                    onChange={set("item")}
                    placeholder="Boneless, curry cut…"
                  />
                </Field>
              )}
              {cat === "Paneer" && (
                <Field label="Paneer Details / Type">
                  <Input
                    value={f.item}
                    onChange={set("item")}
                    placeholder="Fresh paneer, cubes…"
                  />
                </Field>
              )}
              {cat === "Fruits" && (
                <Field label="Fruit Name">
                  <Input value={f.item} onChange={set("item")} />
                </Field>
              )}
              {cat === "Vegetables" && (
                <Field label="Vegetable Name">
                  <Input value={f.item} onChange={set("item")} />
                </Field>
              )}
              {cat === "Others" && (
                <>
                  <Field label="What did you purchase?">
                    <Input value={f.description} onChange={set("description")} />
                  </Field>
                  <Field label="Product Name">
                    <Input value={f.item} onChange={set("item")} />
                  </Field>
                </>
              )}
              <Field label={qtyLabel}>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={f.quantity}
                  onChange={set("quantity")}
                />
              </Field>
            </>
          )}

          {cat && (
            <>
              <Field label="Amount (₹)">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={f.amount}
                  onChange={set("amount")}
                  required
                />
              </Field>
              <Field
                label={
                  account === "profit" || account === "delivery"
                    ? "Payment Date"
                    : "Purchase Date"
                }
              >
                <Input
                  type="date"
                  value={f.date}
                  onChange={set("date")}
                  required
                />
              </Field>
              {account === "food" && (
                <div className="md:col-span-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={f.usesReserve}
                      onChange={(e) =>
                        setF((p) => ({ ...p, usesReserve: e.target.checked }))
                      }
                    />
                    Deduct from Food 30% Reserve budget (leave unchecked for 70% Open budget)
                  </label>
                </div>
              )}
              {showUpload && (
                <Field
                  label="Bill Upload (optional)"
                  hint="PDF or image, up to 10 MB"
                >
                  <Input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </Field>
              )}
              <div className="md:col-span-2">
                <Field label="Notes (optional)">
                  <Textarea
                    rows={2}
                    value={f.notes}
                    onChange={set("notes")}
                  />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Button type="submit" disabled={busy}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {expense
                    ? "Save Changes"
                    : account === "delivery"
                      ? "OK / Save"
                      : "Save Expense"}
                </Button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
