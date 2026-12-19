import type { ReactNode } from "react";
import { CalendarIcon, Check, Copy, Database, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatDate, todayISO } from "@/lib/schedule";
import {
  createFinanceDateFilter,
  type FinanceDateFilter,
  type FinanceFilterMode,
  type RangeKey,
} from "@/lib/finance-utils";
import { FINANCE_SETUP_SQL } from "@/lib/finance-data";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Finance
        </p>
        <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
        {subtitle && (
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "default",
  hint,
}: {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "primary" | "dark" | "warn";
  hint?: string;
}) {
  return (
    <Card
      className={cn(
        "relative overflow-hidden rounded-2xl border p-5 shadow-sm",
        tone === "primary" &&
          "border-0 bg-gradient-primary text-primary-foreground",
        tone === "dark" && "border-0 bg-wine text-wine-foreground"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div
          className={cn(
            "text-xs font-medium uppercase tracking-wider",
            tone === "default" || tone === "warn"
              ? "text-muted-foreground"
              : "opacity-80"
          )}
        >
          {label}
        </div>
        {Icon && (
          <Icon
            className={cn(
              "h-4 w-4 shrink-0",
              tone === "warn"
                ? "text-destructive"
                : tone === "default"
                  ? "text-primary"
                  : "opacity-80"
            )}
          />
        )}
      </div>
      <div className="mt-3 font-serif text-2xl font-bold tabular-nums">
        {value}
      </div>
      {hint && (
        <div
          className={cn(
            "mt-1 text-xs",
            tone === "default" || tone === "warn"
              ? "text-muted-foreground"
              : "opacity-75"
          )}
        >
          {hint}
        </div>
      )}
    </Card>
  );
}

const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const parseLocal = (s: string) => {
  const p = s.split("-").map(Number);
  return new Date(p[0] ?? 2026, (p[1] ?? 1) - 1, p[2] ?? 1);
};

export function useFinanceDateFilter(initialMode: FinanceFilterMode = "all") {
  return useState<FinanceDateFilter>(() =>
    createFinanceDateFilter(initialMode, todayISO())
  );
}

export function formatFinanceFilterLabel(filter: FinanceDateFilter): string {
  const today = todayISO();
  if (filter.mode === "all" || (!filter.from && !filter.to)) return "All Time";
  if (filter.mode === "today" || (filter.from === today && filter.to === today)) {
    return "Today";
  }
  if (filter.mode === "day" && filter.from) return formatDate(filter.from);
  if (filter.mode === "month" && filter.from) {
    return parseLocal(filter.from).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });
  }
  if (filter.from && filter.to) {
    return `${formatDate(filter.from)} → ${formatDate(filter.to)}`;
  }
  return filter.from ? formatDate(filter.from) : "Custom";
}

