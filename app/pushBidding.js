import "dotenv/config";
import {
  BIDDING_BAN,
  BIDDING_PUSHED,
  BIDDING_REJECTED,
  DEFAULT_JOBS_DB_PATH,
  listJobsPendingBiddingPush,
  openJobsDb,
  setBiddingStatus,
} from "./jobsDb.js";
import { readRegionFromArgv } from "./region.js";

/** From search NOT (…) company list + prior exclusions; match is case-insensitive. */
const EXCLUDED_COMPANIES = [
  "Affirm",
  "AgileEngine",
  "Alignerr",
  "Amazon",
  "Arc.dev",
  "Best Job Tool",
  "Braintrust",
  "Bubble",
  "Calyptus",
  "Canonical",
  "ChatGPT Jobs",
  "Coinbase",
  "College Board",
  "Crossing Hurdles",
  "Crossover",
  "CrowdStrike",
  "DataAnnotation",
  "Docker",
  "Docker, Inc",
  "First Citizens Bank",
  "GitHub",
  "GitLab",
  "Jobgether",
  "Jobs via Dice",
  "Kraken",
  "Lensa",
  "lumenalta",
  "Meta",
  "micro1",
  "Microsoft",
  "Netflix",
  "NinjaOne",
  "NVIDIA",
  "Oracle",
  "Progressive Insurance",
  "Red Hat",
  "RemoteHunter",
  "Scribd, Inc.",
  "ServiceTitan",
  "SS&C Technologies",
  "Stack AV",
  "Stripe",
  "Sully.ai",
  "The College Board",
  "Turing",
  "Underdog.io",
  "Varsity Tutors",
  "Vanta",
  "Veeva Systems",
  "Vercel",
  "Yahoo",
  "Zendesk",
  "CVS Health",
  "Capital Rx",
  "G2i Inc.",
  "Ford",
  "Upstart",
  "Cisco",
  "Boeing",
  "Dropbox",
  "TherapyNotes, LLC",
  "Twilio",
  "Ford Motor Company",
  "Adobe",
  "Mozilla",
  "Airbnb",
  "Intel Corporation",
  "Reddit, Inc.",
  "Samsara",
  "Flatiron School",
  "Unity",
  "GE Vernova",
  "Grafana Labs",
  "Wowza",
  "Guidehouse",
  "Autodesk",
  "Zillow",
  "Brillio",
  "DigitalOcean",
  "General Motors",
  "Anyone AI",
  "Ashby",
  "Webflow",
  "RevenueCat"
];

const EXCLUDED_COMPANY_SET = new Set(
  EXCLUDED_COMPANIES.map((s) => s.trim().toLowerCase()),
);
const EXCLUDED_TITLE_KEYWORDS = ["intern", "junior", "director", "manager", "sales", "executive", "mobile", "supervisor", "cto", "head", "president", "elixir", "cobol", "reliability"];

function isExcludedCompany(companyName) {
  if (companyName == null || companyName === "") return false;
  return EXCLUDED_COMPANY_SET.has(String(companyName).trim().toLowerCase());
}

function hasExcludedTitleKeyword(jobTitle) {
  if (jobTitle == null || jobTitle === "") return false;
  const title = String(jobTitle).toLowerCase();
  return EXCLUDED_TITLE_KEYWORDS.some((keyword) => title.includes(keyword));
}

function buildDescription(row) {
  const parts = [];
  if (row.description) parts.push(String(row.description).trim());
  if (row.requirements) {
    parts.push(`Requirements:\n${String(row.requirements).trim()}`);
  }
  if (row.benefits) {
    parts.push(`Benefits:\n${String(row.benefits).trim()}`);
  }
  const joined = parts.filter(Boolean).join("\n\n");
  if (joined) return joined;
  if (row.job_description_summary) return String(row.job_description_summary);
  if (row.two_line_job_description_summary) {
    return String(row.two_line_job_description_summary);
  }
  return "";
}

