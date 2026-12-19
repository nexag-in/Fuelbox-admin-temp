import { createFileRoute } from "@tanstack/react-router";
import { AdminAccountPage } from "@/components/finance/AdminAccountPage";

export const Route = createFileRoute("/finance/product")({
  head: () => ({ meta: [{ title: "Product Material — TFBC Meal Box" }] }),
  component: () => <AdminAccountPage account="product" />,
});
