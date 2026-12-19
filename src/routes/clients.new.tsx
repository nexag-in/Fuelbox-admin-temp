import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/AppShell";
import { NewClientPlans, MealPlansSummary } from "@/components/NewClientPlans";
import { MenuSetupNotice, Step5MenuEditor } from "@/components/Step5MenuEditor";
import { initialMealPlans, mealPlanInputs, validateMealPlans } from "@/lib/meal-plans";
import {
  buildDefault3DayMenu,
  DEFAULT_FIXED_3DAY_MENU,
  hydrateScheduleForMeals,
  isScheduleDifferentFromFixed,
  saveClientMenu,
  useClientMenus,
  useFixedMenu,
  type ClientMenuSchedule,
} from "@/lib/client-menus";
import type { MealName } from "@/lib/schedule";
import { createClient, DIET_OPTIONS, peekNextCode, type DietType } from "@/lib/data";

export const Route = createFileRoute("/clients/new")({
  head: () => ({
    meta: [
      { title: "New Client — TFBC Meal Box" },
      { name: "description", content: "Onboard a new meal box client with goal, meals, plan and payment." },
      { property: "og:title", content: "New Client — TFBC Meal Box" },
      { property: "og:description", content: "Onboard a new meal box client with goal, meals, plan and payment." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewClient,
});

const infoSchema = z.object({
  name: z.string().trim().min(1, "Enter client name").max(100),
  phone: z.string().trim().regex(/^\d{10}$/, "Mobile must be 10 digits"),
  address: z.string().trim().min(1, "Enter delivery address").max(500),
});

function NewClient() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: code } = useQuery({ queryKey: ["next-code"], queryFn: peekNextCode });
  const { data: menusData } = useClientMenus();
  const { data: fixedData } = useFixedMenu();
  const liveFixed = fixedData?.menu ?? DEFAULT_FIXED_3DAY_MENU;
  const [info, setInfo] = useState<{
    name: string;
    phone: string;
    address: string;
    diet_type: DietType;
  }>({ name: "", phone: "", address: "", diet_type: "non_vegetarian" });
  const [plans, setPlans] = useState(initialMealPlans);
  const [selected, setSelected] = useState<MealName[]>(["Lunch"]);
  const [goal, setGoal] = useState("");
  const [menuRaw, setMenuRaw] = useState<ClientMenuSchedule>(() =>
    buildDefault3DayMenu(["Lunch"], DEFAULT_FIXED_3DAY_MENU)
  );
  const [busy, setBusy] = useState(false);

  const menuSchedule = useMemo(
    () => hydrateScheduleForMeals(menuRaw, selected, liveFixed),
    [menuRaw, selected, liveFixed]
  );

  const submit = async () => {
    const r = infoSchema.safeParse(info);
    if (!r.success) { toast.error(r.error.issues[0]?.message ?? "Check details"); return; }
    const err = validateMealPlans(plans, selected, goal);
    if (err) { toast.error(err); return; }
    setBusy(true);
    try {
      const c = await createClient(
        { ...r.data, diet_type: info.diet_type },
        mealPlanInputs(plans, selected, goal)
      );
      const isCustom = isScheduleDifferentFromFixed(menuSchedule, selected, liveFixed);
      await saveClientMenu(
        c.id,
        menuSchedule,
        selected,
        Boolean(menusData?.needsSchemaSetup),
        isCustom
      );
      await qc.invalidateQueries();
      toast.success(`${c.code} created`);
      nav({ to: "/clients/$id", params: { id: c.id } });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-6 text-3xl font-bold md:text-4xl">New client</h1>
      <MenuSetupNotice needsSchemaSetup={menusData?.needsSchemaSetup} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Section title="Client details" right={<span className="rounded-full bg-wine px-3 py-1 font-mono text-sm font-semibold text-wine-foreground">{code ?? "…"}</span>}>
            <div className="grid gap-4 md:grid-cols-2">
              <div><Label className="mb-2 block">Client name</Label><Input maxLength={100} value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} /></div>
              <div><Label className="mb-2 block">Mobile number</Label><Input type="tel" inputMode="numeric" maxLength={10} value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value.replace(/\D/g, "") })} /></div>
              <div className="md:col-span-2"><Label className="mb-2 block">Delivery address</Label><Textarea maxLength={500} value={info.address} onChange={(e) => setInfo({ ...info, address: e.target.value })} /></div>
              <div className="md:col-span-2">
                <Label className="mb-2 block">Diet preference</Label>
                <div className="grid grid-cols-3 gap-2">
                  {DIET_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      type="button"
                      variant={info.diet_type === opt.value ? "default" : "outline"}
                      aria-pressed={info.diet_type === opt.value}
                      onClick={() => setInfo({ ...info, diet_type: opt.value })}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </Section>
          <NewClientPlans plans={plans} selected={selected} goal={goal} onPlansChange={setPlans} onSelectedChange={setSelected} onGoalChange={setGoal} />
          <Step5MenuEditor
            selectedMeals={selected}
            fixedMenu={liveFixed}
            value={menuSchedule}
            onChange={setMenuRaw}
          />
        </div>
        <div className="lg:sticky lg:top-6 lg:self-start">
          <MealPlansSummary plans={plans} selected={selected} goal={goal}>
            <Button onClick={submit} disabled={busy} variant="secondary" className="mt-5 w-full">{busy ? "Saving…" : "Create client"}</Button>
          </MealPlansSummary>
        </div>
      </div>
    </div>
  );
}
