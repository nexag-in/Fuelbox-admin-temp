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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  addFoodExpenseWithProfitFallback,
  computeAccountSummary,
  evaluateFoodExpenseFunding,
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
  subCategory: "",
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
  const profitSummary = computeAccountSummary(fin, "profit");
  const invalidate = useInvalidateFinance();

  const [f, setF] = useState(
    expense
      ? {
          category: expense.category,
          subCategory:
            expense.account === "profit" && expense.category === "Food Material"
              ? expense.description || ""
              : "",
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
  const [confirmFoodProfit, setConfirmFoodProfit] = useState<{
    fromFood70: number;
    fromProfit: number;
    payload: Parameters<typeof addFinanceExpense>[0];
  } | null>(null);

  const set =
    (k: keyof Omit<typeof f, "usesReserve">) =>
    (e: { target: { value: string } }) =>
      setF((p) => ({ ...p, [k]: e.target.value }));

  const cat = f.category;
  const isProfitFood = account === "profit" && cat === "Food Material";
  const isProfitProduct = account === "profit" && cat === "Product Material";
  const activeFoodCat = account === "food" ? cat : isProfitFood ? f.subCategory : "";

  const showUpload = account !== "food" && !isProfitFood;
  const qtyLabel =
    (account === "food" || isProfitFood) && ["Chicken", "Paneer"].includes(activeFoodCat)
      ? "Quantity (KG)"
      : "Quantity";
  const unit =
    account === "food" || isProfitFood
      ? ["Chicken", "Paneer"].includes(activeFoodCat)
        ? "KG"
        : activeFoodCat === "Eggs" || activeFoodCat === "Chapathi"
          ? "Nos"
          : ""
      : account === "product" || isProfitProduct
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
    if ((account === "product" || isProfitProduct) && (!f.party.trim() || !f.item.trim())) {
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
    if (account === "profit" && !isProfitFood && !isProfitProduct && !f.party.trim()) {
      toast.error("Paid To is required");
      return;
    }
    if (account === "profit" && cat === "Other Expenses" && !f.item.trim()) {
      toast.error("Enter the custom expense name");
      return;
    }
    if (isProfitFood && !f.subCategory) {
      toast.error("Select a Food Material item category");
      return;
    }
    if (
      (account === "food" || isProfitFood) &&
      ["Chicken", "Paneer", "Fruits", "Vegetables", "Others"].includes(activeFoodCat) &&
      !f.item.trim()
    ) {
      toast.error("Please fill in the item details");
      return;
    }
    if (f.quantity && Number(f.quantity) < 0) {
      toast.error("Quantity cannot be negative");
      return;
    }

    if (!expense) {
      if (account === "product" && amount > Math.max(0, s.balance) + 0.001) {
        toast.error("Insufficient balance. Cannot add this expense.");
        return;
      }
      if (account === "profit" && amount > Math.max(0, s.balance) + 0.001) {
        toast.error("Insufficient balance. Cannot add this expense.");
        return;
      }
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
        item_name:
          isDeliveryPetrol || isDeliveryService
            ? ""
            : isProfitFood
              ? [f.subCategory, f.item.trim()].filter(Boolean).join(" · ")
              : f.item.trim(),
        description: isDeliveryPetrol
          ? ""
          : isProfitFood
            ? f.description.trim() || f.subCategory
            : f.description.trim(),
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

      if (account === "food") {
        if (f.usesReserve) {
          if (amount > Math.max(0, s.foodReserveBalance) + 0.001) {
            toast.error("Insufficient amount to add this expense.");
            return;
          }
          const saved = await addFinanceExpense(payload, useFallback);
          toast.success(`Saved ${saved.txn_id} – ${rupee(amount)} deducted`);
        } else {
          const decision = evaluateFoodExpenseFunding({
            amount,
            foodOpenBalance: s.foodOpenBalance,
            profitBalance: profitSummary.balance,
          });
          if (decision.kind === "blocked") {
            toast.error(decision.message);
            return;
          }
          if (decision.kind === "needs_profit_confirm") {
            setConfirmFoodProfit({
              fromFood70: decision.fromFood70,
              fromProfit: decision.fromProfit,
              payload,
            });
            return;
          }
          const saved = await addFinanceExpense(payload, useFallback);
          toast.success(`Saved ${saved.txn_id} – ${rupee(amount)} deducted`);
        }
      } else {
        const saved = await addFinanceExpense(payload, useFallback);
        toast.success(
          isProfitFood
            ? `Saved ${saved.txn_id} – ${rupee(amount)} deducted from Profit & logged in Food Material`
            : isProfitProduct
              ? `Saved ${saved.txn_id} – ${rupee(amount)} deducted from Profit & logged in Product Material`
              : `Saved ${saved.txn_id} – ${rupee(amount)} deducted`
        );
      }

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

  async function confirmUseProfitForFood() {
    if (!confirmFoodProfit || !fin || busy) return;
    setBusy(true);
    try {
      const useFallback = Boolean(fin.needsSchemaSetup);
      const res = await addFoodExpenseWithProfitFallback({
        fin,
        input: confirmFoodProfit.payload,
        allowProfitFallback: true,
        useFallback,
      });
      toast.success(
        `Saved: ${rupee(res.paidFromFood)} from 70% Food + ${rupee(res.splitToProfit)} from 30% Profit`
      );
      setConfirmFoodProfit(null);
      setF({ ...emptyForm() });
      setFile(null);
      invalidate();
      onDone?.();
    } catch (err) {
      toast.error((err as Error).message || "Insufficient amount to add this expense.");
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
                    subCategory: "",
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

          {(account === "product" || isProfitProduct) && (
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

          {account === "profit" && cat && !isProfitFood && !isProfitProduct && (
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

          {isProfitFood && (
            <Field label="Select Food Category">
              <Select
                value={f.subCategory}
                onValueChange={(v) =>
                  setF((p) => ({ ...p, subCategory: v, item: "", description: "" }))
                }
              >
                <SelectTrigger className="bg-card">
                  <SelectValue placeholder="Choose food item…" />
                </SelectTrigger>
                <SelectContent>
                  {FOOD_CATEGORIES.map((fc) => (
                    <SelectItem key={fc} value={fc}>
                      {fc}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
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

          {(account === "food" || isProfitFood) && activeFoodCat && (
            <>
              {activeFoodCat === "Chicken" && (
                <Field label="Chicken Details / Type">
                  <Input
                    value={f.item}
                    onChange={set("item")}
                    placeholder="Boneless, curry cut…"
                  />
                </Field>
              )}
              {activeFoodCat === "Paneer" && (
                <Field label="Paneer Details / Type">
                  <Input
                    value={f.item}
                    onChange={set("item")}
                    placeholder="Fresh paneer, cubes…"
                  />
                </Field>
              )}
              {activeFoodCat === "Fruits" && (
                <Field label="Fruit Name">
                  <Input value={f.item} onChange={set("item")} />
                </Field>
              )}
              {activeFoodCat === "Vegetables" && (
                <Field label="Vegetable Name">
                  <Input value={f.item} onChange={set("item")} />
                </Field>
              )}
              {activeFoodCat === "Others" && (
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

      <Dialog
        open={Boolean(confirmFoodProfit)}
        onOpenChange={(v) => {
          if (!v && confirmFoodProfit) {
            setConfirmFoodProfit(null);
            toast.error("Insufficient amount to add this expense.");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Insufficient Balance in 70%</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-foreground">
            Insufficient balance in 70%. Do you want to use 30% (Profit) balance?
          </p>
          {confirmFoodProfit && (
            <div className="space-y-1.5 rounded-xl border bg-muted/50 p-3 text-xs">
              <div className="flex justify-between">
                <span>Remaining 70% Food Balance used (to ₹0):</span>
                <strong>{rupee(confirmFoodProfit.fromFood70)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Deducted from 30% (Profit) Balance:</span>
                <strong>{rupee(confirmFoodProfit.fromProfit)}</strong>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setConfirmFoodProfit(null);
                toast.error("Insufficient amount to add this expense.");
              }}
            >
              No / Cancel
            </Button>
            <Button disabled={busy} onClick={confirmUseProfitForFood}>
              Yes, Use 30% (Profit)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
