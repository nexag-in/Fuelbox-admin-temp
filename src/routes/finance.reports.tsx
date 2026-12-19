import { createFileRoute } from "@tanstack/react-router";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { AccountDashboard } from "@/components/finance/AccountViews";
import {
  FinancePeriodBar,
  PageHeader,
  SchemaSetupNotice,
  useFinanceDateFilter,
} from "@/components/finance/FinanceUi";
import { useFinanceData } from "@/lib/finance-data";

export const Route = createFileRoute("/finance/reports")({
  head: () => ({ meta: [{ title: "Financial Reports — TFBC Meal Box" }] }),
  component: ReportsPage,
});

function ReportsPage() {
  const { data: fin } = useFinanceData();
  const [filter, setFilter] = useFinanceDateFilter("all");
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Financial Reports"
        actions={<FinancePeriodBar value={filter} onChange={setFilter} />}
      />
      <SchemaSetupNotice needsSchemaSetup={fin?.needsSchemaSetup} />
      <Tabs defaultValue="product">
        <TabsList className="mb-6 flex h-auto w-fit flex-wrap">
          <TabsTrigger value="product">Product Material</TabsTrigger>
          <TabsTrigger value="profit">Profit</TabsTrigger>
          <TabsTrigger value="food">Food Material</TabsTrigger>
          <TabsTrigger value="delivery">Delivery</TabsTrigger>
        </TabsList>
        <TabsContent value="product">
          <AccountDashboard account="product" filter={filter} />
        </TabsContent>
        <TabsContent value="profit">
          <AccountDashboard account="profit" filter={filter} />
        </TabsContent>
        <TabsContent value="food">
          <AccountDashboard account="food" filter={filter} />
        </TabsContent>
        <TabsContent value="delivery">
          <AccountDashboard account="delivery" filter={filter} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
