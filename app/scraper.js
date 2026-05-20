import {
  closePlaywrightBrowser,
  playwrightFetchJobDetailSections,
  playwrightFetchJson,
} from "./playwrightFetch.js";
import { normalizeRegionInput } from "./region.js";

function fetchJobOpeningsListUrl(query) {
  const u = new URL("https://www.remoterocketship.com/api/fetch_job_openings/");
  u.searchParams.set("q", JSON.stringify(query));
  return u.href;
}

/** Same intent as the old /ca/ search: Canada + engineering titles + tech stack. */
const CANADA_LIST_QUERY_BASE = {
  seniorityFilters: ["mid", "senior", "expert"],
  locationFilters: ["Canada"],
  locationUSStatesFilters: [],
  locationCityFilters: [],
  showHybridJobs: false,
  showOnsiteJobs: false,
  showRemoteJobs: true,
  techStackFilters: [
    ".NET",
    "Angular",
    "Android",
    "ASP.NET",
    "AWS",
    "Azure",
    "C#",
    "C++",
    "Docker",
    "Django",
    "Flask",
    "Java",
    "JavaScript",
    "TypeScript",
    "Python",
    "React",
    "React Native",
    "Vue.js",
    "Node.js",
    "Next.js",
    "Svelte",
    "MongoDB",
    "MySQL",
    "SQL",
    "PHP",
    "Laravel",
    "Kubernetes",
  ],
  requiredLanguagesFilters: [],
  excludeRequiredLanguagesFilters: [],
  jobTitleFilters: [
    ".NET",
    "C#",
    "React",
    "Angular",
    "Full-stack Engineer",
    "Frontend Engineer",
    "Backend Engineer",
  ],
  keywordFilters: [],
  excludedKeywordFilters: [],
  companySizeFilters: [],
  employmentTypeFilters: [],
  visaFilter: null,
  minSalaryFilter: null,
  showJobsWithoutSalaryWithMinSalaryFilter: true,
  degreeRequiredFilter: null,
  industriesFilters: [],
  excludeIndustriesFilters: [],
  companyIdFilter: null,
  page: 1,
  itemsPerPage: 20,
  sortBy: "DateAdded",
  showOnlySavedJobs: false,
  showOnlyAppliedJobs: false,
  showOnlyHiddenJobs: false,
  savedJobOpeningIds: [],
  appliedJobOpeningIds: [],
  hiddenJobOpeningIds: [],
  numberOfJobsHiddenInThisSession: 0,
  language: "us",
};

