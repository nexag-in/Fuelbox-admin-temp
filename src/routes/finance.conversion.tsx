import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { allDataQuery, subStatus } from "@/lib/data";
import { ddmmyyyy, getActiveClients } from "@/lib/finance-utils";
import { todayISO } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import {
  Empty,
  PageHeader,
  SchemaSetupNotice,
} from "@/components/finance/FinanceUi";
import { ManualPaymentEntryCard } from "@/components/finance/ManualPaymentEntryCard";
import { useFinanceData } from "@/lib/finance-data";

export const Route = createFileRoute("/finance/conversion")({
  head: () => ({
    meta: [{ title: "Trial / Package Conversion — TFBC Meal Box" }],
  }),
  component: ConversionPage,
});

function ConversionPage() {
  const { data: clientData } = useQuery(allDataQuery);
  const { data: fin } = useFinanceData();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const today = todayISO();

  const activeSet = new Set(
    (clientData ? getActiveClients(clientData, today) : []).map((c) => c.id)
  );
  const trials = (clientData?.subs ?? [])
    .filter(
      (s) =>
        s.type === "trial" &&
        s.status !== "converted" &&
        subStatus(s, today) === "active" &&
        activeSet.has(s.client_id)
    )
    .map((s) => ({
      sub: s,
      client: clientData!.clients.find((c) => c.id === s.client_id)!,
    }))
    .filter(
      ({ client }) =>
        client &&
        `${client.name} ${client.code} ${client.phone}`
          .toLowerCase()
          .includes(q.toLowerCase())
    );

  const selected = trials.find((t) => t.sub.id === sel);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Trial / Package Conversion"
        subtitle="Active trial clients ready to convert. Record converted package payment & manual split below."
      />
      <SchemaSetupNotice needsSchemaSetup={fin?.needsSchemaSetup} />

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <Card className="rounded-2xl border p-4 shadow-sm">
          <Input
            placeholder="Search trial clients"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="mt-3 max-h-[60vh] space-y-2 overflow-y-auto">
            {trials.map(({ sub, client }) => (
              <button
                key={sub.id}
                onClick={() => setSel(sub.id)}
                className={cn(
                  "w-full rounded-xl border p-3 text-left text-sm transition-colors hover:bg-secondary",
                  sel === sub.id && "border-primary bg-accent"
                )}
              >
                <div className="font-semibold">{client.name}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {client.code} · {sub.duration_days}-day trial ·{" "}
                  {sub.meals.map((m) => m.meal).join(" + ")} ·{" "}
                  {ddmmyyyy(sub.start_date)}
                </div>
              </button>
            ))}
            {!trials.length && <Empty>No active trial plans found.</Empty>}
          </div>
        </Card>

        <div>
          {selected && clientData ? (
            <ManualPaymentEntryCard
              key={selected.sub.id}
              clientData={clientData}
              preselectedClientId={selected.client.id}
              fixedKind="package"
              submitLabel="OK / Save Package Split"
              onDone={() => setSel(null)}
            />
          ) : (
            <Card className="rounded-2xl border p-6 shadow-sm">
              <Empty>
                Select an active trial client to record a package split.
              </Empty>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
