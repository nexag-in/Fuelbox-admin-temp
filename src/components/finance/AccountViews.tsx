import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  FileText,
  Landmark,
  Pencil,
  ReceiptText,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Textarea } from "@/components/ui/textarea";
import {
  DateFilter,
  Empty,
  FinancePeriodBar,
  formatFinanceFilterLabel,
  PageHeader,
  StatCard,
  StatusBadge,
} from "./FinanceUi";
import {
  ACCOUNT_LABEL,
  ddmmyyyy,
  formatExpenseDetails,
  inDateBounds,
  inRange,
  isProfitLinkedExpenseFor,
  rangeDates,
  rupee,
  type FinAccount,
  type FinanceDateFilter,
  type RangeKey,
} from "@/lib/finance-utils";
import {
  computeAccountSummary,
  removeFinanceExpense,
  useFinanceData,
  useInvalidateFinance,
  type FinanceExpenseRow,
} from "@/lib/finance-data";
import { accountWorkbook, allocAmount } from "@/lib/finance-reports";
import { downloadWorkbook } from "@/lib/finance-excel";
import { ExpenseForm } from "./ExpenseForm";

export function AccountDashboard({
  account,
  title,
  filter,
  onFilterChange,
}: {
  account: FinAccount;
  title?: string;
  filter?: FinanceDateFilter;
  onFilterChange?: (next: FinanceDateFilter) => void;
}) {
  const { data: fin } = useFinanceData();
  const s = computeAccountSummary(fin, account, filter);
  const allocs = useMemo(
    () =>
      (fin?.allocations ?? []).filter((a) =>
        inDateBounds(a.payment_date, filter?.from, filter?.to)
      ),
    [fin?.allocations, filter?.from, filter?.to]
  );
  const exps = useMemo(
    () =>
      (fin?.expenses ?? []).filter(
        (e) =>
          e.account === account &&
          inDateBounds(e.expense_date, filter?.from, filter?.to)
      ),
    [fin?.expenses, account, filter?.from, filter?.to]
  );

  const recentExpsList = useMemo(
    () =>
      (fin?.expenses ?? []).filter(
        (e) =>
          e.status === "active" &&
          inDateBounds(e.expense_date, filter?.from, filter?.to) &&
          (e.account === account ||
            ((account === "food" || account === "product") &&
              isProfitLinkedExpenseFor(e, account)))
      ),
    [fin?.expenses, account, filter?.from, filter?.to]
  );

  const monthly = useMemo(() => {
    const m: Record<
      string,
      { month: string; received: number; expenses: number }
    > = {};
    const add = (d: string, k: "received" | "expenses", v: number) => {
      const key = d.slice(0, 7);
      m[key] ??= { month: key, received: 0, expenses: 0 };
      m[key][k] += v;
    };
    allocs
      .filter((a) => a.active && a.status === "active")
      .forEach((a) =>
        add(a.payment_date, "received", allocAmount(a, account))
      );
    exps
      .filter((e) => e.status === "active")
      .forEach((e) => add(e.expense_date, "expenses", Number(e.amount)));
    return Object.values(m)
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-12);
  }, [allocs, exps, account]);

  const isProfit = account === "profit";
  const periodHint = filter && (filter.from || filter.to)
    ? `Filtered: ${formatFinanceFilterLabel(filter)}`
    : "Live balance – updates automatically when payments or expenses are recorded.";

  return (
    <div>
      <PageHeader
        title={title ?? `${ACCOUNT_LABEL[account]} Dashboard`}
        subtitle={periodHint}
        {...(filter && onFilterChange
          ? { actions: <FinancePeriodBar value={filter} onChange={onFilterChange} /> }
          : {})}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          tone="primary"
          label={isProfit ? "Available Profit Balance" : "Available Balance"}
          value={rupee(s.balance)}
          icon={Wallet}
          hint="Opening + Received − Expenses"
        />
        <StatCard
          label="Opening Balance"
          value={rupee(s.opening)}
          icon={Landmark}
        />
        <StatCard
          label={isProfit ? "Total Profit Allocated" : "Total Amount Received"}
          value={rupee(s.allocated)}
          icon={ArrowDownRight}
        />
        <StatCard
          label={
            isProfit
              ? "Total Profit Expenses"
              : account === "food"
                ? "Total Food Expenses"
                : "Total Expenses"
          }
          value={rupee(s.expenses)}
          icon={ArrowUpRight}
        />
        <StatCard
          label={isProfit ? "Total Expenses (entries)" : "Total Purchases"}
          value={s.purchases}
          icon={ReceiptText}
        />
      </div>

      {account === "food" && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <StatCard
            label="Food 70% Open Balance"
            value={rupee(s.foodOpenBalance)}
            hint={`Allocated ${rupee(s.foodOpenAllocated)} − Open Expenses ${rupee(s.foodOpenExpenses)}`}
          />
          <StatCard
            label="Food 30% Reserve Balance"
            value={rupee(s.foodReserveBalance)}
            hint={`Allocated ${rupee(s.foodReserveAllocated)} − Reserve Expenses ${rupee(s.foodReserveExpenses)}`}
          />
        </div>
      )}

      <Card className="mt-6 rounded-2xl border p-5 shadow-sm">
        <h3 className="mb-4 font-semibold">Monthly received vs expenses</h3>
        <div className="h-72">
          <ResponsiveContainer>
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" fontSize={12} />
              <YAxis
                fontSize={12}
                tickFormatter={(v) => `₹${Number(v) / 1000}k`}
              />
              <Tooltip formatter={(v) => rupee(v as number)} />
              <Bar
                dataKey="received"
                name="Received"
                fill="var(--chart-1)"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="expenses"
                name="Expenses"
                fill="var(--chart-3)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="rounded-2xl border p-5 shadow-sm">
          <h3 className="mb-3 font-semibold">Recent incoming allocations</h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Txn</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {allocs
                .filter(
                  (a) =>
                    a.active &&
                    a.status === "active" &&
                    allocAmount(a, account) > 0
                )
                .slice(0, 8)
                .map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>{ddmmyyyy(a.payment_date)}</TableCell>
                    <TableCell className="font-medium">
                      {a.client_name || "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {a.txn_id}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {rupee(allocAmount(a, account))}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
          {!allocs.some(
            (a) =>
              a.active && a.status === "active" && allocAmount(a, account) > 0
          ) && <Empty>No allocations yet.</Empty>}
        </Card>

        <Card className="rounded-2xl border p-5 shadow-sm">
          <h3 className="mb-3 font-semibold">Recent expenses</h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Details</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentExpsList
                .slice(0, 8)
                .map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>{ddmmyyyy(e.expense_date)}</TableCell>
                    <TableCell>
                      {e.category}
                      {e.account === "profit" && account !== "profit" && (
                        <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-foreground">
                          Profit
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-40 truncate">
                      {formatExpenseDetails(e)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      {rupee(e.amount)}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
          {recentExpsList.length === 0 && (
            <Empty>No expenses yet.</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}

export function ExpenseHistory({
  account,
  title,
  externalFilter,
}: {
  account: FinAccount;
  title?: string;
  externalFilter?: FinanceDateFilter;
}) {
  const { data: fin } = useFinanceData();
  const exps = (fin?.expenses ?? []).filter(
    (e) =>
      e.account === account ||
      ((account === "food" || account === "product") &&
        isProfitLinkedExpenseFor(e, account))
  );
  const [q, setQ] = useState("");
  const [range, setRange] = useState<RangeKey>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [editing, setEditing] = useState<FinanceExpenseRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const invalidate = useInvalidateFinance();

  const r = rangeDates(range, from, to);
  const rows = exps.filter(
    (e) =>
      inRange(e.expense_date, r) &&
      inDateBounds(e.expense_date, externalFilter?.from, externalFilter?.to) &&
      [e.category, e.party, e.item_name, e.description, e.txn_id]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase())
  );
  const total = rows
    .filter((e) => e.status === "active")
    .reduce((s, e) => s + Number(e.amount), 0);

  async function openBill(path: string) {
    const { data, error } = await supabase.storage
      .from("bills")
      .createSignedUrl(path, 60);
    if (error) {
      toast.error(error.message);
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  async function remove() {
    if (!removing || busy || !reason.trim()) return;
    setBusy(true);
    try {
      await removeFinanceExpense(
        removing,
        reason.trim(),
        Boolean(fin?.needsSchemaSetup)
      );
      toast.success("Expense removed and balance restored");
      setRemoving(null);
      setReason("");
      invalidate();
    } catch (err) {
      toast.error((err as Error).message || "Failed to remove expense");
    } finally {
      setBusy(false);
    }
  }

  const actions = (e: FinanceExpenseRow) =>
    e.status === "active" ? (
      <div className="flex shrink-0 gap-1">
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9"
          title="Edit expense"
          aria-label={`Edit ${e.txn_id}`}
          onClick={() => setEditing(e)}
        >
          <Pencil className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9 text-destructive"
          title="Remove expense"
          aria-label={`Remove ${e.txn_id}`}
          onClick={() => setRemoving(e.id)}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    ) : (
      <span title={e.removed_reason ?? ""}>
        <StatusBadge status="removed" />
      </span>
    );

  return (
    <div>
      <PageHeader
        title={title ?? `${ACCOUNT_LABEL[account]} – Expense History`}
        subtitle={`${rows.length} entries · Total ${rupee(total)}`}
      />
      <Card className="rounded-2xl border p-4 shadow-sm">
        <div className="mb-4 flex flex-wrap gap-2">
          <Input
            placeholder="Search category, supplier, item…"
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
        </div>

        <div className="divide-y md:hidden">
          {rows.map((e) => (
            <article key={e.id} className="py-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words font-semibold">
                    {e.category} · {rupee(e.amount)}
                  </p>
                  {([e.item_name, e.description, e.party].some(Boolean) ||
                    e.quantity == null) && (
                    <p className="break-words text-sm">
                      {[e.item_name, e.description, e.party]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {ddmmyyyy(e.expense_date)} · {e.txn_id}
                    {account === "food"
                      ? ` · ${e.uses_reserve ? "30% Reserve" : "70% Open"}`
                      : ""}
                  </p>
                  {e.quantity != null && (
                    <p className="text-sm">
                      {e.quantity} {e.unit}
                    </p>
                  )}
                  {e.notes && (
                    <p className="break-words text-sm text-muted-foreground">
                      {e.notes}
                    </p>
                  )}
                </div>
                {actions(e)}
              </div>
              {e.bill_path && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => {
                    if (e.bill_path) void openBill(e.bill_path);
                  }}
                >
                  <FileText className="h-4 w-4" /> View bill
                </Button>
              )}
            </article>
          ))}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Txn ID</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                {account !== "delivery" && (
                  <TableHead>
                    {account === "profit" ? "Paid To" : "Supplier"}
                  </TableHead>
                )}
                <TableHead>
                  {account === "delivery" ? "Details" : "Item / Reason"}
                </TableHead>
                {account === "food" && <TableHead>Budget</TableHead>}
                <TableHead>
                  {account === "delivery" ? "Liters / Qty" : "Qty"}
                </TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Bill</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((e) => (
                <TableRow
                  key={e.id}
                  className={e.status !== "active" ? "opacity-50" : ""}
                >
                  <TableCell className="font-mono text-xs">{e.txn_id}</TableCell>
                  <TableCell>{ddmmyyyy(e.expense_date)}</TableCell>
                  <TableCell>
                    {e.category}
                    {e.account === "profit" && account !== "profit" && (
                      <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-foreground">
                        Paid from Profit
                      </span>
                    )}
                  </TableCell>
                  {account !== "delivery" && (
                    <TableCell>{e.party || "—"}</TableCell>
                  )}
                  <TableCell className="max-w-48 truncate">
                    {(account === "delivery"
                      ? [e.item_name, e.description, e.party]
                      : [e.item_name, e.description]
                    )
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </TableCell>
                  {account === "food" && (
                    <TableCell className="text-xs">
                      {e.account === "profit"
                        ? "30% (Profit)"
                        : e.uses_reserve
                          ? "30% Reserve"
                          : "70% Open"}
                    </TableCell>
                  )}
                  <TableCell>
                    {e.quantity != null
                      ? `${e.quantity} ${e.unit ?? ""}`
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {rupee(e.amount)}
                  </TableCell>
                  <TableCell>
                    {e.bill_path ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (e.bill_path) void openBill(e.bill_path);
                        }}
                      >
                        <FileText className="h-4 w-4" />
                      </Button>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>{actions(e)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {!rows.length && <Empty>No expenses found.</Empty>}
      </Card>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit expense {editing?.txn_id}</DialogTitle>
          </DialogHeader>
          {editing && (
            <ExpenseForm
              key={editing.id}
              account={editing.account}
              expense={editing}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove expense?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            The balance will be restored and this entry will remain marked as
            removed in the audit trail.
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
              onClick={remove}
            >
              Confirm Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function AccountExcel({
  account,
  filter,
}: {
  account: FinAccount;
  filter?: FinanceDateFilter;
}) {
  const { data: fin } = useFinanceData();
  const s = computeAccountSummary(fin, account, filter);
  const allocs = (fin?.allocations ?? []).filter((a) =>
    inDateBounds(a.payment_date, filter?.from, filter?.to)
  );
  const exps = (fin?.expenses ?? []).filter((e) =>
    inDateBounds(e.expense_date, filter?.from, filter?.to)
  );
  const label = ACCOUNT_LABEL[account];

  return (
    <div>
      <PageHeader
        title={`${label} – Excel Reports`}
        subtitle="Multi-sheet .xlsx workbook with summary, allocations, categorized purchases and running balance."
      />
      <Card className="max-w-lg rounded-2xl border p-6 shadow-sm">
        <p className="mb-4 text-sm text-muted-foreground">
          Download {label} workbook including Summary, Incoming Allocations,
          Categorized Expenses and Complete Transaction History.
        </p>
        <Button
          disabled={!fin}
          onClick={() =>
            downloadWorkbook(
              accountWorkbook(account, s, allocs, exps),
              `TheFuelBox-${label.replace(/\s+/g, "")}.xlsx`
            )
          }
        >
          <Download className="h-4 w-4" /> Download {label} Excel
        </Button>
      </Card>
    </div>
  );
}
