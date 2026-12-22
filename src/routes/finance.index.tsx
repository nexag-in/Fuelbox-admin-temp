import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Banknote,
  Box,
  Layers,
  Package,
  Pencil,
  PiggyBank,
  Receipt,
  ShoppingBasket,
  Trash2,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { allDataQuery } from "@/lib/data";
import { todayISO } from "@/lib/schedule";
import {
  ddmmyyyy,
  getActiveClients,
  inDateBounds,
  rupee,
} from "@/lib/finance-utils";
import {
  computeAccountSummary,
  useFinanceData,
  useRealtimeFinanceSync,
  type FinanceAllocationRow,
} from "@/lib/finance-data";
import {
  Empty,
  FinancePeriodBar,
  formatFinanceFilterLabel,
  PageHeader,
  SchemaSetupNotice,
  StatCard,
  useFinanceDateFilter,
} from "@/components/finance/FinanceUi";
import {
  AllocationDeleteDialog,
  AllocationEditDialog,
} from "@/components/finance/AllocationDialogs";
import { ManualPaymentEntryCard } from "@/components/finance/ManualPaymentEntryCard";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/finance/")({
  head: () => ({
    meta: [{ title: "Finance — TFBC Meal Box" }],
  }),
  component: FinanceOverviewPage,
});

function FinanceOverviewPage() {
  const { data: clientData } = useQuery(allDataQuery);
  const { data: fin } = useFinanceData();
  const [filter, setFilter] = useFinanceDateFilter("all");
  const [editing, setEditing] = useState<FinanceAllocationRow | null>(null);
  const [deleting, setDeleting] = useState<FinanceAllocationRow | null>(null);
  useRealtimeFinanceSync(!fin?.needsSchemaSetup);

  const p = computeAccountSummary(fin, "product", filter);
  const f = computeAccountSummary(fin, "profit", filter);
  const fd = computeAccountSummary(fin, "food", filter);
  const dlv = computeAccountSummary(fin, "delivery", filter);

  const activeAllocs = (fin?.allocations ?? []).filter(
    (a) =>
      a.status === "active" &&
      a.active &&
      inDateBounds(a.payment_date, filter.from, filter.to)
  );
  const activeExps = (fin?.expenses ?? []).filter(
    (e) =>
      e.status === "active" &&
      inDateBounds(e.expense_date, filter.from, filter.to)
  );
  const sumKind = (k?: string) =>
    activeAllocs
      .filter((x) => !k || x.kind === k)
      .reduce((s, x) => s + Number(x.paid_amount), 0);

  const today = todayISO();
  const activeClients = clientData ? getActiveClients(clientData, today) : [];
  const totalBoxes = activeAllocs.reduce((s, x) => s + Number(x.boxes || 0), 0);
  const filterLabel = formatFinanceFilterLabel(filter);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Finance Dashboard"
        subtitle={
          filter.from || filter.to
            ? `Filtered: ${filterLabel}. Manual split entries sync across every Finance sub-dashboard.`
            : "Live totals across all Finance accounts. Manual split entries sync across every Finance sub-dashboard."
        }
        actions={<FinancePeriodBar value={filter} onChange={setFilter} />}
      />

      <SchemaSetupNotice needsSchemaSetup={fin?.needsSchemaSetup} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          tone="primary"
          label="Client Payments Received"
          value={rupee(sumKind())}
          icon={Banknote}
        />
        <StatCard
          label="Product Material Balance"
          value={rupee(p.balance)}
          icon={Package}
        />
        <StatCard
          label="Profit Balance"
          value={rupee(f.balance)}
          icon={PiggyBank}
        />
        <StatCard
          label="Food Material Balance"
          value={rupee(fd.balance)}
          icon={ShoppingBasket}
          hint={`Open: ${rupee(fd.foodOpenBalance)} · Reserve: ${rupee(fd.foodReserveBalance)}`}
        />
        <StatCard
          label="Delivery Balance"
          value={rupee(dlv.balance)}
          icon={Truck}
        />
        <StatCard
          tone="dark"
          label="Business Expenses"
          value={rupee(activeExps.reduce((s, e) => s + Number(e.amount), 0))}
          icon={Receipt}
        />
        <StatCard
          label="Trial Payments"
          value={rupee(sumKind("trial"))}
          icon={Wallet}
        />
        <StatCard
          label="Package Payments"
          value={rupee(sumKind("package"))}
          icon={Layers}
        />
        <StatCard
          label="Active Clients"
          value={activeClients.length}
          icon={Users}
        />
        <StatCard label="Total Meal Boxes" value={totalBoxes} icon={Box} />
      </div>

      {clientData && <ManualPaymentEntryCard clientData={clientData} />}

      <Card className="rounded-2xl border p-5 shadow-sm">
        <h3 className="mb-3 text-lg font-bold">
          Recent Finance Split Entries
        </h3>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Txn ID</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Product</TableHead>
                <TableHead className="text-right">Delivery</TableHead>
                <TableHead className="text-right">Profit</TableHead>
                <TableHead className="text-right">Food 70%</TableHead>
                <TableHead className="text-right">Food 30%</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeAllocs.slice(0, 10).map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{ddmmyyyy(a.payment_date)}</TableCell>
                  <TableCell className="font-mono text-xs">{a.txn_id}</TableCell>
                  <TableCell className="font-medium">
                    {a.client_name}{" "}
                    {a.client_code && (
                      <span className="font-mono text-xs text-muted-foreground">
                        ({a.client_code})
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="capitalize">{a.kind}</TableCell>
                  <TableCell className="text-right font-semibold">
                    {rupee(a.paid_amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(a.product_amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(a.delivery_amount ?? 0)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(a.profit_amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(a.food_open_amount)}
                  </TableCell>
                  <TableCell className="text-right">
                    {rupee(a.food_reserve_amount)}
                  </TableCell>
                  <TableCell>{a.method}</TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        title={`Edit ${a.txn_id}`}
                        aria-label={`Edit ${a.txn_id}`}
                        onClick={() => setEditing(a)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive"
                        title={`Delete ${a.txn_id}`}
                        aria-label={`Delete ${a.txn_id}`}
                        onClick={() => setDeleting(a)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {!activeAllocs.length && (
          <Empty>
            No manual finance split entries saved yet. Use the form above to record one.
          </Empty>
        )}
      </Card>

      <AllocationEditDialog
        entry={editing}
        onClose={() => setEditing(null)}
        useFallback={Boolean(fin?.needsSchemaSetup)}
      />
      <AllocationDeleteDialog
        entry={deleting}
        onClose={() => setDeleting(null)}
        useFallback={Boolean(fin?.needsSchemaSetup)}
      />
    </div>
  );
}
