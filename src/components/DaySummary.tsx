import { CalendarDays, CircleCheck, Clock, Ban } from "lucide-react";
import type { daySummary } from "@/lib/schedule";
import { cn } from "@/lib/utils";

export function DaySummary({ counts, compact = false }: { counts: ReturnType<typeof daySummary>; compact?: boolean }) {
  const items = [
    { label: "Total days", value: counts.total, icon: CalendarDays, color: "text-foreground" },
    { label: "Total delivered", value: counts.delivered, icon: CircleCheck, color: "text-day-done" },
    { label: "Total skipped", value: counts.skipped, icon: Ban, color: "text-foreground" },
    { label: "Remaining days", value: counts.remaining, icon: Clock, color: "text-primary" },
  ];
  return (
    <dl aria-label="Delivery day summary" className={cn("grid grid-cols-2 gap-3 sm:grid-cols-4", compact && "gap-2")}>
      {items.map(({ label, value, icon: Icon, color }) => (
        <div key={label} className={cn("min-w-0", compact ? "border-b py-2" : "rounded-lg border bg-card p-4")}>
          <dt className="flex items-start gap-1.5 text-xs text-muted-foreground"><Icon className="size-3.5 shrink-0" />{label}</dt>
          <dd className={cn("mt-1 font-bold tabular-nums", compact ? "text-xl" : "text-2xl", color)}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}