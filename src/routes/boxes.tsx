import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CalendarDays, Package } from "lucide-react";
import { computeDailyBoxes } from "@/lib/boxes";
import { allDataQuery } from "@/lib/data";
import { addDays, todayISO, type MealName } from "@/lib/schedule";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/boxes")({
  head: () => ({
    meta: [
      { title: "Boxes — TFBC Meal Box" },
      {
        name: "description",
        content:
          "Daily box counts across Breakfast, Lunch, Dinner with Veg and Non-Veg active client list.",
      },
    ],
  }),
  component: BoxesPage,
});

const parseUTCDate = (s: string) => {
  const [y = 2026, m = 1, d = 1] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

const fmtDay = (d: string) =>
  parseUTCDate(d).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

function BoxesPage() {
  const { data, isLoading, error } = useQuery(allDataQuery);
  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const [date, setDate] = useState(today);
  const [filter, setFilter] = useState<MealName | "all">("all");

  const summary = useMemo(
    () => (data ? computeDailyBoxes(data, date, filter) : null),
    [data, date, filter]
  );

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center gap-2 pb-1">
        {[today, tomorrow].map((d, i) => (
          <button
            key={d}
            type="button"
            onClick={() => setDate(d)}
            className={cn(
              "h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors",
              date === d
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card text-foreground hover:bg-secondary"
            )}
          >
            {i === 0 ? "Today" : "Tomorrow"}
          </button>
        ))}
        <label
          className={cn(
            "flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border bg-card px-4 text-sm font-semibold",
            date !== today && date !== tomorrow && "border-primary"
          )}
        >
          <CalendarDays className="h-4 w-4 text-primary" />
          <input
            type="date"
            aria-label="Boxes date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="bg-transparent outline-none"
          />
        </label>
      </div>

      <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-muted p-1">
        {(["all", "Breakfast", "Lunch", "Dinner"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setFilter(m)}
            className={cn(
              "h-10 rounded-lg text-sm font-semibold capitalize transition-colors",
              filter === m
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {m === "all" ? "All" : m}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-muted-foreground">Loading…</p>}
      {error && (
        <p className="text-destructive">Couldn&apos;t load daily boxes.</p>
      )}

      {summary && (
        <>
          <section className="rounded-2xl bg-gradient-primary p-5 text-primary-foreground shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-widest opacity-80">
                  Daily Box Count · {fmtDay(date)}
                </p>
                <h2 className="mt-1 font-serif text-3xl font-bold">
                  {summary.filteredCounts.total} Box
                  {summary.filteredCounts.total === 1 ? "" : "es"}
                </h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-primary-foreground/20 px-2.5 py-0.5 text-xs font-semibold">
                    {summary.filteredCounts.veg} Veg
                  </span>
                  <span className="rounded-full bg-primary-foreground/20 px-2.5 py-0.5 text-xs font-semibold">
                    {summary.filteredCounts.nonVeg} Non-Veg
                  </span>
                </div>
              </div>
              <Package className="h-8 w-8 shrink-0 opacity-75" />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { label: "All Boxes", counts: summary.all },
                  { label: "Breakfast", counts: summary.byMeal.Breakfast },
                  { label: "Lunch", counts: summary.byMeal.Lunch },
                  { label: "Dinner", counts: summary.byMeal.Dinner },
                ] as const
              ).map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl bg-primary-foreground/15 px-3 py-2.5"
                >
                  <div className="text-xs opacity-80">{item.label}</div>
                  <div className="mt-0.5 text-xl font-bold tabular-nums">
                    {item.counts.total}
                  </div>
                  <div className="mt-0.5 text-[11px] opacity-85">
                    {item.counts.veg} Veg · {item.counts.nonVeg} Non-Veg
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="flex items-center justify-between pt-1">
            <h3 className="text-lg font-semibold">
              Active Clients ({summary.clientRows.length})
            </h3>
            <span className="text-xs text-muted-foreground">
              {filter === "all" ? "All meal slots" : `${filter} only`}
            </span>
          </div>

          {summary.clientRows.length === 0 ? (
            <p className="rounded-2xl border bg-card p-6 text-center text-sm text-muted-foreground">
              No active boxes scheduled for this selection.
            </p>
          ) : (
            <div className="divide-y rounded-2xl border bg-card shadow-sm">
              {summary.clientRows.map((row) => (
                <div
                  key={row.client.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <Link
                      to="/clients/$id"
                      params={{ id: row.client.id }}
                      className="block truncate font-serif text-base font-semibold hover:underline"
                    >
                      {row.client.name}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {row.meals.map((meal) => (
                        <span
                          key={meal}
                          className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground"
                        >
                          {meal}
                        </span>
                      ))}
                    </div>
                  </div>

                  <span
                    className={cn(
                      "inline-flex shrink-0 rounded-full border px-3 py-1 text-xs font-semibold",
                      row.dietGroup === "veg"
                        ? "border-primary/25 bg-accent text-accent-foreground"
                        : "border-wine/20 bg-wine/10 text-wine"
                    )}
                  >
                    {row.dietGroup === "veg" ? "Veg" : "Non-Veg"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
