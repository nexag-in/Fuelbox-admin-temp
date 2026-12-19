import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, UtensilsCrossed } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DietTag, StatusTag } from "@/components/AppShell";
import { ActionDialogs, type DialogState } from "@/components/ActionDialogs";
import { ClientMenuDialog } from "@/components/ClientMenuDialog";
import {
  clientStatus,
  currentSub,
  skipsFor,
  sortClientsActiveFirst,
  type AllData,
  type Client,
} from "@/lib/data";
import { useClientMenus } from "@/lib/client-menus";
import { formatDate, inr } from "@/lib/schedule";

export function ClientTable({ data, on }: { data: AllData; on: string }) {
  const [q, setQ] = useState("");
  const [dlg, setDlg] = useState<DialogState>(null);
  const [menuClient, setMenuClient] = useState<Client | null>(null);
  const { data: menusData } = useClientMenus();

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return sortClientsActiveFirst(data, on).filter(
      (c) =>
        !s ||
        c.code.toLowerCase().includes(s) ||
        c.name.toLowerCase().includes(s) ||
        c.phone.includes(s)
    );
  }, [data, on, q]);

  return (
    <div className="rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <h2 className="text-xl font-bold">Clients</h2>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search ID, name or mobile"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>
      <div className="divide-y">
        {rows.length === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No clients yet.
          </p>
        )}
        {rows.map((c) => {
          const sub = currentSub(data, c.id);
          const pay =
            sub && data.payments.find((p) => p.subscription_id === sub.id);
          const status = clientStatus(data, c.id, on);
          const hasSavedMenu = Boolean(menusData?.byClientId[c.id]);
          return (
            <div
              key={c.id}
              className={`flex flex-col gap-3 p-4 lg:flex-row lg:items-center ${
                c.status === "inactive" ? "opacity-60" : ""
              }`}
            >
              <Link
                to="/clients/$id"
                params={{ id: c.id }}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <span className="rounded-lg bg-secondary px-2 py-1 font-mono text-xs font-semibold">
                  {c.code}
                </span>
                <div className="min-w-0">
                  <div className="truncate font-semibold">{c.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.phone}
                    {sub &&
                      ` · ${sub.type} · ${formatDate(sub.start_date)} → ${formatDate(sub.end_date)}`}
                  </div>
                </div>
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <StatusTag status={status} />
                <DietTag diet={c.diet_type} />
                {pay && pay.balance_amount > 0 && (
                  <span className="text-xs font-semibold text-destructive">
                    Due {inr(pay.balance_amount)}
                  </span>
                )}
                <Button
                  size="sm"
                  variant={hasSavedMenu ? "secondary" : "outline"}
                  onClick={() => setMenuClient(c)}
                >
                  <UtensilsCrossed className="size-3.5" />
                  Menu Update
                </Button>
                {sub?.type === "trial" && sub.status !== "converted" && (
                  <Button
                    size="sm"
                    onClick={() => setDlg({ kind: "convert", sub })}
                  >
                    Convert to Package
                  </Button>
                )}
                {sub?.type === "package" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDlg({ kind: "renew", sub })}
                  >
                    Renew
                  </Button>
                )}
                {sub && sub.status !== "converted" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setDlg({ kind: "skip", sub, skips: skipsFor(data, sub.id) })
                    }
                  >
                    Skip / Reject
                  </Button>
                )}
                {pay && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDlg({ kind: "pay", payment: pay })}
                  >
                    Payment
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDlg({ kind: "edit", client: c })}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDlg({ kind: "status", client: c })}
                >
                  {c.status === "inactive" ? "Reactivate" : "Inactive"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setDlg({ kind: "delete", client: c })}
                >
                  Delete
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      <ActionDialogs state={dlg} onClose={() => setDlg(null)} />
      {menuClient && (
        <ClientMenuDialog
          open={!!menuClient}
          onOpenChange={(o) => !o && setMenuClient(null)}
          client={menuClient}
          data={data}
        />
      )}
    </div>
  );
}
