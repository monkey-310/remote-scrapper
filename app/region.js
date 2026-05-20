export const LEGION_VALUES = ["US", "Latin America", "Europe", "Canada"];

const LATIN_AMERICA_ALIASES = new Set([
  "la",
  "latin america",
  "latin_america",
  "latin-america",
]);

export function normalizeRegionInput(input) {
  const raw = String(input ?? "").trim();
  if (raw === "") return "US";

  if (raw.toLowerCase() === "us") return "US";
  if (raw.toLowerCase() === "europe") return "Europe";
  if (raw.toLowerCase() === "canada") return "Canada";
  if (LATIN_AMERICA_ALIASES.has(raw.toLowerCase())) return "Latin America";

  throw new Error(
    `Invalid region "${raw}". Allowed values: US, Europe, Canada, LA (Latin America).`,
  );
}

export function readRegionFromArgv(argv = process.argv.slice(2)) {
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--region")) continue;

    if (token === "--region") {
      return normalizeRegionInput(argv[i + 1]);
    }

    const [, value = ""] = token.split("=", 2);
    return normalizeRegionInput(value);
  }
  return "US";
}