/** Exact main-dashboard date filter bar (All, Today, Day, Month, From – To + Calendar Popover). */
export function FinancePeriodBar({
  value,
  onChange,
}: {
  value: FinanceDateFilter;
  onChange: (next: FinanceDateFilter) => void;
}) {
  const today = todayISO();
  const [open, setOpen] = useState(false);

  const pickMode = (mode: FinanceFilterMode) => {
    const next = createFinanceDateFilter(mode, today);
    onChange(next);
    if (mode === "day" || mode === "month" || mode === "range") {
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const fromStr = value.from ?? today;
  const toStr = value.to ?? fromStr;
  const label = formatFinanceFilterLabel(value);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap rounded-full border bg-card p-1">
        {(
          [
            ["all", "All"],
            ["today", "Today"],
            ["day", "Day"],
            ["month", "Month"],
            ["range", "From – To"],
          ] as const
        ).map(([mode, text]) => (
          <button
            key={mode}
            type="button"
            onClick={() => pickMode(mode)}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium transition-colors",
              value.mode === mode
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {text}
          </button>
        ))}
      </div>

      {value.mode !== "all" && value.mode !== "today" && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="bg-card">
              <CalendarIcon className="size-4" />
              {label}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="end">
            {value.mode === "day" && (
              <Calendar
                mode="single"
                selected={parseLocal(fromStr)}
                defaultMonth={parseLocal(fromStr)}
                className="pointer-events-auto p-3"
                onSelect={(d) => {
                  if (d) {
                    const iso = isoLocal(d);
                    onChange({ mode: "day", from: iso, to: iso });
                    setOpen(false);
                  }
                }}
              />
            )}
            {value.mode === "month" && (
              <div className="p-3">
                <p className="mb-2 text-xs text-muted-foreground">
                  Tap any day to choose its whole month
                </p>
                <Calendar
                  mode="single"
                  selected={parseLocal(fromStr)}
                  defaultMonth={parseLocal(fromStr)}
                  captionLayout="dropdown"
                  className="pointer-events-auto"
                  onSelect={(d) => {
                    if (d) {
                      onChange({
                        mode: "month",
                        from: isoLocal(new Date(d.getFullYear(), d.getMonth(), 1)),
                        to: isoLocal(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
                      });
                      setOpen(false);
                    }
                  }}
                />
              </div>
            )}
            {value.mode === "range" && (
              <Calendar
                mode="range"
                selected={{ from: parseLocal(fromStr), to: parseLocal(toStr) }}
                defaultMonth={parseLocal(fromStr)}
                numberOfMonths={1}
                className="pointer-events-auto p-3"
                onSelect={(r) => {
                  if (r?.from) {
                    onChange({
                      mode: "range",
                      from: isoLocal(r.from),
                      to: isoLocal(r.to ?? r.from),
                    });
                  }
                }}
              />
            )}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

export function DateFilter({
  range,
  setRange,
  from,
  setFrom,
  to,
  setTo,
}: {
  range: RangeKey;
  setRange: (r: RangeKey) => void;
  from: string;
  setFrom: (s: string) => void;
  to: string;
  setTo: (s: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={range} onValueChange={(v) => setRange(v as RangeKey)}>
        <SelectTrigger className="w-40 bg-card">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All time</SelectItem>
          <SelectItem value="today">Today</SelectItem>
          <SelectItem value="yesterday">Yesterday</SelectItem>
          <SelectItem value="week">This Week</SelectItem>
          <SelectItem value="month">This Month</SelectItem>
          <SelectItem value="custom">Custom Range</SelectItem>
        </SelectContent>
      </Select>
      {range === "custom" && (
        <>
          <Input
            type="date"
            className="w-40 bg-card"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-label="From date"
          />
          <Input
            type="date"
            className="w-40 bg-card"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-label="To date"
          />
        </>
      )}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const v =
    status === "Fully Paid"
      ? "default"
      : status === "Partially Paid"
        ? "secondary"
        : status === "removed"
          ? "destructive"
          : "outline";
  return (
    <Badge variant={v as "default"}>
      {status === "removed" ? "Removed" : status}
    </Badge>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && (
        <span className="block text-xs text-muted-foreground">{hint}</span>
      )}
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="py-10 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

export function SchemaSetupNotice({
  needsSchemaSetup,
}: {
  needsSchemaSetup?: boolean | undefined;
}) {
  const [copied, setCopied] = useState(false);
  if (!needsSchemaSetup) return null;

  async function copySql() {
    try {
      await navigator.clipboard.writeText(FINANCE_SETUP_SQL);
      setCopied(true);
      toast.success("Finance migration SQL copied to clipboard");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Could not copy automatically — see supabase/migrations/20261219000000_add_finance_tables.sql");
    }
  }

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/60 bg-warning/15 p-4 text-sm">
      <div className="flex items-start gap-3">
        <Database className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div>
          <p className="font-semibold">
            New Finance tables not created in Supabase yet
          </p>
          <p className="text-xs text-muted-foreground">
            Existing client tables remain untouched. Run{" "}
            <code className="rounded bg-card px-1 py-0.5">
              supabase/migrations/20261219000000_add_finance_tables.sql
            </code>{" "}
            once in your Supabase SQL Editor to persist Finance records in Cloud (entries currently save in browser cache until run).
          </p>
        </div>
      </div>
      <Button size="sm" variant="outline" onClick={copySql} className="bg-card">
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Copied SQL" : "Copy Migration SQL"}
      </Button>
    </div>
  );
}