/** Paste the full `fetch_job_openings` URL from the browser. */
export const FETCH_URL_LIST_REGION = {
  "US": "https://www.remoterocketship.com/api/fetch_job_openings/?q=%7B%22seniorityFilters%22%3A%5B%22mid%22%2C%22senior%22%2C%22expert%22%5D%2C%22locationFilters%22%3A%5B%22United+States%22%5D%2C%22locationUSStatesFilters%22%3A%5B%5D%2C%22locationCityFilters%22%3A%5B%5D%2C%22showHybridJobs%22%3Afalse%2C%22showOnsiteJobs%22%3Afalse%2C%22showRemoteJobs%22%3Atrue%2C%22techStackFilters%22%3A%5B%5D%2C%22requiredLanguagesFilters%22%3A%5B%5D%2C%22excludeRequiredLanguagesFilters%22%3A%5B%22es%22%2C%22pt%22%5D%2C%22jobTitleFilters%22%3A%5B%22Software+Engineer%22%2C%22Frontend+Engineer%22%2C%22Backend+Engineer%22%2C%22Full-stack+Engineer%22%2C%22AI+Engineer%22%2C%22Machine+Learning+Engineer%22%2C%22Data+Engineer%22%2C%22Blockchain+Engineer%22%2C%22Artificial+Intelligence%22%2C%22SDET%22%2C%22DevOps+Engineer%22%2C%22LLM+Engineer%22%2C%22NLP+Engineer%22%2C%22Platform+Engineer%22%2C%22Web3%22%2C%22Solutions+Engineer%22%2C%22Salesforce+Developer%22%2C%22Systems+Engineer%22%2C%22Smart+Contract+Engineer%22%5D%2C%22keywordFilters%22%3A%5B%5D%2C%22excludedKeywordFilters%22%3A%5B%5D%2C%22companySizeFilters%22%3A%5B%5D%2C%22employmentTypeFilters%22%3A%5B%5D%2C%22visaFilter%22%3Anull%2C%22minSalaryFilter%22%3A90000%2C%22showJobsWithoutSalaryWithMinSalaryFilter%22%3Atrue%2C%22degreeRequiredFilter%22%3Anull%2C%22isOnLinkedInFilter%22%3Anull%2C%22industriesFilters%22%3A%5B%5D%2C%22excludeIndustriesFilters%22%3A%5B%5D%2C%22companyIdFilter%22%3Anull%2C%22page%22%3A1%2C%22itemsPerPage%22%3A20%2C%22sortBy%22%3A%22DateAdded%22%2C%22showOnlySavedJobs%22%3Afalse%2C%22showOnlyAppliedJobs%22%3Afalse%2C%22showOnlyHiddenJobs%22%3Afalse%2C%22savedJobOpeningIds%22%3A%5B%5D%2C%22appliedJobOpeningIds%22%3A%5B%5D%2C%22hiddenJobOpeningIds%22%3A%5B%5D%2C%22numberOfJobsHiddenInThisSession%22%3A0%2C%22language%22%3A%22us%22%7D",
  "Europe": "https://www.remoterocketship.com/api/fetch_job_openings/?q=%7B%22seniorityFilters%22%3A%5B%22mid%22%2C%22senior%22%2C%22expert%22%5D%2C%22locationFilters%22%3A%5B%22Europe%22%5D%2C%22locationUSStatesFilters%22%3A%5B%5D%2C%22locationCityFilters%22%3A%5B%5D%2C%22showHybridJobs%22%3Afalse%2C%22showOnsiteJobs%22%3Afalse%2C%22showRemoteJobs%22%3Atrue%2C%22techStackFilters%22%3A%5B%5D%2C%22requiredLanguagesFilters%22%3A%5B%5D%2C%22excludeRequiredLanguagesFilters%22%3A%5B%5D%2C%22jobTitleFilters%22%3A%5B%22Full-stack+Engineer%22%2C%22Backend+Engineer%22%2C%22Frontend+Engineer%22%2C%22Software+Engineer%22%2C%22AI+Engineer%22%2C%22Machine+Learning+Engineer%22%2C%22Cloud+Engineer%22%2C%22Data+Engineer%22%5D%2C%22keywordFilters%22%3A%5B%5D%2C%22excludedKeywordFilters%22%3A%5B%5D%2C%22companySizeFilters%22%3A%5B%5D%2C%22employmentTypeFilters%22%3A%5B%5D%2C%22visaFilter%22%3Anull%2C%22minSalaryFilter%22%3Anull%2C%22showJobsWithoutSalaryWithMinSalaryFilter%22%3Atrue%2C%22degreeRequiredFilter%22%3Anull%2C%22industriesFilters%22%3A%5B%5D%2C%22excludeIndustriesFilters%22%3A%5B%5D%2C%22companyIdFilter%22%3Anull%2C%22page%22%3A1%2C%22itemsPerPage%22%3A20%2C%22sortBy%22%3A%22DateAdded%22%2C%22showOnlySavedJobs%22%3Afalse%2C%22showOnlyAppliedJobs%22%3Afalse%2C%22showOnlyHiddenJobs%22%3Afalse%2C%22savedJobOpeningIds%22%3A%5B%5D%2C%22appliedJobOpeningIds%22%3A%5B%5D%2C%22hiddenJobOpeningIds%22%3A%5B%5D%2C%22numberOfJobsHiddenInThisSession%22%3A0%2C%22language%22%3A%22us%22%7D",
  "Latin America": "https://www.remoterocketship.com/api/fetch_job_openings/?q=%7B%22seniorityFilters%22%3A%5B%22mid%22%2C%22senior%22%2C%22expert%22%5D%2C%22locationFilters%22%3A%5B%22Latin+America%22%5D%2C%22locationUSStatesFilters%22%3A%5B%5D%2C%22locationCityFilters%22%3A%5B%5D%2C%22showHybridJobs%22%3Afalse%2C%22showOnsiteJobs%22%3Afalse%2C%22showRemoteJobs%22%3Atrue%2C%22techStackFilters%22%3A%5B%5D%2C%22requiredLanguagesFilters%22%3A%5B%22en%22%5D%2C%22excludeRequiredLanguagesFilters%22%3A%5B%22es%22%2C%22pt%22%5D%2C%22jobTitleFilters%22%3A%5B%22Software+Engineer%22%2C%22Frontend+Engineer%22%2C%22Backend+Engineer%22%2C%22Full-stack+Engineer%22%2C%22Cloud+Engineer%22%2C%22AI+Engineer%22%2C%22Machine+Learning+Engineer%22%2C%22Data+Engineer%22%2C%22DevOps+Engineer%22%2C%22Salesforce+Developer%22%2C%22Blockchain+Engineer%22%2C%22LLM+Engineer%22%2C%22Smart+Contract+Engineer%22%2C%22SDET%22%5D%2C%22keywordFilters%22%3A%5B%5D%2C%22excludedKeywordFilters%22%3A%5B%5D%2C%22companySizeFilters%22%3A%5B%5D%2C%22employmentTypeFilters%22%3A%5B%5D%2C%22visaFilter%22%3Anull%2C%22minSalaryFilter%22%3Anull%2C%22showJobsWithoutSalaryWithMinSalaryFilter%22%3Atrue%2C%22degreeRequiredFilter%22%3Anull%2C%22industriesFilters%22%3A%5B%5D%2C%22excludeIndustriesFilters%22%3A%5B%5D%2C%22companyIdFilter%22%3Anull%2C%22page%22%3A1%2C%22itemsPerPage%22%3A20%2C%22sortBy%22%3A%22DateAdded%22%2C%22showOnlySavedJobs%22%3Afalse%2C%22showOnlyAppliedJobs%22%3Afalse%2C%22showOnlyHiddenJobs%22%3Afalse%2C%22savedJobOpeningIds%22%3A%5B%5D%2C%22appliedJobOpeningIds%22%3A%5B%5D%2C%22hiddenJobOpeningIds%22%3A%5B%5D%2C%22numberOfJobsHiddenInThisSession%22%3A0%2C%22language%22%3A%22us%22%7D",
  Canada: fetchJobOpeningsListUrl(CANADA_LIST_QUERY_BASE),
}