function buildPayload(row) {
  const applyLink =
    String(row.apply_url || "").trim() ||
    String(row.job_detail_page_link || "").trim() ||
    "https://www.remoterocketship.com/us/";

  const body = {
    JobId: `remoterocketship-${row.id}`,
    JobTitle: String(row.job_title || "").trim() || "(no title)",
    JobDescription: buildDescription(row) || "—",
    CompanyName: String(row.company_name || "").trim() || "—",
    ApplyLink: applyLink,
    Source: "remoterocketship",
    Legion: String(row.region || process.env.BIDDING_LEGION || "US").trim(),
  };

  // if (row.date_posted) body.Date = row.date_posted;

  const userId = process.env.BIDDING_USER_ID?.trim();
  if (userId) body.UserId = userId;

  return body;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Calendar day in the machine’s local timezone (matches `date_posted` ISO prefix). */
function todayYYYYMMDDLocal() {
  const t = new Date();
  const y = t.getFullYear();
  const m = String(t.getMonth() + 1).padStart(2, "0");
  const d = String(t.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * “Logged in” check: GET JSON `/api/auth/me` on the same origin as job POSTs (Bearer JWT).
 * The frontend route `/auth/me` serves HTML — use the API path `/api/auth/me` for validation.
 */
function biddingAuthMeUrl(jobsApiUrl) {
  return new URL("/api/auth/me", jobsApiUrl).href;
}

/**
 * Verifies the JWT with the server (401 if invalid/expired).
 * Override with `BIDDING_AUTH_URL` if your deployment uses a different auth URL.
 */
async function assertBiddingTokenOk(token, jobsApiUrl) {
  const authUrl =
    process.env.BIDDING_AUTH_URL?.trim() || biddingAuthMeUrl(jobsApiUrl);
  let res;
  try {
    res = await fetch(authUrl, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (err) {
    console.error(
      `Could not reach bidding auth endpoint (${authUrl}): ${err.message}`,
    );
    process.exit(1);
  }
  if (!res.ok) {
    const text = await res.text();
    console.error(
      `Bidding bearer token is not valid (${res.status} from ${authUrl}).`,
    );
    if (text) console.error(text.slice(0, 500));
    process.exit(1);
  }
}

async function run() {
  const region = readRegionFromArgv();
  const token =
    process.env.BIDDING_BEARER_TOKEN?.trim() ||
    process.env.BIDDING_TOKEN?.trim();
  if (!token) {
    console.error(
      "Set BIDDING_BEARER_TOKEN in .env (Bearer JWT for the bidding API).",
    );
    process.exit(1);
  }

  const url =
    process.env.BIDDING_API_URL?.trim() ||
    "https://bidding-system-sl40.onrender.com/api/jobs";
  const dbPath = process.env.OUT?.trim() || DEFAULT_JOBS_DB_PATH;
  const delayMs = Math.max(
    0,
    parseInt(process.env.BIDDING_DELAY_MS || "400", 10) || 0,
  );
  const maxJobs = Math.max(
    1,
    parseInt(process.env.BIDDING_MAX_JOBS || "10", 10) || 10,
  );

  const postedOn =
    process.env.BIDDING_PUSH_DATE?.trim() || todayYYYYMMDDLocal();

  const db = openJobsDb(dbPath);
  try {
    const pending = listJobsPendingBiddingPush(db, maxJobs, postedOn, region);
    console.log(
      `Bidding push: region = ${region}, date_posted = ${postedOn} (local today unless BIDDING_PUSH_DATE set), up to ${maxJobs} job(s), ${pending.length} pending (${dbPath}).`,
    );

    if (pending.length === 0) {
      console.log("Nothing to push.");
      return;
    }

    pending.sort((a, b) => {
      const companyA = String(a.company_name || "").trim().toLowerCase();
      const companyB = String(b.company_name || "").trim().toLowerCase();
      return companyA.localeCompare(companyB);
    });

    const willCallJobsApi = pending.some(
      (row) =>
        !isExcludedCompany(row.company_name) &&
        !hasExcludedTitleKeyword(row.job_title),
    );

    if (willCallJobsApi) {
      console.log("Checking bidding bearer token…");
      await assertBiddingTokenOk(token, url);
    }

    let ok = 0;
    let fail = 0;
    let excluded = 0;

    for (let i = 0; i < pending.length; i += 1) {
      const row = pending[i];
      const label = `${row.id} — ${row.job_title ?? "?"}`;

      if (
        isExcludedCompany(row.company_name) ||
        hasExcludedTitleKeyword(row.job_title)
      ) {
        setBiddingStatus(db, row.id, BIDDING_BAN);
        excluded += 1;
        const excludedReason = isExcludedCompany(row.company_name)
          ? `company: ${row.company_name}`
          : `title: ${row.job_title ?? "?"}`;
        console.log(
          `  [${i + 1}/${pending.length}] EXCLUDE → ${BIDDING_BAN} (${excludedReason}) — ${label}`,
        );
        if (delayMs > 0 && i < pending.length - 1) await sleep(delayMs);
        continue;
      }

      const payload = buildPayload(row);

      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });

        const text = await res.text();
        if (!res.ok) {
          console.error(
            `  [${i + 1}/${pending.length}] FAIL ${res.status} ${label}`,
          );
          if (text) console.error(`    ${text.slice(0, 500)}`);
          setBiddingStatus(db, row.id, BIDDING_REJECTED);
          fail += 1;
        } else {
          setBiddingStatus(db, row.id, BIDDING_PUSHED);
          ok += 1;
          console.log(`  [${i + 1}/${pending.length}] OK ${label}`);
        }
      } catch (err) {
        console.error(
          `  [${i + 1}/${pending.length}] FAIL ${label} — ${err.message}`,
        );
        setBiddingStatus(db, row.id, BIDDING_REJECTED);
        fail += 1;
      }

      if (delayMs > 0 && i < pending.length - 1) await sleep(delayMs);
    }

    console.log("");
    console.log(
      `Done. pushed=${ok}, rejected=${fail}, banned=${excluded} (company list → ${BIDDING_BAN}, no API call).`,
    );
  } finally {
    db.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
