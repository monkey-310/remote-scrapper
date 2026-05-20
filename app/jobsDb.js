import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { LEGION_VALUES } from "./region.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Project root (parent of `app/`). */
export const PROJECT_ROOT = path.resolve(__dirname, "..");

/** Default SQLite file when `OUT` is unset (under `data/db/`). */
export const DEFAULT_JOBS_DB_PATH = path.join(
  PROJECT_ROOT,
  "data",
  "db",
  "jobs.sqlite",
);

/** Eligible for bidding push (not tried yet). */
export const BIDDING_PENDING = null;
export const BIDDING_PUSHED = "pushed";
export const BIDDING_REJECTED = "rejected";
/** Excluded company list — not sent to API; distinct from API rejection. */
export const BIDDING_BAN = "BIDDING_BAN";
export { LEGION_VALUES };

export function openJobsDb(filePath) {
  const resolved = path.resolve(filePath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const db = new Database(resolved);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER NOT NULL PRIMARY KEY,
      date_posted TEXT,
      job_detail_page_link TEXT,
      apply_url TEXT,
      company_name TEXT,
      job_title TEXT,
      job_description_summary TEXT,
      two_line_job_description_summary TEXT,
      description TEXT,
      requirements TEXT,
      benefits TEXT,
      region TEXT NOT NULL DEFAULT 'US' CHECK (region IN ('US', 'Latin America', 'Europe', 'Canada')),
      bidding_status TEXT,
      inserted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  ensureRegionColumn(db);
  ensureJobsRegionAllowsCanada(db);
  return db;
}

function ensureRegionColumn(db) {
  const columns = db.prepare("PRAGMA table_info(jobs)").all();
  const hasRegion = columns.some((c) => c.name === "region");
  if (!hasRegion) {
    db.exec(
      "ALTER TABLE jobs ADD COLUMN region TEXT NOT NULL DEFAULT 'US' CHECK (region IN ('US', 'Latin America', 'Europe', 'Canada'))",
    );
  }
  db.exec("UPDATE jobs SET region = 'US' WHERE region IS NULL OR TRIM(region) = ''");
}

/** Rebuild `jobs` when an older DB has region CHECK without `Canada`. */
function ensureJobsRegionAllowsCanada(db) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'jobs'")
    .get();
  const sql = row?.sql ?? "";
  if (!sql.includes("region") || sql.includes("'Canada'")) return;
  if (!sql.toLowerCase().includes("check")) return;

  db.exec(`
    CREATE TABLE jobs__region_mig (
      id INTEGER NOT NULL PRIMARY KEY,
      date_posted TEXT,
      job_detail_page_link TEXT,
      apply_url TEXT,
      company_name TEXT,
      job_title TEXT,
      job_description_summary TEXT,
      two_line_job_description_summary TEXT,
      description TEXT,
      requirements TEXT,
      benefits TEXT,
      region TEXT NOT NULL DEFAULT 'US' CHECK (region IN ('US', 'Latin America', 'Europe', 'Canada')),
      bidding_status TEXT,
      inserted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    INSERT INTO jobs__region_mig (
      id, date_posted, job_detail_page_link, apply_url, company_name, job_title,
      job_description_summary, two_line_job_description_summary,
      description, requirements, benefits, region, bidding_status, inserted_at
    )
    SELECT
      id, date_posted, job_detail_page_link, apply_url, company_name, job_title,
      job_description_summary, two_line_job_description_summary,
      description, requirements, benefits, region, bidding_status, inserted_at
    FROM jobs;
    DROP TABLE jobs;
    ALTER TABLE jobs__region_mig RENAME TO jobs;
  `);
}

export function jobRowCount(db) {
  return db.prepare("SELECT COUNT(*) AS c FROM jobs").get().c;
}

export function createJobExistsChecker(db) {
  const stmt = db.prepare("SELECT 1 FROM jobs WHERE id = ?");
  return (id) => stmt.get(id) !== undefined;
}

function rowToParams(row) {
  return {
    id: row.id,
    date_posted: row.datePosted ?? null,
    job_detail_page_link: row.jobDetailPageLink ?? null,
    apply_url: row.applyUrl ?? null,
    company_name: row.companyName ?? null,
    job_title: row.jobTitle ?? null,
    job_description_summary: row.jobDescriptionSummary ?? null,
    two_line_job_description_summary: row.twoLineJobDescriptionSummary ?? null,
    description: row.description ?? null,
    requirements: row.requirements ?? null,
    benefits: row.benefits ?? null,
    region: row.region ?? "US",
  };
}

export function insertNewJobRows(db, rows) {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO jobs (
      id, date_posted, job_detail_page_link, apply_url, company_name, job_title,
      job_description_summary, two_line_job_description_summary,
      description, requirements, benefits, region
    ) VALUES (
      @id, @date_posted, @job_detail_page_link, @apply_url, @company_name, @job_title,
      @job_description_summary, @two_line_job_description_summary,
      @description, @requirements, @benefits, @region
    )
  `);
  const runMany = db.transaction((list) => {
    let inserted = 0;
    for (const row of list) {
      inserted += stmt.run(rowToParams(row)).changes;
    }
    return inserted;
  });
  return runMany(rows);
}

/**
 * `bidding_status` IS NULL, `date_posted` on calendar day `postedOnYYYYMMDD` (YYYY-MM-DD).
 * Newest `date_posted` first.
 */
export function listJobsPendingBiddingPush(
  db,
  limit = 10_000,
  postedOnYYYYMMDD,
  region = "US",
) {
  return db
    .prepare(
      `
    SELECT id, date_posted, job_detail_page_link, apply_url, company_name, job_title,
           job_description_summary, two_line_job_description_summary,
           description, requirements, benefits, region
    FROM jobs
    WHERE bidding_status IS NULL
      AND date_posted IS NOT NULL
      AND substr(date_posted, 1, 10) = ?
      AND region = ?
    ORDER BY date_posted DESC
    LIMIT ?
  `,
    )
    .all(postedOnYYYYMMDD, region, limit);
}

export function setBiddingStatus(db, id, status) {
  db.prepare(`UPDATE jobs SET bidding_status = ? WHERE id = ?`).run(status, id);
}
