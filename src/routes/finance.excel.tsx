import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { AccountExcel } from "@/components/finance/AccountViews";
import { PageHeader, SchemaSetupNotice } from "@/components/finance/FinanceUi";
import { allDataQuery } from "@/lib/data";
import { useFinanceData } from "@/lib/finance-data";
import { downloadWorkbook } from "@/lib/finance-excel";
import {
  clientPlanCols,
  clientPlanRows,
  paymentCols,
  paymentRows,
} from "@/lib/finance-reports";

export const Route = createFileRoute("/finance/excel")({
  head: () => ({ meta: [{ title: "Excel Downloads — TFBC Meal Box" }] }),
  component: ExcelPage,
});

function ExcelPage() {
  const { data: fin } = useFinanceData();
  const { data: clientData } = useQuery(allDataQuery);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Excel Downloads" />
      <SchemaSetupNotice needsSchemaSetup={fin?.needsSchemaSetup} />
      <Tabs defaultValue="clients">
        <TabsList className="mb-6 flex h-auto w-fit flex-wrap">
          <TabsTrigger value="clients">Clients & Payments</TabsTrigger>
          <TabsTrigger value="product">Product Material</TabsTrigger>
          <TabsTrigger value="profit">Profit</TabsTrigger>
          <TabsTrigger value="food">Food Material</TabsTrigger>
          <TabsTrigger value="delivery">Delivery</TabsTrigger>
        </TabsList>
        <TabsContent value="clients">
          <h2 className="mb-4 text-xl font-semibold">
            Client payments and plans
          </h2>
          <Button
            disabled={!fin || !clientData}
            onClick={() =>
              downloadWorkbook(
                [
                  {
                    name: "Finance Split Payments",
                    kind: "table",
                    columns: paymentCols,
                    rows: paymentRows(fin?.allocations ?? []),
                    totals: true,
                  },
                  {
                    name: "Client Plans",
                    kind: "table",
                    columns: clientPlanCols,
                    rows: clientData ? clientPlanRows(clientData) : [],
                    totals: true,
                  },
                ],
                "TheFuelBox-Clients.xlsx"
              )
            }
          >
            <Download className="h-4 w-4" /> Download Clients Excel
          </Button>
        </TabsContent>
        <TabsContent value="product">
          <AccountExcel account="product" />
        </TabsContent>
        <TabsContent value="profit">
          <AccountExcel account="profit" />
        </TabsContent>
        <TabsContent value="food">
          <AccountExcel account="food" />
        </TabsContent>
        <TabsContent value="delivery">
          <AccountExcel account="delivery" />
        </TabsContent>
      </Tabs>
    </div>
  );
}
