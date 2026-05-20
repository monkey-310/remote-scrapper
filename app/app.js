import "dotenv/config";
import {
  createJobExistsChecker,
  DEFAULT_JOBS_DB_PATH,
  insertNewJobRows,
  jobRowCount,
  openJobsDb,
} from "./jobsDb.js";
import {
  resolveXlsxOutputPath,
  writeScrapedJobRowsToXlsx,
} from "./exportJobsXlsx.js";
import {
  logQuerySummary,
  parseQueryFromListUrl,
  resolveListUrlForRegion,
  scrapeJobListings,
} from "./scraper.js";
import { readRegionFromArgv } from "./region.js";

function parseIntEnv(value, fallback) {
  if (value == null || value === "") return fallback;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
}

function readRunConfig(env = process.env) {
  const dbPath = env.OUT?.trim() || DEFAULT_JOBS_DB_PATH;
  const maxPages =
    env.MAX_PAGES != null && env.MAX_PAGES !== ""
      ? parseIntEnv(env.MAX_PAGES, 10)
      : 10;
  const delayBetweenPagesMs = parseIntEnv(env.DELAY_MS, 400);
  return { dbPath, maxPages, delayBetweenPagesMs };
}

/**
 * Rolling window for Canada XLSX: keep jobs whose API `created_at` maps to `datePosted`
 * within the last N hours. Default 24. Set `CANADA_POSTED_WITHIN_HOURS=0` to disable.
 */
function readCanadaPostedWithinHours(env = process.env) {
  const raw = env.CANADA_POSTED_WITHIN_HOURS;
  if (raw == null || raw === "") return 24;
  const n = parseInt(String(raw).trim(), 10);
  if (Number.isNaN(n)) return 24;
  if (n <= 0) return null;
  return n;
}

async function runCanadaToXlsx(region) {
  console.log("Remote Rocket Ship → XLSX (Canada, no SQLite)");
  const postedWithinHours = readCanadaPostedWithinHours();
  if (postedWithinHours != null) {
    console.log(
      `Canada filter: job detail + XLSX rows limited to datePosted within last ${postedWithinHours} hour(s).`,
    );
  } else {
    console.log(
      "Canada filter: disabled (CANADA_POSTED_WITHIN_HOURS=0 — all scraped rows kept).",
    );
  }
  const listUrl = resolveListUrlForRegion(region);
  const queryBase = parseQueryFromListUrl(listUrl);
  const { maxPages, delayBetweenPagesMs } = readRunConfig();
  const xlsxPath = resolveXlsxOutputPath(region);

  logQuerySummary(listUrl, queryBase, {
    maxPagesToScrape: maxPages,
    outputPath: xlsxPath,
    delayBetweenPagesMs,
  });

  const result = await scrapeJobListings({
    listUrl,
    queryBase,
    region,
    maxPages,
    delayBetweenPagesMs,
    jobExists: () => false,
    env: process.env,
    postedWithinHours,
  });

  writeScrapedJobRowsToXlsx(result.jobs, xlsxPath);

  console.log("");
  console.log("---------- XLSX (Canada) ----------");
  console.log(`  Rows written: ${result.jobs.length}`);
  console.log(`  File: ${xlsxPath}`);
  console.log(`  API totalCount: ${result.totalCountReported}`);
  console.log("-----------------------------------");
}

async function runWithSqlite() {
  console.log("Remote Rocket Ship → SQLite");
  const region = readRegionFromArgv();
  const listUrl = resolveListUrlForRegion(region);
  const queryBase = parseQueryFromListUrl(listUrl);
  const { dbPath, maxPages, delayBetweenPagesMs } = readRunConfig();

  const db = openJobsDb(dbPath);
  let jobs = [];
  let totalCountReported = null;
  let inserted = 0;
  try {
    const storedCount = jobRowCount(db);
    const jobExists = createJobExistsChecker(db);
    console.log(
      `SQLite: ${storedCount} row(s) in database — detail fetch uses indexed id lookups (no full id list in memory).`,
    );
    console.log(`Region: ${region}`);

    logQuerySummary(listUrl, queryBase, {
      maxPagesToScrape: maxPages,
      outputPath: dbPath,
      delayBetweenPagesMs,
    });

    const result = await scrapeJobListings({
      listUrl,
      queryBase,
      region,
      maxPages,
      delayBetweenPagesMs,
      jobExists,
      env: process.env,
    });
    jobs = result.jobs;
    totalCountReported = result.totalCountReported;

    const alreadyInDbFromList = jobs.filter((j) => jobExists(j.id)).length;
    const newCandidates = jobs.length - alreadyInDbFromList;
    console.log("");
    console.log("---------- This run (before save) ----------");
    console.log(`  Listings scraped: ${jobs.length}`);
    console.log(`  Already in database: ${alreadyInDbFromList}`);
    console.log(`  New (not in DB yet): ${newCandidates}`);
    console.log("------------------------------------------");

    inserted = insertNewJobRows(db, jobs);
  } finally {
    db.close();
  }

  const skipped = jobs.length - inserted;

  console.log("");
  console.log("---------- SQLite ----------");
  console.log(`  Added: ${inserted}`);
  console.log(`  Already existed (skipped): ${skipped}`);
  console.log(`  Database file: ${dbPath}`);
  console.log(`  API totalCount: ${totalCountReported}`);
  console.log("----------------------------");
}

async function run() {
  const region = readRegionFromArgv();
  if (region === "Canada") {
    await runCanadaToXlsx(region);
    return;
  }
  await runWithSqlite();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
