import { formatNumericDateTime } from "@/lib/format";
import type { CellValue, ColumnFormat } from "@/modules/administration/domain/export-datasets";

/** Human-readable text for CSV and PDF. XLSX keeps native types instead. */
export function formatCell(value: CellValue, format: ColumnFormat): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return formatNumericDateTime(value);
  if (format === "percent" && typeof value === "number") return `%${value}`;
  return String(value);
}
