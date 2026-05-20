import path from "node:path";
import { chromium } from "playwright";

const SEED_URL = "https://www.remoterocketship.com/us/";

/** Cookies are set for this site (matches Request URL host). */
const COOKIE_DOMAIN = ".remoterocketship.com";

/** Saved Chromium profile (cookies / login). Add to .gitignore. */
const DEFAULT_PROFILE_DIR = path.join(process.cwd(), ".pw-profile");

/**
 * Parses a browser "Cookie" header into Playwright cookie objects.
 * Copy the full value from DevTools → Network → fetch_job_openings → Request Headers → cookie:
 */
function cookiesFromCookieHeader(header) {
  const cookies = [];
  for (const segment of header.split(";")) {
    const part = segment.trim();
    if (!part) continue;
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (!name) continue;
    cookies.push({
      name,
      value,
      domain: COOKIE_DOMAIN,
      path: "/",
      secure: true,
      sameSite: "Lax",
    });
  }
  return cookies;
}

let context;
let page;
let seeded = false;

function launchOptions(env) {
  const headed = env.PW_HEADLESS === "0" || env.PW_HEADED === "1";
  return {
    headless: !headed,
    args: ["--disable-blink-features=AutomationControlled"],
    viewport: { width: 1280, height: 720 },
    locale: "en-US",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  };
}

function resolveProfileDir(env) {
  const raw = env.PW_USER_DATA_DIR?.trim();
  return raw ? path.resolve(raw) : DEFAULT_PROFILE_DIR;
}

async function ensurePlaywrightSeeded(env = process.env) {
  if (seeded) return;

  const userDataDir = resolveProfileDir(env);
  context = await chromium.launchPersistentContext(userDataDir, launchOptions(env));

  const cookieHeader = env.COOKIE?.trim();
  if (cookieHeader) {
    await context.addCookies(cookiesFromCookieHeader(cookieHeader));
  }

  const existing = context.pages();
  page = existing.length > 0 ? existing[0] : await context.newPage();

  await page.goto(SEED_URL, {
    waitUntil: "domcontentloaded",
    timeout: 120_000,
  });

  const settleMs = parseInt(env.PW_SETTLE_MS ?? "8000", 10);
  await new Promise((r) =>
    setTimeout(r, Number.isFinite(settleMs) ? settleMs : 8000),
  );

  seeded = true;
}

/**
 * Runs fetch inside the real page (same cookies / origin as a normal tab).
 */
export async function playwrightFetchJson(url, env = process.env) {
  await ensurePlaywrightSeeded(env);

  const result = await page.evaluate(async (requestUrl) => {
    const res = await fetch(requestUrl, {
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
      text,
    };
  }, url);

  if (!result.ok) {
    const snippet = result.text.slice(0, 300).replace(/\s+/g, " ");
    if (result.status === 403) {
      throw new Error(
        `HTTP 403 — try PW_HEADLESS=0 in .env, complete any check in the browser, then run again. Body: ${snippet}`,
      );
    }
    if (result.status === 401) {
      let apiMsg = "";
      try {
        apiMsg = JSON.parse(result.text).message ?? "";
      } catch {
        /* ignore */
      }
      const hasCookie = Boolean(env.COOKIE?.trim());
      throw new Error(
        `HTTP 401${apiMsg ? ` — ${apiMsg}` : ""}. ` +
          (hasCookie
            ? "COOKIE is set but the API still rejects the session — copy a fresh cookie line from DevTools (see .env comments)."
            : "Set COOKIE in .env: paste the full Request header `cookie:` from a successful fetch_job_openings (status 200) in Chrome DevTools, or sign in and use PW_HEADLESS=0 once so .pw-profile stores login."),
      );
    }
    throw new Error(`HTTP ${result.status} ${result.statusText}: ${snippet}`);
  }

  return JSON.parse(result.text);
}

/**
 * Fetches a job HTML page and extracts Description / Requirements / Benefits.
 * Prefer `script#__NEXT_DATA__` → `pageProps.jobOpening` (roleDescription, roleRequirements, benefits);
 * falls back to DOM sections after headings (📋 Description / 🎯 Requirements / 🏖️ Benefits).
 */
export async function playwrightFetchJobDetailSections(detailPageUrl, env = process.env) {
  await ensurePlaywrightSeeded(env);

  return page.evaluate(async (url) => {
    const res = await fetch(url, {
      credentials: "include",
      redirect: "follow",
    });
    if (!res.ok) {
      return {
        ok: false,
        error: `HTTP ${res.status}`,
        description: null,
        requirements: null,
        benefits: null,
      };
    }
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, "text/html");

    /** Next.js embeds the full job row under props.pageProps.jobOpening (see script#__NEXT_DATA__). */
    function sectionsFromNextData() {
      const el = doc.getElementById("__NEXT_DATA__");
      if (!el?.textContent) return null;
      try {
        const data = JSON.parse(el.textContent);
        const jo = data?.props?.pageProps?.jobOpening;
        if (!jo || typeof jo !== "object") return null;
        const str = (v) =>
          typeof v === "string" && v.trim() ? v.trim() : null;
        return {
          description: str(jo.roleDescription),
          requirements: str(jo.roleRequirements),
          benefits: str(jo.benefits),
        };
      } catch {
        return null;
      }
    }

    const root =
      doc.querySelector("main") ?? doc.body ?? doc.documentElement;

    function textAfterHeading(predicate) {
      if (!root) return null;
      const headings = [...root.querySelectorAll("h2, h3, h4")];
      const h = headings.find((el) =>
        predicate((el.textContent || "").replace(/\s+/g, " ").trim()),
      );
      if (!h) return null;
      const parts = [];
      let el = h.nextElementSibling;
      while (el) {
        const tag = el.tagName;
        if (tag === "H2" || tag === "H3" || tag === "H4") break;
        const t = el.innerText?.trim();
        if (t) parts.push(t);
        el = el.nextElementSibling;
      }
      return parts.length ? parts.join("\n") : null;
    }

    const fromNext = sectionsFromNextData();
    const description =
      fromNext?.description ??
      textAfterHeading(
        (t) => t.includes("Description") && !t.includes("Similar"),
      );
    const requirements =
      fromNext?.requirements ??
      textAfterHeading((t) => t.includes("Requirements"));
    const benefits =
      fromNext?.benefits ?? textAfterHeading((t) => t.includes("Benefits"));

    if (!fromNext && !root) {
      return {
        ok: false,
        error: "no __NEXT_DATA__ or main/body",
        description: null,
        requirements: null,
        benefits: null,
      };
    }

    return {
      ok: true,
      error: null,
      description,
      requirements,
      benefits,
    };
  }, detailPageUrl);
}

export async function closePlaywrightBrowser() {
  seeded = false;
  if (context) {
    await context.close().catch(() => {});
  }
  context = undefined;
  page = undefined;
}
