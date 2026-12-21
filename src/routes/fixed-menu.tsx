import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Section } from "@/components/AppShell";
import { IngredientCombobox } from "@/components/IngredientCombobox";
import { MenuSetupNotice } from "@/components/Step5MenuEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { applyIngredientSelectionToMeal } from "@/lib/ingredients";
import { allDataQuery } from "@/lib/data";
import {
  clientMenuKeys,
  cloneFixed3DayMenu,
  DEFAULT_FIXED_3DAY_MENU,
  fixedMenuKeys,
  saveFixedMenuAndSync,
  useClientMenus,
  useFixedMenu,
  useRealtimeClientMenusSync,
  WEEKDAYS_3,
  type Fixed3DayMenu,
  type MealMenuSlotEntry,
  type Weekday3,
} from "@/lib/client-menus";
import type { MealName } from "@/lib/schedule";

export const Route = createFileRoute("/fixed-menu")({
  head: () => ({
    meta: [
      { title: "Fixed Menu — TFBC Meal Box" },
      {
        name: "description",
        content:
          "3-day rotating master menu with live auto-sync to default/existing clients.",
      },
    ],
  }),
  component: FixedMenuPage,
});

const DAY_TITLES: Record<Weekday3, { dayNum: number; repeatLabel: string }> = {
  Monday: { dayNum: 1, repeatLabel: "Monday / Thursday" },
  Tuesday: { dayNum: 2, repeatLabel: "Tuesday / Friday" },
  Wednesday: { dayNum: 3, repeatLabel: "Wednesday / Saturday" },
};

const MEAL_ORDER: MealName[] = ["Breakfast", "Lunch", "Dinner"];

function appendUnit(qty: string, unit: "g" | "pcs"): string {
  const cleaned = qty.replace(/\s*(g|pcs|pc)$/i, "").trim();
  const base = cleaned || "0";
  return unit === "g" ? `${base}g` : `${base} pcs`;
}

