import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CalendarDays, Package, UtensilsCrossed } from "lucide-react";
import { DietTag } from "@/components/AppShell";
import { ClientMenuDialog } from "@/components/ClientMenuDialog";
import { FoodDailyCheckBanner } from "@/components/finance/FoodDailyCheckBanner";
import { MenuSetupNotice } from "@/components/Step5MenuEditor";
import {
  allDataQuery,
  clientStatus,
  normalizeDietType,
  subDays,
  subStatus,
  type Client,
  type DietType,
} from "@/lib/data";
import {
  DEFAULT_FIXED_3DAY_MENU,
  resolveMealForDate,
  useClientMenus,
  useFixedMenu,
  useRealtimeClientMenusSync,
  type MenuItemQty,
} from "@/lib/client-menus";
import {
  addDays,
  MEALS,
  todayISO,
  type MealName,
  type PlanDay,
} from "@/lib/schedule";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/kitchen")({
  head: () => ({
    meta: [
      { title: "Kitchen Dashboard — TFBC Meal Box" },
      {
        name: "description",
        content:
          "Cooking & prep queue, diet box counts, and packing list for active clients.",
      },
    ],
  }),
  component: KitchenDashboard,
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

/** Parse quantity text like "150g", "2 pcs", "1 pc" so identical ingredients sum cleanly in Cooking & Prep. */
function parseQtyUnit(qtyText: string): { num: number; unit: string } | null {
  const m = qtyText.trim().match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num)) return null;
  const rawUnit = (m[2] ?? "").trim().toLowerCase();
  const unit = rawUnit === "pc" ? "pcs" : rawUnit;
  return { num, unit };
}

function formatTotalQty(num: number, unit: string): string {
  const rounded = Math.round(num * 100) / 100;
  if (!unit) return String(rounded);
  if (unit === "g") return `${rounded}g`;
  if (unit === "pcs") return rounded === 1 ? "1 pc" : `${rounded} pcs`;
  return `${rounded} ${unit}`;
}

