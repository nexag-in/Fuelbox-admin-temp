import { useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  setFoodNoExpenseForDate,
  useFinanceData,
  useInvalidateFinance,
} from "@/lib/finance-data";
import { ddmmyyyy, rupee } from "@/lib/finance-utils";
import { todayISO } from "@/lib/schedule";

/**
 * Shown strictly on Food / Kitchen views ONLY (never on Delivery, Packaging/Product, or Profit).
 * Satisfies the EOD Kitchen/Food gate when no raw material purchase was made on `date`.
 */
export function FoodDailyCheckBanner({
  date = todayISO(),
}: {
  date?: string;
}) {
  const { data: fin } = useFinanceData();
  const invalidate = useInvalidateFinance();
  const [busy, setBusy] = useState(false);

  const foodExpsForDate = (fin?.expenses ?? []).filter(
    (e) =>
      e.status === "active" &&
      e.account === "food" &&
      e.expense_date.slice(0, 10) === date
  );
  const foodNoExpenseFlag = Boolean(
    fin?.dailyFoodChecks?.find((c) => c.check_date === date)?.no_expense
  );
  const done = foodExpsForDate.length > 0 || foodNoExpenseFlag;

  async function toggleNoExpense(nextVal: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      await setFoodNoExpenseForDate(
        date,
        nextVal,
        Boolean(fin?.needsSchemaSetup)
      );
      invalidate();
      toast.success(
        nextVal
          ? `Marked "No Expense Today / Nothing Bought" for ${ddmmyyyy(date)}`
          : `Cleared "No Expense Today" for ${ddmmyyyy(date)}`
      );
    } catch (err) {
      toast.error(
        (err as Error).message || "Failed to update daily food expense check"
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      className={
        done
          ? "rounded-2xl border-primary/40 bg-accent/60 p-4 shadow-sm"
          : "rounded-2xl border-warning/60 bg-warning/15 p-4 shadow-sm"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-sm">
          {done ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning-foreground" />
          )}
          <div>
            <div className="font-semibold text-foreground">
              Daily Food / Kitchen Expense Check · {ddmmyyyy(date)} (Unlocks EOD)
            </div>
            <div className="text-xs text-muted-foreground">
              {foodExpsForDate.length > 0
                ? `${foodExpsForDate.length} purchase(s) logged (${rupee(foodExpsForDate.reduce((s, e) => s + Number(e.amount), 0))}). EOD Food gate completed.`
                : foodNoExpenseFlag
                  ? 'Marked as "No Expense Today / Nothing Bought". EOD Food gate completed.'
                  : 'Required daily: Log Food expenses or click "No Expense Today / Nothing Bought".'}
            </div>
          </div>
        </div>

        {foodExpsForDate.length === 0 && (
          <div className="flex items-center gap-2">
            {foodNoExpenseFlag ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => toggleNoExpense(false)}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Undo No Expense
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => toggleNoExpense(true)}
              >
                <Ban className="h-3.5 w-3.5" /> No Expense Today / Nothing Bought
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
