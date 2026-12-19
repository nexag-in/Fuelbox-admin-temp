import { createFileRoute } from "@tanstack/react-router";
import { AdminAccountPage } from "@/components/finance/AdminAccountPage";

export const Route = createFileRoute("/finance/delivery")({
  head: () => ({ meta: [{ title: "Delivery — TFBC Meal Box" }] }),
  component: () => <AdminAccountPage account="delivery" />,
});
