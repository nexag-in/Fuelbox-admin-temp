import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { allDataQuery } from "@/lib/data";
import { activeClientMealNames, getActiveClients, rupee } from "@/lib/finance-utils";
import { todayISO } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import {
  Empty,
  PageHeader,
  SchemaSetupNotice,
  StatusBadge,
} from "@/components/finance/FinanceUi";
import { ManualPaymentEntryCard } from "@/components/finance/ManualPaymentEntryCard";
import { useFinanceData } from "@/lib/finance-data";

export const Route = createFileRoute("/finance/balance")({
  head: () => ({ meta: [{ title: "Balance Payment — TFBC Meal Box" }] }),
  component: BalancePage,
});

function BalancePage() {
  const { data: clientData } = useQuery(allDataQuery);
  const { data: fin } = useFinanceData();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const today = todayISO();

  const activeClients = clientData ? getActiveClients(clientData, today) : [];
  const finAllocs = (fin?.allocations ?? []).filter(
    (a) => a.status === "active" && a.active
  );
  const list = activeClients
    .map((c) => {
      const meals = clientData ? activeClientMealNames(clientData, c.id, today) : [];
      const allocs = finAllocs.filter((a) => a.client_id === c.id);
      const finPaid = allocs.reduce((s, a) => s + Number(a.paid_amount), 0);
      const balEntries = allocs.filter((a) => a.kind === "balance").length;
      return { client: c, meals, finPaid, entryCount: allocs.length, balEntries };
    })
    .filter((x) =>
      `${x.client.name} ${x.client.code} ${x.client.phone}`
        .toLowerCase()
        .includes(q.toLowerCase())
    );

  const selected = list.find((x) => x.client.id === sel);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Balance Payment"
        subtitle="Select an active client to record a Balance manual split entry inside Finance (completely separate from Clients tab payments)."
      />
      <SchemaSetupNotice needsSchemaSetup={fin?.needsSchemaSetup} />

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <Card className="rounded-2xl border p-4 shadow-sm">
          <Input
            placeholder="Search active client name or phone"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="mt-3 max-h-[60vh] space-y-2 overflow-y-auto">
            {list.map((item) => (
              <button
                key={item.client.id}
                onClick={() => setSel(item.client.id)}
                className={cn(
                  "w-full rounded-xl border p-3 text-left text-sm transition-colors hover:bg-secondary",
                  sel === item.client.id && "border-primary bg-accent"
                )}
              >
                <div className="flex justify-between gap-2">
                  <span className="font-semibold">{item.client.name}</span>
                  <StatusBadge
                    status={item.finPaid > 0 ? "Paid" : "No Entry"}
                  />
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {item.client.code} · {item.client.phone}
                  {item.meals.length ? ` · ${item.meals.join(" + ")}` : ""}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Finance Recorded:{" "}
                  <b className="text-foreground">{rupee(item.finPaid)}</b>
                  {item.entryCount > 0 ? ` (${item.entryCount} entries)` : ""}
                </div>
              </button>
            ))}
            {!list.length && (
              <Empty>No active clients found.</Empty>
            )}
          </div>
        </Card>

        <div>
          {selected && clientData ? (
            <ManualPaymentEntryCard
              key={selected.client.id}
              clientData={clientData}
              preselectedClientId={selected.client.id}
              fixedKind="balance"
              submitLabel="OK / Save Balance Split"
              onDone={() => setSel(null)}
            />
          ) : (
            <Card className="rounded-2xl border p-6 shadow-sm">
              <Empty>
                Select an active client to record a balance payment split.
              </Empty>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
