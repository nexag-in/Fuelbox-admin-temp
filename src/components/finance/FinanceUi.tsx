import type { ReactNode } from "react";
import { Check, Copy, Database, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { RangeKey } from "@/lib/finance-utils";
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