function FixedMenuPage() {
  const qc = useQueryClient();
  const { data: clientData } = useQuery(allDataQuery);
  const { data: fixedData, isLoading } = useFixedMenu();
  const { data: menusData } = useClientMenus();
  useRealtimeClientMenusSync(
    !fixedData?.needsSchemaSetup && !menusData?.needsSchemaSetup
  );

  const [draft, setDraft] = useState<Fixed3DayMenu>(() =>
    cloneFixed3DayMenu(DEFAULT_FIXED_3DAY_MENU)
  );
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (fixedData?.menu && !dirty) {
      setDraft(cloneFixed3DayMenu(fixedData.menu));
    }
  }, [fixedData?.menu, dirty]);

  const byClientId = menusData?.byClientId ?? {};
  const totalClients = clientData?.clients.length ?? 0;
  const customizedCount = (clientData?.clients ?? []).filter(
    (c) => byClientId[c.id]?.is_customized
  ).length;
  const defaultCount = Math.max(0, totalClients - customizedCount);

  function updateSlot(
    day: Weekday3,
    meal: MealName,
    updater: (prev: MealMenuSlotEntry) => MealMenuSlotEntry
  ) {
    setDirty(true);
    setDraft((prev) => ({
      ...prev,
      [day]: {
        ...prev[day],
        [meal]: updater(prev[day][meal]),
      },
    }));
  }

  function handleResetZeros() {
    setDirty(true);
    setDraft(cloneFixed3DayMenu(DEFAULT_FIXED_3DAY_MENU));
    toast.info("Cleared draft Fixed Menu (click Save to apply)");
  }

  async function handleSave() {
    if (!clientData || busy) return;
    setBusy(true);
    try {
      const res = await saveFixedMenuAndSync(
        draft,
        clientData,
        byClientId,
        Boolean(fixedData?.needsSchemaSetup),
        Boolean(menusData?.needsSchemaSetup)
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: fixedMenuKeys.all }),
        qc.invalidateQueries({ queryKey: clientMenuKeys.all }),
      ]);
      setDirty(false);
      toast.success(
        `Fixed Menu saved · Synced ${res.syncedCount} default client(s) · Skipped ${res.skippedCustomizedCount} customized client(s)`
      );
    } catch (err) {
      toast.error((err as Error).message || "Failed to save Fixed Menu");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Master Menu
          </p>
          <h1 className="text-3xl font-bold md:text-4xl">Fixed Menu</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            3-day rotating menu (Day 1: Mon → Thu · Day 2: Tue → Fri · Day 3:
            Wed → Sat). Click any item or quantity to edit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={handleResetZeros}
          >
            <RotateCcw className="size-4" /> Clear Menu
          </Button>
          <Button
            type="button"
            disabled={busy || !clientData}
            onClick={handleSave}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            Save Fixed Menu
          </Button>
        </div>
      </div>

      <MenuSetupNotice
        needsSchemaSetup={
          fixedData?.needsSchemaSetup || menusData?.needsSchemaSetup
        }
      />

      <div className="rounded-2xl bg-gradient-primary p-5 text-primary-foreground shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-widest opacity-80">
              Selective Auto-Sync Status
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold">
              {defaultCount} Default Client{defaultCount === 1 ? "" : "s"} Will
              Auto-Sync
            </h2>
            <p className="mt-1 text-xs opacity-85">
              Saving updates all Default / Existing clients (is_customized =
              false) and leaves Customized clients completely untouched.
            </p>
          </div>
          <div className="flex gap-3 text-center">
            <div className="rounded-xl bg-primary-foreground/15 px-4 py-2.5">
              <div className="text-2xl font-bold">{defaultCount}</div>
              <div className="text-xs opacity-80">Default (Auto-Sync)</div>
            </div>
            <div className="rounded-xl bg-primary-foreground/15 px-4 py-2.5">
              <div className="text-2xl font-bold">{customizedCount}</div>
              <div className="text-xs opacity-80">Customized (Protected)</div>
            </div>
          </div>
        </div>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}

      <div className="space-y-5">
        {WEEKDAYS_3.map((day) => {
          const meta = DAY_TITLES[day];
          return (
            <Section
              key={day}
              step={`Day ${meta.dayNum}`}
              title={meta.repeatLabel}
              right={
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
                  {day} →{" "}
                  {day === "Monday"
                    ? "Thursday"
                    : day === "Tuesday"
                      ? "Friday"
                      : "Saturday"}
                </span>
              }
            >
              <div className="grid gap-4 md:grid-cols-3">
                {MEAL_ORDER.map((meal) => {
                  const slot = draft[day][meal];
                  return (
                    <div
                      key={meal}
                      className="space-y-3 rounded-2xl border bg-secondary/30 p-4"
                    >
                      <div className="flex items-center justify-between border-b pb-2">
                        <h3 className="text-sm font-bold uppercase tracking-wider text-primary">
                          {meal}
                        </h3>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() =>
                            updateSlot(day, meal, (prev) => ({
                              ...prev,
                              items: [...prev.items, { name: "", qty: "0" }],
                            }))
                          }
                        >
                          <Plus className="size-3.5" /> Item
                        </Button>
                      </div>

                      <div className="space-y-2.5">
                        {slot.items.length === 0 && (
                          <p className="rounded-xl border border-dashed bg-card/70 px-3 py-4 text-center text-xs text-muted-foreground">
                            No items — click &ldquo;+ Item&rdquo; to add.
                          </p>
                        )}
                        {slot.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="space-y-1.5 rounded-xl border bg-card p-2.5"
                          >
                            <div className="flex items-center gap-1.5">
                              <Label className="sr-only">Item name</Label>
                              <IngredientCombobox
                                value={item.name}
                                otherNamesInMeal={slot.items
                                  .filter((_, j) => j !== idx)
                                  .map((it) => it.name)}
                                onSelect={(chosen) =>
                                  updateSlot(day, meal, (prev) => {
                                    const res = applyIngredientSelectionToMeal(
                                      prev.items,
                                      idx,
                                      chosen
                                    );
                                    if (res.merged) {
                                      toast.info(
                                        `Merged into existing ${res.finalName} row in ${meal}`
                                      );
                                    }
                                    return { ...prev, items: res.items };
                                  })
                                }
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 shrink-0 text-destructive"
                                aria-label="Remove item"
                                onClick={() =>
                                  updateSlot(day, meal, (prev) => ({
                                    ...prev,
                                    items: prev.items.filter(
                                      (_, j) => j !== idx
                                    ),
                                  }))
                                }
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <Label className="shrink-0 text-xs text-muted-foreground">
                                Qty:
                              </Label>
                              <Input
                                value={item.qty}
                                placeholder="0"
                                className="h-8 flex-1 text-sm font-semibold tabular-nums"
                                onChange={(e) =>
                                  updateSlot(day, meal, (prev) => ({
                                    ...prev,
                                    items: prev.items.map((it, j) =>
                                      j === idx
                                        ? { ...it, qty: e.target.value }
                                        : it
                                    ),
                                  }))
                                }
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateSlot(day, meal, (prev) => ({
                                    ...prev,
                                    items: prev.items.map((it, j) =>
                                      j === idx
                                        ? {
                                            ...it,
                                            qty: appendUnit(it.qty, "g"),
                                          }
                                        : it
                                    ),
                                  }))
                                }
                                className="h-8 rounded-md border bg-secondary px-2 text-xs font-semibold text-secondary-foreground hover:bg-primary hover:text-primary-foreground"
                              >
                                g
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSlot(day, meal, (prev) => ({
                                    ...prev,
                                    items: prev.items.map((it, j) =>
                                      j === idx
                                        ? {
                                            ...it,
                                            qty: appendUnit(it.qty, "pcs"),
                                          }
                                        : it
                                    ),
                                  }))
                                }
                                className="h-8 rounded-md border bg-secondary px-2 text-xs font-semibold text-secondary-foreground hover:bg-primary hover:text-primary-foreground"
                              >
                                pcs
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Section>
          );
        })}
      </div>
    </div>
  );
}
