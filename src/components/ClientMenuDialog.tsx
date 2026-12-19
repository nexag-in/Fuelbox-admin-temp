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
  hydrateScheduleForMeals,
  saveClientMenu,
  useClientMenus,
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
  const selectedMeals = useMemo(
    () => activeMealsForClient(data, client.id),
    [data, client.id]
  );

  const existing = menusData?.byClientId[client.id]?.menu_days;
  const initialHydrated = useMemo(
    () => hydrateScheduleForMeals(existing, selectedMeals),
    [existing, selectedMeals]
  );
  const [draft, setDraft] = useState<ClientMenuSchedule | null>(null);
  const [busy, setBusy] = useState(false);

  const value = draft ?? initialHydrated;

  async function handleSave() {
    if (busy) return;
    setBusy(true);
    try {
      await saveClientMenu(
        client.id,
        value,
        selectedMeals,
        Boolean(menusData?.needsSchemaSetup)
      );
      await qc.invalidateQueries({ queryKey: clientMenuKeys.all });
      toast.success(
        `Menu updated for ${client.name} and synced to Kitchen Dashboard`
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