function KitchenDashboard() {
  const { data, isLoading, error } = useQuery(allDataQuery);
  const { data: menusData } = useClientMenus();
  const { data: fixedData } = useFixedMenu();
  const liveFixed = fixedData?.menu ?? DEFAULT_FIXED_3DAY_MENU;
  useRealtimeClientMenusSync(!menusData?.needsSchemaSetup);

  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const [date, setDate] = useState(today);
  const [filter, setFilter] = useState<MealName | "all">("all");
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  const meals: MealName[] =
    filter === "all" ? MEALS.map((m) => m.name) : [filter];

  const entries = useMemo(() => {
    if (!data) return [];
    const out: {
      client: Client;
      diet: DietType;
      meal: MealName;
      dayNumber: number;
      status: "delivered" | "upcoming" | "skipped" | "rejected";
      skipped: boolean;
      sourceLabel: string;
      dishLabel: string;
      dishes: MenuItemQty[];
    }[] = [];

    for (const client of data.clients) {
      if (client.status === "inactive") continue;
      const st = clientStatus(data, client.id, date);
      if (st !== "active" && st !== "skipped") continue;

      const diet = normalizeDietType(client.diet_type);
      const clientMenu = menusData?.byClientId[client.id];

      for (const sub of data.subs.filter(
        (s) =>
          s.client_id === client.id &&
          s.status !== "converted" &&
          subStatus(s, date) === "active"
      )) {
        const days: PlanDay[] = subDays(data, sub, date);
        const day = days.find((d) => d.date === date);
        if (!day) continue;

        for (const m of day.meals) {
          if (!meals.includes(m.meal)) continue;
          const skipped = m.status === "skipped" || m.status === "rejected";
          const resolved = resolveMealForDate(clientMenu, date, m.meal, liveFixed);
          const dishes = resolved?.entry.items ?? [];

          out.push({
            client,
            diet,
            meal: m.meal,
            dayNumber: day.n,
            status: m.status,
            skipped,
            sourceLabel: resolved?.sourceLabel ?? "Sunday",
            dishLabel: resolved?.entry.dish || m.meal,
            dishes,
          });
        }
      }
    }
    return out;
  }, [data, menusData, liveFixed, date, filter]);

  const active = useMemo(() => entries.filter((e) => !e.skipped), [entries]);

  const dietTotals = useMemo(() => {
    const empty = (): Record<DietType, number> => ({
      vegetarian: 0,
      eggetarian: 0,
      non_vegetarian: 0,
    });
    const overall = empty();
    const byMeal: Record<MealName, Record<DietType, number>> = {
      Breakfast: empty(),
      Lunch: empty(),
      Dinner: empty(),
    };
    for (const e of active) {
      overall[e.diet] += 1;
      byMeal[e.meal][e.diet] += 1;
    }
    return { overall, byMeal };
  }, [active]);

  const totals = useMemo(() => {
    const map = new Map<
      string,
      { name: string; num: number; unit: string; rawQtys: string[] }
    >();
    for (const e of active) {
      for (const d of e.dishes) {
        const name = d.name.trim();
        if (!name) continue;
        const parsed = parseQtyUnit(d.qty);
        const key = parsed
          ? `${name.toLowerCase()}|${parsed.unit}`
          : `${name.toLowerCase()}|raw`;
        const prev = map.get(key);
        if (parsed) {
          if (prev) prev.num += parsed.num;
          else
            map.set(key, {
              name,
              num: parsed.num,
              unit: parsed.unit,
              rawQtys: [],
            });
        } else {
          if (prev) prev.rawQtys.push(d.qty);
          else
            map.set(key, {
              name,
              num: 0,
              unit: "",
              rawQtys: d.qty ? [d.qty] : [],
            });
        }
      }
    }
    return Array.from(map.values())
      .map((t) => ({
        key: `${t.name}|${t.unit}`,
        name: t.name,
        displayQty:
          t.rawQtys.length > 0 && t.num === 0
            ? `${t.rawQtys.length}x (${t.rawQtys[0]})`
            : formatTotalQty(t.num, t.unit),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [active]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <MenuSetupNotice
        needsSchemaSetup={Boolean(
          menusData?.needsSchemaSetup || fixedData?.needsSchemaSetup
        )}
      />
      <FoodDailyCheckBanner date={date} />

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
            aria-label="Kitchen date"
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
              "h-10 rounded-lg text-sm font-semibold transition-colors",
              filter === m
                ? "bg-card text-primary shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {m === "all" ? "All" : m}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && (
        <p className="text-sm text-destructive">Couldn&apos;t load kitchen data.</p>
      )}

      {data && (
        <>
          <section className="rounded-2xl bg-gradient-primary p-5 text-primary-foreground shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-wider opacity-75">
                  Cooking &amp; prep · {fmtDay(date)}
                </p>
                <h2 className="mt-0.5 text-2xl font-bold">
                  {active.length} box{active.length === 1 ? "" : "es"} to pack
                </h2>
                {active.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                    {dietTotals.overall.vegetarian > 0 && (
                      <span className="rounded-full bg-primary-foreground px-2.5 py-0.5 text-primary">
                        {dietTotals.overall.vegetarian} Veg Box
                        {dietTotals.overall.vegetarian === 1 ? "" : "es"}
                      </span>
                    )}
                    {dietTotals.overall.eggetarian > 0 && (
                      <span className="rounded-full bg-primary-foreground/25 px-2.5 py-0.5">
                        {dietTotals.overall.eggetarian} Egg Box
                        {dietTotals.overall.eggetarian === 1 ? "" : "es"}
                      </span>
                    )}
                    {dietTotals.overall.non_vegetarian > 0 && (
                      <span className="rounded-full bg-primary-foreground/15 px-2.5 py-0.5">
                        {dietTotals.overall.non_vegetarian} Non-Veg Box
                        {dietTotals.overall.non_vegetarian === 1 ? "" : "es"}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <Package className="h-8 w-8 shrink-0 opacity-75" />
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {meals.map((m) => {
                const count = active.filter((e) => e.meal === m).length;
                const dm = dietTotals.byMeal[m];
                const parts: string[] = [];
                if (dm.vegetarian > 0) parts.push(`${dm.vegetarian} Veg`);
                if (dm.eggetarian > 0) parts.push(`${dm.eggetarian} Egg`);
                if (dm.non_vegetarian > 0) parts.push(`${dm.non_vegetarian} Non-Veg`);
                return (
                  <span
                    key={m}
                    className="rounded-full bg-primary-foreground/15 px-3 py-1 text-xs font-semibold"
                  >
                    {m}: {count}
                    {parts.length > 0 ? ` (${parts.join(" · ")})` : ""}
                  </span>
                );
              })}
            </div>

            {totals.length === 0 ? (
              <p className="mt-4 text-sm opacity-80">
                Nothing to cook for this selection.
              </p>
            ) : (
              <ul className="mt-4 grid grid-cols-1 gap-x-6 divide-y divide-primary-foreground/15 sm:grid-cols-2">
                {totals.map((t) => (
                  <li
                    key={t.key}
                    className="flex justify-between py-2 text-[15px]"
                  >
                    <span>{t.name}</span>
                    <span className="font-bold tabular-nums">
                      {t.displayQty}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <h3 className="pt-2 text-lg font-semibold">Packing list</h3>
          {entries.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No active clients scheduled.
            </p>
          )}
          <div className="space-y-3">
            {entries.map((e, idx) => (
              <article
                key={`${e.client.id}-${e.meal}-${idx}`}
                className={cn(
                  "rounded-2xl border bg-card p-4 shadow-sm",
                  e.skipped && "opacity-60"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      to="/clients/$id"
                      params={{ id: e.client.id }}
                      className="block truncate font-serif text-lg font-semibold hover:underline"
                    >
                      {e.client.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {e.meal} · Day {e.dayNumber} · {e.sourceLabel} (
                      {e.dishLabel})
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <DietTag diet={e.diet} />
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 font-mono text-xs font-semibold text-secondary-foreground">
                      {e.client.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingClient(e.client)}
                      title="Menu Update"
                      className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      <UtensilsCrossed className="h-3 w-3" />
                      Menu Update
                    </button>
                  </div>
                </div>

                {e.skipped ? (
                  <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm font-semibold">
                    {e.status === "rejected"
                      ? "Rejected"
                      : "Skipped — carried forward +1 day"}
                  </p>
                ) : e.dishes.length === 0 ? (
                  <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                    No dishes assigned for {e.sourceLabel}.
                  </p>
                ) : (
                  <ol className="mt-3 space-y-1.5">
                    {e.dishes.map((d, i) => (
                      <li
                        key={i}
                        className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-[15px]"
                      >
                        <span>
                          <span className="mr-2 text-xs font-bold text-primary">
                            Dish {i + 1}
                          </span>
                          {d.name}
                        </span>
                        <span className="font-bold tabular-nums">{d.qty}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      {editingClient && data && (
        <ClientMenuDialog
          open={!!editingClient}
          onOpenChange={(o) => !o && setEditingClient(null)}
          client={editingClient}
          data={data}
        />
      )}
    </div>
  );
}