export function resolveListUrlForRegion(region) {
  const normalizedRegion = normalizeRegionInput(region);
  const listUrl = FETCH_URL_LIST_REGION[normalizedRegion];
  if (!listUrl || String(listUrl).trim() === "") {
    throw new Error(
      `Missing list URL for region "${normalizedRegion}" in FETCH_URL_LIST_REGION.`,
    );
  }
  return listUrl;
}

export function parseQueryFromListUrl(listUrl) {
  const q = new URL(listUrl).searchParams.get("q");
  if (q == null || q === "") {
    throw new Error("List URL must include a q= parameter");
  }
  return JSON.parse(q);
}

function listUrlForPage(listUrl, queryBase, page) {
  const u = new URL(listUrl);
  u.searchParams.set("q", JSON.stringify({ ...queryBase, page }));
  return u.toString();
}

function fmtList(arr) {
  if (arr == null || (Array.isArray(arr) && arr.length === 0)) return "(none)";
  if (Array.isArray(arr)) return arr.join(", ");
  return String(arr);
}

function yn(v) {
  return v ? "yes" : "no";
}

/**
 * Human-readable summary of the `q` JSON (for logs before scraping).
 */
export function logQuerySummary(listUrl, queryBase, runInfo = {}) {
  const { maxPagesToScrape, outputPath, delayBetweenPagesMs } = runInfo;
  const apiPath = (() => {
    try {
      return new URL(listUrl).pathname;
    } catch {
      return "(invalid URL)";
    }
  })();
  const urlShort =
    listUrl.length > 100 ? `${listUrl.slice(0, 100)}…` : listUrl;

  console.log("");
  console.log("========== Search (from URL `q`) ==========");
  console.log(`  Endpoint: ${apiPath}`);
  console.log(`  List URL: ${urlShort}`);
  console.log(`  itemsPerPage: ${queryBase.itemsPerPage ?? "?"}`);
  console.log(`  sortBy: ${queryBase.sortBy ?? "?"}`);
  console.log(`  language: ${queryBase.language ?? "?"}`);
  console.log(`  template page in URL: ${queryBase.page ?? "?"}`);
  console.log("");
  console.log("  Locations: " + fmtList(queryBase.locationFilters));
  console.log("  US states: " + fmtList(queryBase.locationUSStatesFilters));
  console.log("  Cities: " + fmtList(queryBase.locationCityFilters));
  console.log(
    `  Work mode — remote: ${yn(queryBase.showRemoteJobs)} | hybrid: ${yn(queryBase.showHybridJobs)} | onsite: ${yn(queryBase.showOnsiteJobs)}`,
  );
  console.log("  Seniority: " + fmtList(queryBase.seniorityFilters));
  console.log("  Job titles: " + fmtList(queryBase.jobTitleFilters));
  console.log("  Tech stack: " + fmtList(queryBase.techStackFilters));
  console.log("  Keywords: " + fmtList(queryBase.keywordFilters));
  console.log("  Exclude keywords: " + fmtList(queryBase.excludedKeywordFilters));
  console.log("  Company size: " + fmtList(queryBase.companySizeFilters));
  console.log("  Employment type: " + fmtList(queryBase.employmentTypeFilters));
  console.log(`  Visa filter: ${queryBase.visaFilter ?? "(none)"}`);
  console.log(`  Min salary: ${queryBase.minSalaryFilter ?? "(none)"}`);
  console.log(
    `  Show jobs without salary (with min filter): ${queryBase.showJobsWithoutSalaryWithMinSalaryFilter ?? "?"}`,
  );
  console.log(`  Degree required: ${queryBase.degreeRequiredFilter ?? "(none)"}`);
  console.log("  Industries: " + fmtList(queryBase.industriesFilters));
  console.log("  Exclude industries: " + fmtList(queryBase.excludeIndustriesFilters));
  console.log(`  Company ID filter: ${queryBase.companyIdFilter ?? "(none)"}`);
  console.log("==========================================");
  console.log("This run:");
  if (outputPath != null) console.log(`  OUT: ${outputPath}`);
  if (maxPagesToScrape != null) {
    const mp =
      Number.isFinite(maxPagesToScrape) && maxPagesToScrape !== Infinity
        ? String(maxPagesToScrape)
        : "unlimited (until API has no more)";
    console.log(`  Max pages: ${mp}`);
  }
  if (delayBetweenPagesMs != null) {
    console.log(`  Delay between pages: ${delayBetweenPagesMs} ms`);
  }
  console.log("");
}

