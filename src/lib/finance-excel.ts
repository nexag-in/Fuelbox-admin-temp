import * as XLSX from "xlsx";
import { ddmmyyyy } from "./finance-utils";

export type Col = {
  header: string;
  key: string;
  type?: "money" | "date" | "text" | "number";
  width?: number;
};

export type SheetDef =
  | {
      name: string;
      kind: "table";
      columns: Col[];
      rows: Record<string, unknown>[];
      totals?: boolean;
    }
  | {
      name: string;
      kind: "summary";
      title: string;
      items: { label: string; value: number | string; money?: boolean }[];
    };

const MONEY_FMT = '"₹"#,##,##0.00';

function tableSheet(def: Extract<SheetDef, { kind: "table" }>) {
  const aoa: unknown[][] = [def.columns.map((c) => c.header)];
  for (const r of def.rows) {
    aoa.push(
      def.columns.map((c) => {
        const v = r[c.key];
        if (c.type === "money" || c.type === "number")
          return v == null || v === "" ? null : Number(v);
        if (c.type === "date") return ddmmyyyy(v as string);
        return v ?? "";
      })
    );
  }
  if (def.totals && def.rows.length) {
    aoa.push(
      def.columns.map((c, i) =>
        i === 0 ? "TOTAL" : c.type === "money" ? null : ""
      )
    );
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const last = aoa.length;
  def.columns.forEach((c, ci) => {
    if (c.type !== "money") return;
    const col = XLSX.utils.encode_col(ci);
    for (let r = 2; r <= last; r++) {
      const ref = `${col}${r}`;
      if (def.totals && r === last && def.rows.length) {
        ws[ref] = {
          t: "n",
          f: `SUM(${col}2:${col}${last - 1})`,
          z: MONEY_FMT,
        };
      } else if (ws[ref] && ws[ref].t === "n") {
        ws[ref].z = MONEY_FMT;
      }
    }
  });
  ws["!cols"] = def.columns.map((c) => ({
    wch: c.width ?? Math.max(12, c.header.length + 4),
  }));
  ws["!autofilter"] = {
    ref: `A1:${XLSX.utils.encode_col(def.columns.length - 1)}1`,
  };
  return ws;
}

function summarySheet(def: Extract<SheetDef, { kind: "summary" }>) {
  const aoa: unknown[][] = [
    [def.title],
    [`Generated on ${ddmmyyyy(new Date())}`],
    [],
    ["Particular", "Amount"],
  ];
  for (const it of def.items) aoa.push([it.label, it.value]);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  def.items.forEach((it, i) => {
    const ref = `B${i + 5}`;
    if (it.money !== false && typeof it.value === "number" && ws[ref]) {
      ws[ref].z = MONEY_FMT;
    }
  });
  ws["!cols"] = [{ wch: 36 }, { wch: 22 }];
  return ws;
}

export function buildWorkbook(sheets: SheetDef[]) {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();
  for (const s of sheets) {
    let name = s.name.replace(/[\\/?*[\]:]/g, "").slice(0, 31);
    while (used.has(name)) name = name.slice(0, 29) + "_" + used.size;
    used.add(name);
    XLSX.utils.book_append_sheet(
      wb,
      s.kind === "table" ? tableSheet(s) : summarySheet(s),
      name
    );
  }
  return wb;
}

export function downloadWorkbook(sheets: SheetDef[], filename: string) {
  const wb = buildWorkbook(sheets);
  XLSX.writeFile(wb, filename);
}
