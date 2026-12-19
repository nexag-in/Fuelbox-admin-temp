import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MenuSetupNotice, Step5MenuEditor } from "./Step5MenuEditor";
import {
  activeMealsForClient,
  clientMenuKeys,
  DEFAULT_FIXED_3DAY_MENU,
  hydrateScheduleForMeals,
  isScheduleDifferentFromFixed,
  saveClientMenu,
  useClientMenus,
  useFixedMenu,
  type ClientMenuSchedule,
} from "@/lib/client-menus";
import type { AllData, Client } from "@/lib/data";

export function ClientMenuDialog({
  open,
  onOpenChange,
  client,
  data,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  client: Client;
  data: AllData;
}) {
  const qc = useQueryClient();
  const { data: menusData } = useClientMenus();
  const { data: fixedData } = useFixedMenu();
  const liveFixed = fixedData?.menu ?? DEFAULT_FIXED_3DAY_MENU;

  const selectedMeals = useMemo(
    () => activeMealsForClient(data, client.id),
    [data, client.id]
  );

  const existing = menusData?.byClientId[client.id]?.menu_days;
  const initialHydrated = useMemo(
    () => hydrateScheduleForMeals(existing, selectedMeals, liveFixed),
    [existing, selectedMeals, liveFixed]
  );
  const [draft, setDraft] = useState<ClientMenuSchedule | null>(null);
  const [busy, setBusy] = useState(false);

  const value = draft ?? initialHydrated;

  async function handleSave() {
    if (busy) return;
    setBusy(true);
    try {
      const isCustom =
        Boolean(value.is_customized) &&
        isScheduleDifferentFromFixed(value, selectedMeals, liveFixed);
      await saveClientMenu(
        client.id,
        value,
        selectedMeals,
        Boolean(menusData?.needsSchemaSetup),
        isCustom
      );
      await qc.invalidateQueries({ queryKey: clientMenuKeys.all });
      toast.success(
        isCustom
          ? `Custom menu saved for ${client.name} (protected from Fixed Menu updates)`
          : `Menu synced to Fixed Menu for ${client.name}`
      );
      setDraft(null);
      onOpenChange(false);
    } catch (err) {
      toast.error((err as Error).message || "Failed to save menu");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setDraft(null);
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto bg-background sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-serif">
            Menu Update · {client.name} ({client.code})
          </DialogTitle>
        </DialogHeader>
        <MenuSetupNotice needsSchemaSetup={menusData?.needsSchemaSetup} />
        <Step5MenuEditor
          embedded
          selectedMeals={selectedMeals}
          fixedMenu={liveFixed}
          value={value}
          onChange={setDraft}
        />
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setDraft(null);
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            Save / Update Menu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