function jobDetailPageUrl(job, region) {
  const companySlug = job.company?.slug;
  const jobSlug = job.slug;
  if (!companySlug || !jobSlug) return null;
  const locale = region === "Canada" ? "ca" : "us";
  return `https://www.remoterocketship.com/${locale}/company/${companySlug}/jobs/${jobSlug}/`;
}

function jobToRow(job, region) {
  const jobDetailPageLink = jobDetailPageUrl(job, region);
  return {
    id: job.id,
    datePosted: job.created_at ?? null,
    jobDetailPageLink,
    applyUrl: job.url,
    companyName: job.company?.name ?? null,
    jobTitle: job.roleTitle,
    jobDescriptionSummary: job.jobDescriptionSummary ?? null,
    twoLineJobDescriptionSummary: job.twoLineJobDescriptionSummary ?? null,
    description: null,
    requirements: null,
    benefits: null,
    region,
  };
}

function parseDetailDelayMs(env) {
  const raw = env.DETAIL_DELAY_MS ?? env.DELAY_MS ?? "400";
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : 400;
}

async function enrichRowsWithJobDetails(rows, env, jobExists) {
  const skip =
    env.SKIP_JOB_DETAILS === "1" || env.SKIP_JOB_DETAILS === "true";
  if (skip) {
    console.log("Skipping job detail pages (SKIP_JOB_DETAILS=1).");
    return;
  }

  const delayMs = parseDetailDelayMs(env);
  const needDetail = rows.filter(
    (r) =>
      r.jobDetailPageLink &&
      !(jobExists != null && jobExists(r.id)),
  );
  console.log("");
  console.log(
    `---------- Job detail pages (${needDetail.length}/${rows.length} to fetch; others skipped or no URL) ----------`,
  );

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row.jobDetailPageLink) continue;
    if (jobExists != null && jobExists(row.id)) continue;

    const n = i + 1;
    console.log(`  Detail ${n}/${rows.length}: ${row.jobDetailPageLink}`);

    try {
      const detail = await playwrightFetchJobDetailSections(row.jobDetailPageLink, env);
      if (!detail.ok) {
        console.log(`    warn: ${detail.error ?? "unknown"}`);
        continue;
      }
      row.description = detail.description;
      row.requirements = detail.requirements;
      row.benefits = detail.benefits;
    } catch (err) {
      console.log(`    warn: ${err.message ?? err}`);
    }

    if (delayMs > 0) await sleep(delayMs);
  }

  console.log("----------------------------------------------");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Keeps rows whose `datePosted` is >= (now − hours). Mutates `rows` in place.
 * Drops rows with missing or unparseable `datePosted`.
 */
