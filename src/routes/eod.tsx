import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Banknote,
  Box,
  CheckCircle2,
  Copy,
  Lock,
  Share2,
  TrendingUp,
  Unlock,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  FinancePeriodBar,
  StatCard,
  useFinanceDateFilter,
} from "@/components/finance/FinanceUi";
import { allDataQuery } from "@/lib/data";
import { computeEodReport } from "@/lib/eod-report";
import { useFinanceData, useRealtimeFinanceSync } from "@/lib/finance-data";
import { ddmmyyyy, rupee } from "@/lib/finance-utils";

export const Route = createFileRoute("/eod")({
  head: () => ({
    meta: [
      { title: "EOD Report — TFBC Meal Box" },
      {
        name: "description",
        content:
          "End-of-Day report with Delivery Status & Food Expense unlock gate and WhatsApp copy-ready summary.",
      },
    ],
  }),
  component: EodReportPage,
});

function EodReportPage() {
  const { data: clientData, isLoading, error } = useQuery(allDataQuery);
  const { data: finData } = useFinanceData();
  const [filter, setFilter] = useFinanceDateFilter("today");
  useRealtimeFinanceSync(!finData?.needsSchemaSetup);

  const summary = clientData
    ? computeEodReport(clientData, finData, filter)
    : null;

  function copyWhatsApp() {
    if (!summary) return;
    navigator.clipboard?.writeText(summary.whatsappText);
    toast.success("WhatsApp EOD Report copied to clipboard!");
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Operations
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-bold md:text-4xl">EOD Report</h1>
            {summary && (
              <Badge
                variant={summary.eodUnlocked ? "default" : "outline"}
                className={
                  summary.eodUnlocked
                    ? ""
                    : "border-warning/60 bg-warning/15 text-foreground"
                }
              >
                {summary.eodUnlocked ? (
                  <span className="inline-flex items-center gap-1">
                    <Unlock className="h-3 w-3" /> Unlocked
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Lock className="h-3 w-3" /> Locked
                  </span>
                )}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            End-of-Day summary unlocks automatically once Delivery Status &amp; Food / Kitchen Expense are completed.
          </p>
        </div>
        <FinancePeriodBar value={filter} onChange={setFilter} />
      </div>

      {isLoading && <p className="text-muted-foreground">Loading…</p>}
      {error && (
        <p className="text-destructive">Couldn&apos;t load EOD report data.</p>
      )}

      {summary && !summary.eodUnlocked && (
        <Card className="rounded-2xl border-warning/60 bg-warning/15 p-6 shadow-sm">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-card text-warning-foreground shadow-sm">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="mt-3 font-serif text-xl font-bold text-foreground">
              Complete this task to view today&apos;s EOD report
            </h2>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Both items below must be completed for{" "}
              <strong>{summary.dateLabel}</strong> (Food check date:{" "}
              <strong>{ddmmyyyy(summary.checkDate)}</strong>) before EOD totals
              and the WhatsApp summary become visible.
            </p>
          </div>

          <div className="mt-5 space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
              <div>
                <div className="font-semibold">1. Delivery Status Updated</div>
                <div className="text-xs text-muted-foreground">
                  {summary.allMealsUpdated
                    ? `All ${summary.totalScheduledDeliveries} scheduled box(es) updated.`
                    : `${summary.pendingMealsCount} pending meal(s) still need Delivered / Skipped / Rejected status.`}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={summary.allMealsUpdated ? "default" : "outline"}
                >
                  {summary.allMealsUpdated ? "Completed ✓" : "Pending"}
                </Badge>
                {!summary.allMealsUpdated && (
                  <Button size="sm" variant="outline" asChild>
                    <Link to="/status">Open Status</Link>
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
              <div>
                <div className="font-semibold">
                  2. Food / Kitchen Expense Updated
                </div>
                <div className="text-xs text-muted-foreground">
                  {summary.foodExpenseDone
                    ? summary.foodNoExpenseMarked
                      ? 'Marked as "No Expense Today / Nothing Bought".'
                      : `Food expense logged for ${ddmmyyyy(summary.checkDate)}.`
                    : 'Pending: Log Food purchases or click "No Expense Today / Nothing Bought" in Food Material or Kitchen Dashboard.'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={summary.foodExpenseDone ? "default" : "outline"}
                >
                  {summary.foodExpenseDone ? "Completed ✓" : "Pending"}
                </Badge>
                {!summary.foodExpenseDone && (
                  <>
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/kitchen">Open Kitchen</Link>
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/finance/food">Open Food Material</Link>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {summary && summary.eodUnlocked && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              tone="primary"
              label="Total Delivered Boxes"
              value={summary.deliveredTotal}
              icon={Box}
              hint={`B: ${summary.deliveredBreakfast} · L: ${summary.deliveredLunch} · D: ${summary.deliveredDinner}`}
            />
            <StatCard
              label="Payments Received"
              value={rupee(summary.paymentsReceived)}
              icon={Banknote}
              hint={`Food: ${rupee(summary.paymentFoodBreakdown)} · Profit: ${rupee(summary.paymentProfitBreakdown)}`}
            />
            <StatCard
              label="Sales & Conversions"
              value={
                summary.trialConversionsPeriod +
                summary.packageConversionsPeriod
              }
              icon={Users}
              hint={`New: ${summary.newEnquiriesPeriod} · Trials: ${summary.trialConversionsPeriod} · Pkg: ${summary.packageConversionsPeriod}`}
            />
            <StatCard
              label="Available Profit Amount"
              value={rupee(summary.availableProfit)}
              icon={TrendingUp}
              hint={`Food Available: ${rupee(summary.foodRemainingOpen)}`}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-6">
              <Card className="rounded-2xl border p-5 shadow-sm">
                <h2 className="mb-3 font-serif text-lg font-bold">
                  Expenses, Balances &amp; Sales ({summary.dateLabel})
                </h2>
                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between rounded-xl border bg-muted/40 px-3.5 py-2.5">
                    <div>
                      <div className="font-medium">Food</div>
                      <div className="text-xs text-muted-foreground">
                        Expense:{" "}
                        {summary.foodExpensePeriod > 0
                          ? rupee(summary.foodExpensePeriod)
                          : summary.foodNoExpenseMarked
                            ? "₹0 (No Expense Today)"
                            : "₹0"}
                      </div>
                    </div>
                    <div className="text-right text-xs tabular-nums">
                      <div>
                        Available Bal:{" "}
                        <strong className="text-foreground">
                          {rupee(summary.foodRemainingOpen)}
                        </strong>
                      </div>
                      <div className="text-muted-foreground">
                        Reserve: {rupee(summary.foodRemainingReserve)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border bg-muted/40 px-3.5 py-2.5">
                    <div>
                      <div className="font-medium">Delivery</div>
                      {summary.deliveryExpensePeriod > 0 && (
                        <div className="text-xs text-muted-foreground">
                          Expense: {rupee(summary.deliveryExpensePeriod)}
                        </div>
                      )}
                    </div>
                    <div className="text-right text-xs tabular-nums">
                      Available Bal:{" "}
                      <strong className="text-foreground">
                        {rupee(summary.deliveryRemaining)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border bg-muted/40 px-3.5 py-2.5">
                    <div>
                      <div className="font-medium">Packaging</div>
                      {summary.packagingExpensePeriod > 0 && (
                        <div className="text-xs text-muted-foreground">
                          Expense: {rupee(summary.packagingExpensePeriod)}
                        </div>
                      )}
                    </div>
                    <div className="text-right text-xs tabular-nums">
                      Available Bal:{" "}
                      <strong className="text-foreground">
                        {rupee(summary.packagingRemaining)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border bg-muted/40 px-3.5 py-2.5">
                    <div className="font-medium">Profit</div>
                    <div className="text-right text-xs tabular-nums">
                      Available Profit Amount:{" "}
                      <strong className="text-foreground">
                        {rupee(summary.availableProfit)}
                      </strong>
                    </div>
                  </div>

                  <div className="rounded-xl border bg-muted/40 px-3.5 py-2.5 text-xs">
                    <div className="font-semibold text-foreground">
                      Payment Breakdown Received: {rupee(summary.paymentsReceived)}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground tabular-nums">
                      <span>Food: {rupee(summary.paymentFoodBreakdown)}</span>
                      <span>Profit: {rupee(summary.paymentProfitBreakdown)}</span>
                      <span>Delivery: {rupee(summary.paymentDeliveryBreakdown)}</span>
                      <span>Packaging: {rupee(summary.paymentPackagingBreakdown)}</span>
                    </div>
                  </div>

                  <div className="rounded-xl border bg-muted/40 px-3.5 py-2.5 text-xs">
                    <div className="font-semibold text-foreground">
                      Sales &amp; Yesterday Conversions
                    </div>
                    <div className="mt-1 text-muted-foreground">
                      Period ({summary.dateLabel}): {summary.newEnquiriesPeriod}{" "}
                      New Enquiries/Clients · {summary.trialConversionsPeriod}{" "}
                      Trials · {summary.packageConversionsPeriod} Packages
                    </div>
                    <div className="mt-0.5 text-muted-foreground">
                      Yesterday ({ddmmyyyy(summary.yesterday)} → Converted):{" "}
                      {summary.yesterdayTrialsConverted} Trials ·{" "}
                      {summary.yesterdayPackagesConverted} Packages (of{" "}
                      {summary.yesterdayClientsCount} New)
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="rounded-2xl border p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-primary" />
                    <h2 className="font-serif text-lg font-bold">
                      Profit Milestone Progress
                    </h2>
                  </div>
                  <Badge>Available: {rupee(summary.availableProfit)}</Badge>
                </div>
                <div className="space-y-2.5 text-xs">
                  {summary.milestones.map((m) => (
                    <div
                      key={m.stage}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                        m.status === "completed"
                          ? "border-primary/40 bg-accent/60"
                          : m.status === "processing"
                            ? "border-warning/60 bg-warning/15"
                            : "bg-muted/30"
                      }`}
                    >
                      <div>
                        <span className="font-bold">
                          Stage {m.stage}: {rupee(m.target)}
                        </span>
                        <span className="ml-2 text-muted-foreground">
                          ({m.incrementNote})
                        </span>
                      </div>
                      {m.status === "completed" ? (
                        <Badge>
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Completed
                        </Badge>
                      ) : m.status === "processing" ? (
                        <Badge variant="secondary">
                          Processing · {rupee(m.remaining)} remaining
                        </Badge>
                      ) : (
                        <Badge variant="outline">Upcoming</Badge>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            <Card className="rounded-2xl border p-5 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Share2 className="h-4 w-4 text-primary" />
                  <h2 className="font-serif text-lg font-bold">
                    WhatsApp Copy-Ready EOD Report
                  </h2>
                </div>
                <Button size="sm" onClick={copyWhatsApp}>
                  <Copy className="h-3.5 w-3.5" /> Copy EOD
                </Button>
              </div>
              <pre className="whitespace-pre-wrap rounded-2xl border bg-muted/50 p-4 font-sans text-xs leading-relaxed text-foreground">
                {summary.whatsappText}
              </pre>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
