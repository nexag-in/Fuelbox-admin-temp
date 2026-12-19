import { createFileRoute } from "@tanstack/react-router";
import { AdminAccountPage } from "@/components/finance/AdminAccountPage";

export const Route = createFileRoute("/finance/food")({
  head: () => ({ meta: [{ title: "Food Material — TFBC Meal Box" }] }),
  component: () => <AdminAccountPage account="food" />,
});
