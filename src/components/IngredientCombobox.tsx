import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  getIngredientDefaultUnit,
  MASTER_INGREDIENTS,
  normalizeIngredientName,
} from "@/lib/ingredients";
import { cn } from "@/lib/utils";

export function IngredientCombobox({
  value,
  otherNamesInMeal = [],
  extraOptions = [],
  onSelect,
  className,
}: {
  value: string;
  otherNamesInMeal?: string[];
  extraOptions?: string[];
  onSelect: (canonicalName: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const currentNorm = value.trim() ? normalizeIngredientName(value) : "";

  const otherSet = useMemo(
    () =>
      new Set(
        otherNamesInMeal
          .filter(Boolean)
          .map((n) => normalizeIngredientName(n).toLowerCase())
      ),
    [otherNamesInMeal]
  );

  const options = useMemo(() => {
    const map = new Map<string, { name: string; unit: "g" | "pcs" }>();
    for (const m of MASTER_INGREDIENTS) {
      map.set(m.name.toLowerCase(), { name: m.name, unit: m.unit });
    }
    for (const ex of extraOptions) {
      const canon = normalizeIngredientName(ex);
      if (!canon) continue;
      if (!map.has(canon.toLowerCase())) {
        map.set(canon.toLowerCase(), {
          name: canon,
          unit: getIngredientDefaultUnit(canon),
        });
      }
    }
    if (currentNorm && !map.has(currentNorm.toLowerCase())) {
      map.set(currentNorm.toLowerCase(), {
        name: currentNorm,
        unit: getIngredientDefaultUnit(currentNorm),
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [extraOptions, currentNorm]);

  const trimmedSearch = search.trim();
  const normalizedSearch = trimmedSearch
    ? normalizeIngredientName(trimmedSearch)
    : "";
  const exactExists =
    Boolean(normalizedSearch) &&
    options.some(
      (o) => o.name.toLowerCase() === normalizedSearch.toLowerCase()
    );

  function pick(name: string) {
    onSelect(name);
    setOpen(false);
    setSearch("");
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "h-8 w-full justify-between bg-card px-2.5 text-left text-sm font-medium",
            !currentNorm && "text-muted-foreground",
            className
          )}
        >
          <span className="truncate">
            {currentNorm || "Select ingredient…"}
          </span>
          <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Command shouldFilter={true}>
          <CommandInput
            placeholder="Search ingredient…"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty className="p-2 text-center text-xs text-muted-foreground">
              {normalizedSearch ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="w-full justify-start gap-1.5 text-xs"
                  onClick={() => pick(normalizedSearch)}
                >
                  <Plus className="h-3.5 w-3.5" /> Add &ldquo;{normalizedSearch}&rdquo;
                </Button>
              ) : (
                "No ingredient found."
              )}
            </CommandEmpty>
            <CommandGroup>
              {options.map((opt) => {
                const isSelected =
                  currentNorm.toLowerCase() === opt.name.toLowerCase();
                const inMeal = otherSet.has(opt.name.toLowerCase());
                return (
                  <CommandItem
                    key={opt.name}
                    value={`${opt.name} ${MASTER_INGREDIENTS.find((m) => m.name === opt.name)?.aliases?.join(" ") ?? ""}`}
                    onSelect={() => pick(opt.name)}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Check
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          isSelected ? "opacity-100 text-primary" : "opacity-0"
                        )}
                      />
                      <span className="truncate font-medium">{opt.name}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {inMeal && (
                        <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">
                          Merge
                        </span>
                      )}
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {opt.unit}
                      </span>
                    </div>
                  </CommandItem>
                );
              })}
              {normalizedSearch && !exactExists && (
                <CommandItem
                  value={`add-new-${normalizedSearch}`}
                  onSelect={() => pick(normalizedSearch)}
                  className="mt-1 border-t text-xs font-semibold text-primary"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add &ldquo;{normalizedSearch}&rdquo; (New)
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
