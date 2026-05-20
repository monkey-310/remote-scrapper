import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Project root (parent of `app/`). */
export const PROJECT_ROOT = path.resolve(__dirname, "..");

const XLSX_HEADERS = ["Role", "Company", "Job detail URL", "Apply URL"];

export function defaultExportPath(region) {
  const dir = path.join(PROJECT_ROOT, "data", "export");
  const safe = region.replace(/\s+/g, "_");
  const d = new Date().toISOString().slice(0, 10);
  return path.join(dir, `jobs_${safe}_${d}.xlsx`);
}

/** Resolved path: `XLSX_OUT` env or default under `data/export/`. */
export function resolveXlsxOutputPath(region, env = process.env) {
  const outRaw = env.XLSX_OUT?.trim();
  return path.resolve(outRaw || defaultExportPath(region));
}

/**
 * Writes in-memory scraper rows (camelCase) to an `.xlsx` file.
 * @param {Array<{ jobTitle?: string, companyName?: string, jobDetailPageLink?: string, applyUrl?: string }>} rows
 */
export function writeScrapedJobRowsToXlsx(rows, outPath) {
  const sheetRows = rows.map((r) => ({
    Role: r.jobTitle ?? "",
    Company: r.companyName ?? "",
    "Job detail URL": r.jobDetailPageLink ?? "",
    "Apply URL": r.applyUrl ?? "",
  }));

  const ws =
    sheetRows.length > 0
      ? XLSX.utils.json_to_sheet(sheetRows)
      : XLSX.utils.aoa_to_sheet([XLSX_HEADERS]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Jobs");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  XLSX.writeFile(wb, outPath);
}
