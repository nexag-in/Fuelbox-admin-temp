import { Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  Banknote,
  BookOpen,
  Box,
  CalendarCheck,
  ChefHat,
  ClipboardCheck,
  Download,
  FileBarChart,
  FileCheck2,
  HandCoins,
  History,
  LayoutDashboard,
  Menu,
  Package,
  PiggyBank,
  ShoppingBasket,
  Truck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  useClearAllMenusFreshOnce,
} from "@/lib/client-menus";
import {
  useReconcileNegativeBalancesOnce,
  useSeedProfit12kOnce,
} from "@/lib/finance-data";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/boxes", label: "Boxes", icon: Box },
  { to: "/clients", label: "Clients", icon: Users },
  { to: "/clients/new", label: "New Client", icon: UserPlus },
  { to: "/tracking", label: "Tracking", icon: CalendarCheck },
  { to: "/status", label: "Status", icon: ClipboardCheck },
  { to: "/eod", label: "EOD", icon: FileCheck2 },
  { to: "/kitchen", label: "Kitchen Dashboard", icon: ChefHat },
  { to: "/fixed-menu", label: "Fixed Menu", icon: BookOpen },
] as const;

const FINANCE_NAV = [
  { to: "/finance", label: "Finance", icon: Banknote },
  { to: "/finance/product", label: "Product Material", icon: Package },
  { to: "/finance/profit", label: "Profit Management", icon: PiggyBank },
  { to: "/finance/food", label: "Food Material", icon: ShoppingBasket },
  { to: "/finance/delivery", label: "Delivery", icon: Truck },
  { to: "/finance/history", label: "Payment History", icon: History },
  { to: "/finance/income", label: "Income Entry", icon: Wallet },
  { to: "/finance/balance", label: "Balance Payment", icon: HandCoins },
  { to: "/finance/conversion", label: "Trial / Package Conversion", icon: ArrowLeftRight },
  { to: "/finance/reports", label: "Financial Reports", icon: FileBarChart },
  { to: "/finance/excel", label: "Excel Downloads", icon: Download },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useClearAllMenusFreshOnce();
  useSeedProfit12kOnce();
  useReconcileNegativeBalancesOnce();
  return (
    <div className="min-h-screen">
      <div className="bg-wine text-wine-foreground">
        <div className="flex items-center justify-between px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <button className="md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
            <span className="font-serif text-lg font-bold tracking-wide">TFBC · Meal Box</span>
          </div>
          <span className="hidden text-xs uppercase tracking-[0.2em] opacity-70 sm:block">Client Manager</span>
        </div>
      </div>
      <div className="flex">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 top-[52px] z-30 w-60 overflow-y-auto border-r bg-sidebar p-4 transition-transform md:sticky md:top-0 md:h-[calc(100vh-52px)] md:translate-x-0",
            open ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <nav className="flex flex-col gap-1">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                onClick={() => setOpen(false)}
                activeOptions={{ exact: true }}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                activeProps={{ className: "!bg-primary !text-primary-foreground" }}
              >
                <n.icon className="size-4 shrink-0" />
                {n.label}
              </Link>
            ))}

            <div className="mt-4 mb-1 px-3 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground/80">
              Finance
            </div>
            {FINANCE_NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                onClick={() => setOpen(false)}
                activeOptions={{ exact: true }}
                className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                activeProps={{ className: "!bg-primary !text-primary-foreground" }}
              >
                <n.icon className="size-4 shrink-0" />
                <span className="truncate">{n.label}</span>
              </Link>
            ))}
          </nav>
        </aside>
        {open && <div className="fixed inset-0 top-[52px] z-20 bg-foreground/20 md:hidden" onClick={() => setOpen(false)} />}
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}

export function Pill({ active, onClick, children, className }: { active: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-all",
        active ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-secondary text-secondary-foreground hover:border-primary/40",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Section({ title, step, children, right }: { title: string; step?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-sm md:p-6">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          {step && <p className="text-xs font-semibold uppercase tracking-widest text-primary">{step}</p>}
          <h2 className="text-xl font-bold">{title}</h2>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function StatusTag({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "bg-accent text-accent-foreground",
    skipped: "bg-warning/25 text-foreground",
    upcoming: "bg-secondary text-secondary-foreground",
    completed: "bg-muted text-muted-foreground",
    pending: "bg-day-upcoming text-foreground",
    ended: "bg-muted text-muted-foreground",
    converted: "bg-wine/10 text-wine",
    inactive: "bg-muted text-muted-foreground line-through",
  };
  const label: Record<string, string> = { skipped: "Skipped Today" };
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize", map[status] ?? map["completed"])}>
      {label[status] ?? status}
    </span>
  );
}

export function DietTag({ diet }: { diet?: string | undefined }) {
  const val = diet === "vegetarian" || diet === "eggetarian" ? diet : "non_vegetarian";
  const styles: Record<string, string> = {
    vegetarian: "bg-accent text-accent-foreground border border-primary/25",
    eggetarian: "bg-warning/25 text-foreground border border-warning/40",
    non_vegetarian: "bg-wine/10 text-wine border border-wine/20",
  };
  const labels: Record<string, string> = {
    vegetarian: "Veg",
    eggetarian: "Eggetarian",
    non_vegetarian: "Non-Veg",
  };
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", styles[val])}>
      {labels[val]}
    </span>
  );
}
