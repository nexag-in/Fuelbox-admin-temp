import { useState } from "react";
import {
  CalendarRange,
  Check,
  Copy,
  Database,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Section } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildDefault3DayMenu,
  CLIENT_MENU_SETUP_SQL,
  expandScheduleTo6Days,
  FIXED_3DAY_MASTER_MENU,
  REPEAT_SOURCE_DAY,
  WEEKDAYS_3,
  WEEKDAYS_6,
  type ClientMenuSchedule,
  type MealMenuSlotEntry,
  type Weekday6,
} from "@/lib/client-menus";
import type { MealName } from "@/lib/schedule";

const REPEAT_TARGET_HINT: Partial<Record<Weekday6, string>> = {
  Monday: "Repeats automatically on Thursday",
  Tuesday: "Repeats automatically on Friday",
  Wednesday: "Repeats automatically on Saturday",
};

export function MenuSetupNotice({
  needsSchemaSetup,
}: {
  needsSchemaSetup?: boolean | undefined;
}) {
  const [copied, setCopied] = useState(false);
  if (!needsSchemaSetup) return null;

  async function copySql() {
    try {
      await navigator.clipboard.writeText(CLIENT_MENU_SETUP_SQL);
      setCopied(true);
      toast.success("Step 5 Menu SQL copied to clipboard");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error(
        "Could not copy — see supabase/migrations/20261219000001_add_client_menus.sql"
      );
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/60 bg-warning/15 p-4 text-sm">
      <div className="flex items-start gap-2.5">
        <Database className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div>
          <p className="font-semibold">
            Menu table (fb_client_menus) not created in Supabase yet
          </p>
          <p className="text-xs text-muted-foreground">
            Run{" "}
            <code className="rounded bg-card px-1 py-0.5">
              supabase/migrations/20261219000001_add_client_menus.sql
            </code>{" "}
            once in your Supabase SQL Editor to persist menus in Cloud (saved locally until then).
          </p>
        </div>
      </div>
      <Button size="sm" variant="outline" onClick={copySql} className="bg-card">
        {copied ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        {copied ? "Copied SQL" : "Copy Menu SQL"}
      </Button>
    </div>
  );
}

export function Step5MenuEditor({
  selectedMeals,
  value,
  onChange,
  embedded = false,
  stepLabel = "Step 5",
  title = "Meal plan / menu assignment",
}: {
  selectedMeals: MealName[];
  value: ClientMenuSchedule;
  onChange: (next: ClientMenuSchedule) => void;
  embedded?: boolean;
  stepLabel?: string;
  title?: string;
}) {
  const is6Day = value.mode === "6day";
  const visibleWeekdays: readonly Weekday6[] = is6Day ? WEEKDAYS_6 : WEEKDAYS_3;

  function getSlot(day: Weekday6, meal: MealName): MealMenuSlotEntry {
    const base = REPEAT_SOURCE_DAY[day];
    return (
      value.days[day]?.[meal] ??
      value.days[base]?.[meal] ??
      FIXED_3DAY_MASTER_MENU[base][meal]
    );
  }

  function updateSlot(
    day: Weekday6,
    meal: MealName,
    updater: (prev: MealMenuSlotEntry) => MealMenuSlotEntry
  ) {
    const prevSlot = getSlot(day, meal);
    const nextSlot = updater(prevSlot);
    onChange({
      ...value,
      days: {
        ...value.days,
        [day]: {
          ...(value.days[day] ?? {}),
          [meal]: nextSlot,
        },
      },
    });
  }

  function handleCustomizeDays() {
    onChange(expandScheduleTo6Days(value, selectedMeals));
  }

  function handleBackTo3Day() {
    const nextDays: ClientMenuSchedule["days"] = {};
    for (const day of WEEKDAYS_3) {
      if (value.days[day]) nextDays[day] = value.days[day];
    }
    onChange({
      mode: "3day",
      days: nextDays,
    });
  }

  function handleResetDefault() {
    const fresh = buildDefault3DayMenu(selectedMeals);
    onChange(is6Day ? expandScheduleTo6Days(fresh, selectedMeals) : fresh);
    toast.success("Reset to FuelBox Meal Minder 3-day rotating menu");
  }

  const body = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary/60 p-3 text-xs">
        <div className="text-muted-foreground">
          {is6Day ? (
            <span>
              <strong className="text-foreground">Custom 6-Day Mode:</strong>{" "}
              Customize Monday–Saturday individually ({selectedMeals.join(", ")}
              ).
            </span>
          ) : (
            <span>
              <strong className="text-foreground">Default 3-Day Rotation:</strong>{" "}
              Monday → Thursday, Tuesday → Friday, Wednesday → Saturday (
              {selectedMeals.join(", ")}).
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {!is6Day ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 bg-card text-xs font-semibold"
              onClick={handleCustomizeDays}
            >
              <CalendarRange className="size-3.5 text-primary" /> Customize the
              Days
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 bg-card text-xs"
              onClick={handleBackTo3Day}
            >
              Use 3-Day Repeat
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 text-xs"
            onClick={handleResetDefault}
          >
            <RotateCcw className="size-3.5" /> Reset Default
          </Button>
        </div>
      </div>

      {selectedMeals.length === 0 ? (
        <div className="rounded-xl border border-dashed py-8 text-center text-sm text-muted-foreground">
          Select at least one meal slot in Step 3 to configure the menu.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleWeekdays.map((day, idx) => (
            <div key={day} className="rounded-2xl border bg-secondary/25 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                <div>
                  <span className="font-semibold">
                    Day {idx + 1} · {day}
                  </span>
                  {!is6Day && REPEAT_TARGET_HINT[day] && (
                    <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">
                      {REPEAT_TARGET_HINT[day]}
                    </span>
                  )}
                </div>
              </div>

              <div
                className={`grid gap-4 ${
                  selectedMeals.length === 1
                    ? "md:grid-cols-1"
                    : selectedMeals.length === 2
                      ? "md:grid-cols-2"
                      : "md:grid-cols-3"
                }`}
              >
                {selectedMeals.map((meal) => {
                  const slot = getSlot(day, meal);
                  return (
                    <div
                      key={meal}
                      className="space-y-2.5 rounded-xl border bg-card p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                          {meal}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-xs"
                          onClick={() =>
                            updateSlot(day, meal, (prev) => ({
                              ...prev,
                              items: [...prev.items, { name: "", qty: "" }],
                            }))
                          }
                        >
                          <Plus className="size-3" /> Item
                        </Button>
                      </div>

                      <div>
                        <Label className="mb-1 block text-xs text-muted-foreground">
                          Dish / Label
                        </Label>
                        <Input
                          placeholder={`Enter ${meal.toLowerCase()} label…`}
                          value={slot.dish}
                          onChange={(e) =>
                            updateSlot(day, meal, (prev) => ({
                              ...prev,
                              dish: e.target.value,
                            }))
                          }
                        />
                      </div>

                      <div className="space-y-1.5">
                        {slot.items.map((item, itemIdx) => (
                          <div
                            key={itemIdx}
                            className="grid grid-cols-[minmax(0,1fr)_88px_auto] items-center gap-1.5"
                          >
                            <Input
                              placeholder="Item (e.g. Oats)"
                              value={item.name}
                              onChange={(e) =>
                                updateSlot(day, meal, (prev) => ({
                                  ...prev,
                                  items: prev.items.map((it, j) =>
                                    j === itemIdx
                                      ? { ...it, name: e.target.value }
                                      : it
                                  ),
                                }))
                              }
                            />
                            <Input
                              placeholder="Qty"
                              value={item.qty}
                              onChange={(e) =>
                                updateSlot(day, meal, (prev) => ({
                                  ...prev,
                                  items: prev.items.map((it, j) =>
                                    j === itemIdx
                                      ? { ...it, qty: e.target.value }
                                      : it
                                  ),
                                }))
                              }
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive"
                              aria-label="Remove item"
                              onClick={() =>
                                updateSlot(day, meal, (prev) => ({
                                  ...prev,
                                  items: prev.items.filter(
                                    (_, j) => j !== itemIdx
                                  ),
                                }))
                              }
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>

                      <Input
                        placeholder="Notes (optional)"
                        value={slot.notes ?? ""}
                        onChange={(e) =>
                          updateSlot(day, meal, (prev) => ({
                            ...prev,
                            notes: e.target.value,
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <Section
      step={stepLabel}
      title={title}
      right={
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
          {is6Day ? "6-Day Custom" : "3-Day Rotating"}
        </span>
      }
    >
      {body}
    </Section>
  );
}