function filterRowsByPostedWithinHours(rows, hours) {
  if (hours == null || !Number.isFinite(hours) || hours <= 0) return;
  const cutoff = Date.now() - hours * 60 * 60 * 1000;
  const before = rows.length;
  const kept = rows.filter((r) => {
    if (!r.datePosted) return false;
    const t = new Date(r.datePosted).getTime();
    return Number.isFinite(t) && t >= cutoff;
  });
  rows.length = 0;
  for (const r of kept) rows.push(r);
  console.log("");
  console.log(
    `Posted within last ${hours}h: ${before} → ${rows.length} job row(s) (dropped missing, invalid, or older datePosted).`,
  );
}

export async function scrapeJobListings({
  listUrl,
  queryBase,
  region = "US",
  maxPages,
  delayBetweenPagesMs,
  /** (id) => boolean — if true, skip detail fetch (indexed DB lookup, not a full-table load). */
  jobExists,
  env = process.env,
  /** If set, keep only listings whose `datePosted` is within this many hours (rolling window). */
  postedWithinHours = null,
}) {
  const rows = [];
  let totalCountReported = null;

  const maxPagesLabel =
    Number.isFinite(maxPages) && maxPages !== Infinity
      ? String(maxPages)
      : "∞";

  console.log("---------- Scraping ----------");
  console.log(
    `Will request up to ${maxPagesLabel} page(s) (${queryBase.itemsPerPage ?? "?"} jobs per page).`,
  );
  console.log("");

  try {
    for (let page = 1; page <= maxPages; page += 1) {
      console.log(`→ Page ${page}/${maxPagesLabel} — requesting…`);

      const data = await playwrightFetchJson(
        listUrlForPage(listUrl, queryBase, page),
        env,
      );
      const openings = data.jobOpenings ?? [];

      if (totalCountReported === null) {
        totalCountReported = data.totalCount ?? openings.length;
        console.log(
          `  API totalCount (matching listings): ${totalCountReported}`,
        );
      }

      console.log(
        `  Page ${page}: ${openings.length} job(s) in this response`,
      );

      for (const job of openings) {
        rows.push(jobToRow(job, region));
        const company = job.company?.name ?? "?";
        const title = job.roleTitle ?? "?";
        console.log(
          `    #${rows.length} [page ${page}] ${company} — ${title}`,
        );
      }

      const noMorePages =
        openings.length === 0 || rows.length >= (totalCountReported ?? rows.length);
      if (noMorePages) {
        console.log(
          `  Stopping: ${openings.length === 0 ? "empty page" : "reached API totalCount"}.`,
        );
        break;
      }

      if (delayBetweenPagesMs > 0) {
        console.log(`  Waiting ${delayBetweenPagesMs} ms before next page…`);
        await sleep(delayBetweenPagesMs);
      }
    }

    console.log("");
    console.log(
      `Done. Collected ${rows.length} job row(s); API totalCount was ${totalCountReported}.`,
    );
    console.log("------------------------------");

    filterRowsByPostedWithinHours(rows, postedWithinHours);

    await enrichRowsWithJobDetails(rows, env, jobExists);

    return { jobs: rows, totalCountReported };
  } finally {
    await closePlaywrightBrowser();
  }
}
