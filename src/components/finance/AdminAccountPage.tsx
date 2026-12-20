import { useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  AccountDashboard,
  AccountExcel,
  ExpenseHistory,
} from "./AccountViews";
import { ExpenseForm } from "./ExpenseForm";
import { FoodDailyCheckBanner } from "./FoodDailyCheckBanner";
import { FinancePeriodBar, SchemaSetupNotice, useFinanceDateFilter } from "./FinanceUi";
import { rupee, type FinAccount } from "@/lib/finance-utils";
import {
  computeAccountSummary,
  setOpeningBalance,
  useFinanceData,
  useInvalidateFinance,
} from "@/lib/finance-data";

export function AdminAccountPage({ account }: { account: FinAccount }) {
  const { data: fin } = useFinanceData();
  const [filter, setFilter] = useFinanceDateFilter("all");
  const s = computeAccountSummary(fin, account, filter);
  const [ob, setOb] = useState("");
  const [busy, setBusy] = useState(false);
  const invalidate = useInvalidateFinance();

  async function saveOpening() {
    if (busy) return;
    setBusy(true);
    try {
      await setOpeningBalance(
        account,
        Number(ob) || 0,
        Boolean(fin?.needsSchemaSetup)
      );
      toast.success("Opening balance updated");
      setOb("");
      invalidate();
    } catch (err) {
      toast.error((err as Error).message || "Failed to save opening balance");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <SchemaSetupNotice needsSchemaSetup={fin?.needsSchemaSetup} />
      {account === "food" && (
        <div className="mb-4">
          <FoodDailyCheckBanner />
        </div>
      )}
      <Tabs defaultValue="dash">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <TabsList className="flex-wrap">
            <TabsTrigger value="dash">Dashboard</TabsTrigger>
            <TabsTrigger value="history">Transactions</TabsTrigger>
            <TabsTrigger value="add">Add Expense</TabsTrigger>
            <TabsTrigger value="excel">Excel</TabsTrigger>
          </TabsList>
          <FinancePeriodBar value={filter} onChange={setFilter} />
        </div>
        <TabsContent value="dash">
          <AccountDashboard account={account} filter={filter} />
          <Card className="mt-6 max-w-md rounded-2xl border p-5 shadow-sm">
            <h3 className="font-semibold">Opening balance</h3>
            <p className="text-sm text-muted-foreground">
              Base: {rupee(fin?.openingBalances[account] ?? 0)}
              {(filter.from || filter.to) ? ` · Period Opening: ${rupee(s.opening)}` : ""}
            </p>
            <div className="mt-3 flex gap-2">
              <Input
                type="number"
                placeholder="New opening balance"
                value={ob}
                onChange={(e) => setOb(e.target.value)}
              />
              <Button onClick={saveOpening} disabled={busy}>
                Save
              </Button>
            </div>
          </Card>
        </TabsContent>
        <TabsContent value="history">
          <ExpenseHistory account={account} externalFilter={filter} />
        </TabsContent>
        <TabsContent value="add">
          <ExpenseForm account={account} />
        </TabsContent>
        <TabsContent value="excel">
          <AccountExcel account={account} filter={filter} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
