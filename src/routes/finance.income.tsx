import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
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
  Empty,
  Field,
  PageHeader,
  SchemaSetupNotice,
  StatCard,
} from "@/components/finance/FinanceUi";
import { ddmmyyyy, rupee } from "@/lib/finance-utils";
import { todayISO } from "@/lib/schedule";
import {
  addManualIncome,
  removeManualIncome,
  updateManualIncome,
  useFinanceData,
  useInvalidateFinance,
  type ManualIncomeRow,
} from "@/lib/finance-data";

export const Route = createFileRoute("/finance/income")({
  head: () => ({ meta: [{ title: "Income Entry — TFBC Meal Box" }] }),
  component: IncomeEntryPage,
});

function IncomeEntryPage() {
  const { data: fin } = useFinanceData();
  const invalidate = useInvalidateFinance();
  const [kind, setKind] = useState<"receivable" | "received">("receivable");
  const [f, setF] = useState({
    party: "",
    description: "",
    expected: "",
    received: "",
    date: todayISO(),
    notes: "",
  });
  const [editing, setEditing] = useState<ManualIncomeRow | null>(null);
  const [removing, setRemoving] = useState<ManualIncomeRow | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const activeRows = (fin?.manualIncome ?? []).filter(
    (d) => d.status === "active"
  );
  const pending = activeRows.filter((d) => d.kind === "receivable");
  const received = activeRows.filter((d) => d.kind === "received");
  const useFallback = Boolean(fin?.needsSchemaSetup);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.party.trim()) {
      toast.error("Company / client name is required");
      return;
    }
    setBusy(true);
    try {
      await addManualIncome(
        {
          kind,
          party: f.party.trim(),
          description: f.description,
          expected_amount: Number(f.expected) || 0,
          received_amount: Number(f.received) || 0,
          entry_date: f.date,
          notes: f.notes,
        },
        useFallback
      );
      toast.success("Income entry saved");
      setF({
        party: "",
        description: "",
        expected: "",
        received: "",
        date: todayISO(),
        notes: "",
      });
      invalidate();
    } catch (err) {
      toast.error((err as Error).message || "Failed to save income entry");
    } finally {
      setBusy(false);
    }
  }

  async function markReceived(id: string, expected: number) {
    try {
      await updateManualIncome(
        id,
        { kind: "received", received_amount: expected },
        useFallback
      );
      toast.success("Marked received");
      invalidate();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function saveEdit() {
    if (!editing || busy) return;
    setBusy(true);
    try {
      await updateManualIncome(
        editing.id,
        {
          kind: editing.kind,
          party: editing.party,
          description: editing.description,
          expected_amount: Number(editing.expected_amount) || 0,
          received_amount: Number(editing.received_amount) || 0,
          entry_date: editing.entry_date,
          notes: editing.notes,
        },
        useFallback
      );
      toast.success("Income entry updated");
      setEditing(null);
      invalidate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove() {
    if (!removing || !reason.trim() || busy) return;
    setBusy(true);
    try {
      await removeManualIncome(removing.id, reason.trim(), useFallback);
      toast.success("Income entry removed");
      setRemoving(null);
      setReason("");
      invalidate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const actions = (r: ManualIncomeRow, pend: boolean) => (
    <div className="flex flex-wrap items-center gap-1">
      {pend && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => markReceived(r.id, Number(r.expected_amount))}
        >
          Mark received
        </Button>
      )}
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={() => setEditing({ ...r })}
      >
        <Pencil className="h-4 w-4" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8 text-destructive"
        onClick={() => setRemoving(r)}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );

  const list = (rows: ManualIncomeRow[], pend: boolean) => (
    <>
      <div className="divide-y md:hidden">
        {rows.map((r) => (
          <article className="py-3" key={r.id}>
            <p className="break-words font-semibold">{r.party}</p>
            <p className="text-xs text-muted-foreground">
              {ddmmyyyy(r.entry_date)}
            </p>
            <p className="break-words text-sm">{r.description}</p>
            <p className="my-2 text-sm">
              Expected {rupee(r.expected_amount)} · Received{" "}
              {rupee(r.received_amount)}
            </p>
            {actions(r, pend)}
          </article>
        ))}
      </div>
      <div className="hidden overflow-x-auto md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Company / Client</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Expected</TableHead>
              <TableHead className="text-right">Received</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{ddmmyyyy(r.entry_date)}</TableCell>
                <TableCell className="font-medium">{r.party}</TableCell>
                <TableCell>{r.description}</TableCell>
                <TableCell className="text-right">
                  {rupee(r.expected_amount)}
                </TableCell>
                <TableCell className="text-right">
                  {rupee(r.received_amount)}
                </TableCell>
                <TableCell>{actions(r, pend)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Income Entry"
        subtitle="Manual income is tracked separately and is never automatically split into the accounts."
      />
      <SchemaSetupNotice needsSchemaSetup={fin?.needsSchemaSetup} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Payments to be Received"
          value={rupee(
            pending.reduce(
              (s, r) =>
                s + (Number(r.expected_amount) - Number(r.received_amount)),
              0
            )
          )}
          tone="dark"
        />
        <StatCard
          label="Payments Already Received"
          value={rupee(
            received.reduce((s, r) => s + Number(r.received_amount), 0)
          )}
          tone="primary"
        />
      </div>

      <Card className="mb-6 rounded-2xl border p-6 shadow-sm">
        <Tabs
          value={kind}
          onValueChange={(v) => setKind(v as "receivable" | "received")}
        >
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="receivable">
              Payments to be Received
            </TabsTrigger>
            <TabsTrigger value="received">
              Payments Already Received
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <form onSubmit={save} className="mt-4 grid gap-4 md:grid-cols-3">
          <Field label="Company / Client Name">
            <Input
              value={f.party}
              onChange={(e) => setF({ ...f, party: e.target.value })}
            />
          </Field>
          <Field label="Description">
            <Input
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
          <Field label="Date">
            <Input
              type="date"
              value={f.date}
              onChange={(e) => setF({ ...f, date: e.target.value })}
            />
          </Field>
          <Field label="Expected Amount (₹)">
            <Input
              type="number"
              min="0"
              value={f.expected}
              onChange={(e) => setF({ ...f, expected: e.target.value })}
            />
          </Field>
          <Field label="Received Amount (₹)">
            <Input
              type="number"
              min="0"
              value={f.received}
              onChange={(e) => setF({ ...f, received: e.target.value })}
            />
          </Field>
          <Field label="Notes">
            <Textarea
              rows={1}
              value={f.notes}
              onChange={(e) => setF({ ...f, notes: e.target.value })}
            />
          </Field>
          <div>
            <Button type="submit" disabled={busy}>
              Save Entry
            </Button>
          </div>
        </form>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-2xl border p-4 shadow-sm">
          <h3 className="mb-2 font-semibold">Pending receivables</h3>
          {list(pending, true)}
          {!pending.length && <Empty>None</Empty>}
        </Card>
        <Card className="rounded-2xl border p-4 shadow-sm">
          <h3 className="mb-2 font-semibold">Received</h3>
          {list(received, false)}
          {!received.length && <Empty>None</Empty>}
        </Card>
      </div>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Income Entry</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid gap-3">
              <Field label="Company / Client Name">
                <Input
                  value={editing.party}
                  onChange={(e) =>
                    setEditing({ ...editing, party: e.target.value })
                  }
                />
              </Field>
              <Field label="Description">
                <Input
                  value={editing.description}
                  onChange={(e) =>
                    setEditing({ ...editing, description: e.target.value })
                  }
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Expected (₹)">
                  <Input
                    type="number"
                    min="0"
                    value={editing.expected_amount}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        expected_amount: Number(e.target.value) || 0,
                      })
                    }
                  />
                </Field>
                <Field label="Received (₹)">
                  <Input
                    type="number"
                    min="0"
                    value={editing.received_amount}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        received_amount: Number(e.target.value) || 0,
                      })
                    }
                  />
                </Field>
              </div>
              <Field label="Date">
                <Input
                  type="date"
                  value={editing.entry_date}
                  onChange={(e) =>
                    setEditing({ ...editing, entry_date: e.target.value })
                  }
                />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={saveEdit} disabled={busy}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove income entry?</DialogTitle>
          </DialogHeader>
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
