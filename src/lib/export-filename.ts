"use client";

/**
 * Company-prefixed names for exported files.
 *
 * An exported playbook stops being self-describing the moment it leaves
 * the app: "icp-definition.pdf" in a Downloads folder, or attached to an
 * email, says nothing about whose ICP it is. Prefixing the company name
 * fixes that, and sorts a founder's exports together.
 *
 * The name is fetched once and cached for the tab. Export is a click
 * away from a file dialog, so a fetch on every download would be a
 * visible stall for a value that cannot change mid-session.
 */

let cached: string | null | undefined; // undefined = not looked up yet
let inFlight: Promise<string | null> | null = null;

/**
 * The company to prefix with, or null when we don't know one.
 *
 * Falls back from the account name to the Slack workspace name, which
 * is usually the company too. Returns null rather than guessing from
 * the user's own name or email domain — a file called
 * "gmail-com-icp.pdf" is worse than no prefix at all.
 *
 * Never throws: an export must not fail because this lookup did.
 */
export async function getExportCompany(): Promise<string | null> {
  if (cached !== undefined) return cached;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return null;
      const data = await res.json();
      const name: unknown = data?.user?.accountName || data?.user?.workspaceName;
      return typeof name === "string" && name.trim() ? name.trim() : null;
    } catch {
      return null;
    }
  })();

  cached = await inFlight;
  inFlight = null;
  return cached;
}

/** Clears the cached name. For tests and for after an account rename. */
export function resetExportCompanyCache(): void {
  cached = undefined;
  inFlight = null;
}

/**
 * Prefix a human-readable document title: "Acme Corp - ICP Definition".
 *
 * Used for the PDF, where the title becomes the filename the browser's
 * save dialog suggests.
 */
export function withCompanyTitle(company: string | null, title: string): string {
  const stem = (title || "").trim();
  if (!company) return stem;
  // Don't stutter when the title already leads with the company —
  // several generated documents name it in their first heading.
  if (stem.toLowerCase().startsWith(company.toLowerCase())) return stem;
  return `${company} - ${stem}`;
}

/** Lowercase, hyphenated slug of a company name, for .md filenames. */
export function companySlug(company: string | null): string {
  if (!company) return "";
  return company
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/**
 * Prefix an already-slugged filename stem: "acme-corp-icp-definition".
 *
 * Takes the stem as the caller built it, so each call site keeps its own
 * slug rules rather than having them re-derived differently here.
 */
export function withCompanySlug(company: string | null, stem: string): string {
  const prefix = companySlug(company);
  if (!prefix) return stem;
  if (stem.startsWith(`${prefix}-`) || stem === prefix) return stem;
  return `${prefix}-${stem}`;
}
