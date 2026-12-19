import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ClientTable } from "@/components/ClientTable";
import { allDataQuery } from "@/lib/data";
import { todayISO } from "@/lib/schedule";

export const Route = createFileRoute("/clients/")({
  head: () => ({
    meta: [
      { title: "Clients — TFBC Meal Box" },
      { name: "description", content: "Search clients, convert trials, renew, skip dates and record payments." },
      { property: "og:title", content: "Clients — TFBC Meal Box" },
      { property: "og:description", content: "Search clients, convert trials, renew, skip dates and record payments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClientsPage,
});

function ClientsPage() {
  const { data, isLoading, error } = useQuery(allDataQuery);
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold md:text-4xl">Clients</h1>
        <Button asChild><Link to="/clients/new">New client</Link></Button>
      </div>
      {isLoading && <p className="text-muted-foreground">Loading…</p>}
      {error && <p className="text-destructive">Couldn't load clients.</p>}
      {data && <ClientTable data={data} on={todayISO()} />}
    </div>
  );
}
