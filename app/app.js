import "dotenv/config";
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
  const maxPages =
    env.MAX_PAGES != null && env.MAX_PAGES !== ""
      ? parseIntEnv(env.MAX_PAGES, 10)
      : 10;
  const delayBetweenPagesMs = parseIntEnv(env.DELAY_MS, 400);
  return { maxPages, delayBetweenPagesMs };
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

async function run() {
  const region = readRegionFromArgv();
  console.log(`Remote Rocket Ship → XLSX (${region})`);

  const postedWithinHours =
    region === "Canada" ? readCanadaPostedWithinHours() : null;
  if (region === "Canada") {
    if (postedWithinHours != null) {
      console.log(
        `Canada filter: job detail + XLSX rows limited to datePosted within last ${postedWithinHours} hour(s).`,
      );
    } else {
      console.log(
        "Canada filter: disabled (CANADA_POSTED_WITHIN_HOURS=0 — all scraped rows kept).",
      );
    }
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
    env: process.env,
    postedWithinHours,
  });

  writeScrapedJobRowsToXlsx(result.jobs, xlsxPath);

  console.log("");
  console.log(`---------- XLSX (${region}) ----------`);
  console.log(`  Rows written: ${result.jobs.length}`);
  console.log(`  File: ${xlsxPath}`);
  console.log(`  API totalCount: ${result.totalCountReported}`);
  console.log("-----------------------------------");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
