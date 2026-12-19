import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { dayStatus, daySummary, formatDate, type DayMealStatus, type PlanDay } from "@/lib/schedule";
import { DaySummary } from "@/components/DaySummary";
import { cn } from "@/lib/utils";

const BOX: Record<DayMealStatus, string> = {
  delivered: "bg-day-done text-primary-foreground border-day-done",
  skipped: "bg-day-skip text-foreground border-day-skip",
  rejected: "bg-day-reject text-primary-foreground border-day-reject",
  upcoming: "bg-day-upcoming text-foreground border-primary/20",
};
const LABEL: Record<DayMealStatus, string> = { delivered: "Delivered", skipped: "Skipped", rejected: "Rejected", upcoming: "Pending" };

export function PlanTracker({ days, today, showSummary = false }: { days: PlanDay[]; today: string; showSummary?: boolean }) {
  if (!days.length) return <p className="text-xs text-muted-foreground">No delivery days.</p>;
  return (
    <div className="space-y-2">
      {showSummary && <DaySummary counts={daySummary(days)} compact />}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1.5">
        {days.map((d) => <DayBox key={d.date} d={d} today={today} />)}
      </div>
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        {(Object.keys(LABEL) as DayMealStatus[]).map((k) => (
          <span key={k} className="flex items-center gap-1"><span className={cn("size-3 rounded border", BOX[k])} />{LABEL[k]}</span>
        ))}
        <span className="flex items-center gap-1"><span className="size-3 rounded border border-dashed border-foreground/50" />Carried forward</span>
      </div>
    </div>
  );
}

function DayBox({ d, today }: { d: PlanDay; today: string }) {
  const [open, setOpen] = useState(false);
  const st = dayStatus(d);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button aria-label={`Day ${d.n} ${d.date} ${LABEL[st]}`}
          className={cn("flex aspect-square flex-col items-center justify-center rounded-lg border text-[11px] font-semibold leading-none",
            BOX[st], d.carry && "border-2 border-dashed border-foreground/50", d.date === today && "ring-2 ring-ring ring-offset-1")}>
          {d.n}<span className="mt-0.5 text-[9px] font-normal opacity-80">{d.date.slice(8)}/{d.date.slice(5, 7)}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-3 text-sm">
        <p className="font-semibold">Day {d.n} · {formatDate(d.date)}</p>
        {d.carry && <p className="text-xs text-muted-foreground">Carried-forward day</p>}
        <ul className="mt-2 space-y-1">
          {d.meals.map((m) => (
            <li key={m.meal} className="flex items-center justify-between">
              <span>{m.meal}</span><span className={cn("rounded px-1.5 py-0.5 text-xs", BOX[m.status])}>{LABEL[m.status]}</span>
            </li>
          ))}
        </ul>
        <Button size="sm" variant="ghost" className="mt-2 w-full" onClick={() => setOpen(false)}>Close</Button>
      </PopoverContent>
    </Popover>
  );
}
