import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { allDataQuery, currentSub } from "@/lib/data";
import { getActiveClients, rupee } from "@/lib/finance-utils";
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
  const list = activeClients
    .map((c) => {
      const pays = (clientData?.payments ?? []).filter(
        (p) => p.client_id === c.id
      );
      const balance = pays.reduce((s, p) => s + Number(p.balance_amount), 0);
      const paid = pays.reduce((s, p) => s + Number(p.paid_amount), 0);
      const total = pays.reduce((s, p) => s + Number(p.total_amount), 0);
      const sub = currentSub(clientData!, c.id);
      return { client: c, sub, balance, paid, total };
    })
    .filter(
      (x) =>
        x.balance > 0 &&
        `${x.client.name} ${x.client.code} ${x.client.phone}`
          .toLowerCase()
          .includes(q.toLowerCase())
    );

  const selected = list.find((x) => x.client.id === sel);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Balance Payment"
        subtitle="Active clients with outstanding balance. Enter Paid Amount and manual split amounts below."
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
                    status={
                      item.paid > 0 ? "Partially Paid" : "Pending"
                    }
                  />
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {item.client.code} · {item.client.phone}
                  {item.sub
                    ? ` · ${item.sub.meals.map((m) => m.meal).join(" + ")}`
                    : ""}
                </div>
                <div className="mt-1 text-sm">
                  Balance{" "}
                  <b className="text-destructive">{rupee(item.balance)}</b>
                </div>
              </button>
            ))}
            {!list.length && (
              <Empty>No active clients with outstanding balance.</Empty>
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
