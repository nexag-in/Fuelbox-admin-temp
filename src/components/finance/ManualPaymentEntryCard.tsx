import { useMemo, useState } from "react";
import { CheckCircle2, Loader2, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { Section } from "@/components/AppShell";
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
import { Field } from "./FinanceUi";
import { type AllData } from "@/lib/data";
import { todayISO } from "@/lib/schedule";
import {
  activeClientMealNames,
  getActiveClients,
  PAYMENT_METHODS,
  rupee,
} from "@/lib/finance-utils";
import {
  saveManualAllocation,
  useFinanceData,
  useInvalidateFinance,
} from "@/lib/finance-data";

export function ManualPaymentEntryCard({
  clientData,
  fixedKind,
  preselectedClientId,
  onDone,
  submitLabel = "OK / Save",
}: {
  clientData: AllData;
  fixedKind?: "trial" | "package" | "balance";
  preselectedClientId?: string;
  onDone?: () => void;
  submitLabel?: string;
}) {
  const { data: fin } = useFinanceData();
  const invalidate = useInvalidateFinance();
  const today = todayISO();

  const activeClients = useMemo(
    () => getActiveClients(clientData, today),
    [clientData, today]
  );

  const [clientId, setClientId] = useState<string>(preselectedClientId ?? "");
  const [customClientMode, setCustomClientMode] = useState(false);
  const [customClientName, setCustomClientName] = useState("");
  const [kind, setKind] = useState<"trial" | "package" | "balance">(
    fixedKind ?? "package"
  );
  const [paidAmount, setPaidAmount] = useState("");
  const [productAmount, setProductAmount] = useState("");
  const [deliveryAmount, setDeliveryAmount] = useState("");
  const [profitAmount, setProfitAmount] = useState("");
  const [foodOpenAmount, setFoodOpenAmount] = useState("");
  const [foodReserveAmount, setFoodReserveAmount] = useState("");
  const [boxes, setBoxes] = useState("");
  const [paymentDate, setPaymentDate] = useState(today);
  const [method, setMethod] = useState<string>("UPI");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const selectedClient = activeClients.find((c) => c.id === clientId) ?? null;

  const numPaid = Number(paidAmount) || 0;
  const numProduct = Number(productAmount) || 0;
  const numDelivery = Number(deliveryAmount) || 0;
  const numProfit = Number(profitAmount) || 0;
  const numFoodOpen = Number(foodOpenAmount) || 0;
  const numFoodReserve = Number(foodReserveAmount) || 0;
  const foodTotal = numFoodOpen + numFoodReserve;
  const splitSum = numProduct + numDelivery + numProfit + foodTotal;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmedCustomName = customClientName.trim();
    if (customClientMode) {
      if (!trimmedCustomName) {
        toast.error("Enter a custom client name");
        return;
      }
    } else if (!selectedClient) {
      toast.error("Select an active client or click + for custom client");
      return;
    }
    if (!(numPaid > 0)) {
      toast.error("Enter a valid Paid Amount");
      return;
    }
    if (
      numProduct < 0 ||
      numDelivery < 0 ||
      numProfit < 0 ||
      numFoodOpen < 0 ||
      numFoodReserve < 0
    ) {
      toast.error("Split amounts cannot be negative");
      return;
    }
    if (busy) return;
    setBusy(true);
    const targetName = customClientMode
      ? trimmedCustomName
      : selectedClient!.name;
    try {
      const saved = await saveManualAllocation(
        {
          clientId: customClientMode ? "" : selectedClient!.id,
          clientName: targetName,
          clientCode: customClientMode ? "" : selectedClient!.code,
          clientPhone: customClientMode ? "" : selectedClient!.phone,
          subscriptionId: null,
          paymentId: null,
          kind,
          boxes: boxes === "" ? 0 : Number(boxes) || 0,
          paidAmount: numPaid,
          productAmount: numProduct,
          deliveryAmount: numDelivery,
          profitAmount: numProfit,
          foodOpenAmount: numFoodOpen,
          foodReserveAmount: numFoodReserve,
          paymentDate,
          method,
          notes: notes.trim(),
        },
        Boolean(fin?.needsSchemaSetup)
      );
      invalidate();
      toast.success(
        `Saved ${saved.txn_id} for ${targetName} (${rupee(numPaid)})`
      );
      if (!preselectedClientId) {
        setClientId("");
        setCustomClientName("");
      }
      setPaidAmount("");
      setProductAmount("");
      setDeliveryAmount("");
      setProfitAmount("");
      setFoodOpenAmount("");
      setFoodReserveAmount("");
      setBoxes("");
      setNotes("");
      onDone?.();
    } catch (err) {
      toast.error((err as Error).message || "Failed to save entry");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      step="Main Finance Entry"
      title="Paid Amount & Manual Split"
      right={
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
          {activeClients.length} Active Clients
        </span>
      }
    >
      <form onSubmit={handleSave} className="space-y-5">
        <div className="grid gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <Field label={customClientMode ? "Custom Client Name" : "Active Client"}>
              <div className="flex items-center gap-2">
                {customClientMode ? (
                  <Input
                    placeholder="Type custom client name…"
                    className="bg-card"
                    value={customClientName}
                    onChange={(e) => setCustomClientName(e.target.value)}
                  />
                ) : (
                  <Select
                    value={clientId}
                    onValueChange={setClientId}
                    disabled={Boolean(preselectedClientId)}
                  >
                    <SelectTrigger className="bg-card">
                      <SelectValue placeholder="Choose active client…" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeClients.length === 0 ? (
                        <SelectItem value="__none" disabled>
                          No currently active clients
                        </SelectItem>
                      ) : (
                        activeClients.map((c) => {
                          const meals = activeClientMealNames(clientData, c.id, today);
                          return (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name} ({c.code}
                              {meals.length ? ` · ${meals.join(" + ")}` : ""}
                              )
                            </SelectItem>
                          );
                        })
                      )}
                    </SelectContent>
                  </Select>
                )}
                {!preselectedClientId && (
                  <Button
                    type="button"
                    variant={customClientMode ? "secondary" : "outline"}
                    size="icon"
                    className="shrink-0 bg-card"
                    title={
                      customClientMode
                        ? "Back to Active Clients list"
                        : "Add custom client name"
                    }
                    aria-label={
                      customClientMode
                        ? "Switch to active clients dropdown"
                        : "Add custom client"
                    }
                    onClick={() => setCustomClientMode((m) => !m)}
                  >
                    {customClientMode ? (
                      <Users className="h-4 w-4" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                  </Button>
                )}
              </div>
            </Field>
          </div>

          <Field label="Paid Amount (₹)">
            <Input
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
            />
          </Field>

          <Field label="Payment Type">
            <Select
              value={kind}
              onValueChange={(v) => setKind(v as "trial" | "package" | "balance")}
              disabled={Boolean(fixedKind)}
            >
              <SelectTrigger className="bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="trial">Trial</SelectItem>
                <SelectItem value="package">Package</SelectItem>
                <SelectItem value="balance">Balance</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>

        <div className="rounded-xl border bg-secondary/40 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">
                Manual Split Amounts (All Values Typed Manually)
              </p>
              <p className="text-xs text-muted-foreground">
                Values you enter are saved directly without auto-calculation or override.
              </p>
            </div>
            <div className="text-xs font-medium text-muted-foreground">
              Split Sum:{" "}
              <strong className="text-foreground">{rupee(splitSum)}</strong>
              {numPaid > 0 && splitSum !== numPaid && (
                <span className="ml-2 text-destructive">
                  (Diff: {rupee(numPaid - splitSum)})
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Product Material (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                className="bg-card"
                value={productAmount}
                onChange={(e) => setProductAmount(e.target.value)}
              />
            </Field>
            <Field label="Delivery (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                className="bg-card"
                value={deliveryAmount}
                onChange={(e) => setDeliveryAmount(e.target.value)}
              />
            </Field>
            <Field label="Profit (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                className="bg-card"
                value={profitAmount}
                onChange={(e) => setProfitAmount(e.target.value)}
              />
            </Field>
            <Field label="Food Material — 70% Open (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                className="bg-card"
                value={foodOpenAmount}
                onChange={(e) => setFoodOpenAmount(e.target.value)}
              />
            </Field>
            <Field label="Food Material — 30% Reserve (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                className="bg-card"
                value={foodReserveAmount}
                onChange={(e) => setFoodReserveAmount(e.target.value)}
              />
            </Field>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Food Material Total synced to Food Material dashboard:{" "}
            <strong className="text-foreground">{rupee(foodTotal)}</strong> (Open{" "}
            {rupee(numFoodOpen)} + Reserve {rupee(numFoodReserve)})
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Field label="Payment Date">
            <Input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
            />
          </Field>
          <Field label="Payment Method">
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger className="bg-card">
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
          <Field label="Boxes (Optional)">
            <Input
              type="number"
              min="0"
              placeholder="e.g. 26"
              value={boxes}
              onChange={(e) => setBoxes(e.target.value)}
            />
          </Field>
          <Field label="Notes">
            <Textarea
              rows={1}
              placeholder="Optional reference…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {submitLabel}
          </Button>
        </div>
      </form>
    </Section>
  );
}
