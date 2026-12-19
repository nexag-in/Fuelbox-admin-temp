import { createFileRoute } from "@tanstack/react-router";
import { AdminAccountPage } from "@/components/finance/AdminAccountPage";

export const Route = createFileRoute("/finance/profit")({
  head: () => ({ meta: [{ title: "Profit Management — TFBC Meal Box" }] }),
  component: () => <AdminAccountPage account="profit" />,
});
