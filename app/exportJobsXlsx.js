import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import {
  DEFAULT_JOBS_DB_PATH,
  openJobsDb,
  PROJECT_ROOT,
} from "./jobsDb.js";
import { readRegionFromArgv } from "./region.js";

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

async function run() {
  const region = readRegionFromArgv();

  if (region === "Canada") {
    console.log(
      "Canada listings are not stored in SQLite. Run `npm run start:canada` to scrape and write an `.xlsx` file directly.",
    );
    return;
  }

  const dbPath = process.env.OUT?.trim() || DEFAULT_JOBS_DB_PATH;
  const outPath = resolveXlsxOutputPath(region);

  const db = openJobsDb(dbPath);
  try {
    const rows = db
      .prepare(
        `
      SELECT
        job_title AS "Role",
        company_name AS "Company",
        job_detail_page_link AS "Job detail URL",
        apply_url AS "Apply URL"
      FROM jobs
      WHERE region = ?
      ORDER BY (date_posted IS NULL), date_posted DESC, id DESC
    `,
      )
      .all(region);

    if (rows.length === 0) {
      console.log(`No jobs for region "${region}" in ${dbPath}.`);
      return;
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Jobs");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    XLSX.writeFile(wb, outPath);
    console.log(`Wrote ${rows.length} row(s) to ${outPath}`);
  } finally {
    db.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
