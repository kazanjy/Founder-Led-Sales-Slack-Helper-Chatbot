"use client";

/**
 * Names for exported files: "Blazestack - Sales Narrative - MikeyBot".
 *
 * An export stops being self-describing the moment it leaves the app.
 * "icp-definition.pdf" sitting in a Downloads folder, or attached to an
 * email, says nothing about whose ICP it is or what made it. All three
 * parts earn their place: the company so a founder's exports sort
 * together, the asset so the file says what it is, and MikeyBot so it
 * still says where it came from after being forwarded twice.
 *
 * ONE format for both PDF and Markdown. They used to differ — PDFs got
 * the readable form while .md files came out lowercase-hyphenated —
 * which meant the same document downloaded under two different names
 * depending on which menu item you picked.
 */

let cached: string | null | undefined; // undefined = not looked up yet
let inFlight: Promise<string | null> | null = null;

/** Appended to every export, so a forwarded file still names its source. */
const PRODUCT = "MikeyBot";

/**
 * The company to lead with, or null when we don't know one.
 *
 * Falls back from the account name to the Slack workspace name, which
 * is usually the company too. Returns null rather than guessing from
 * the user's own name or email domain — "gmail.com - Sales Narrative"
 * is worse than no company at all.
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

/** Clears the cached name. For tests, and after an account rename. */
export function resetExportCompanyCache(): void {
  cached = undefined;
  inFlight = null;
}

/**
 * Strip what filesystems reject, and collapse the whitespace that
 * creeps in from generated titles. Hyphens are kept: they're the
 * separator, and an asset name may legitimately contain one.
 */
function clean(part: string): string {
  return part
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Build the export filename, without extension.
 *
 *   exportFilename("Blazestack", "Sales Narrative")
 *     -> "Blazestack - Sales Narrative - MikeyBot"
 *   exportFilename(null, "Sales Narrative")
 *     -> "Sales Narrative - MikeyBot"
 *
 * The asset name is capped rather than the whole string, so the company
 * and the "- MikeyBot" suffix survive a very long generated title
 * instead of being truncated off the end.
 */
export function exportFilename(
  company: string | null,
  assetName: string,
  fallbackAsset = "Document"
): string {
  const asset = clean(assetName).slice(0, 80) || fallbackAsset;
  const org = company ? clean(company).slice(0, 60) : "";

  // Don't stutter: several generated titles already lead with the
  // company, and "Blazestack - Blazestack Sales Deck" reads like a bug.
  const leadsWithCompany =
    org && asset.toLowerCase().startsWith(org.toLowerCase());

  return [org && !leadsWithCompany ? org : null, asset, PRODUCT]
    .filter(Boolean)
    .join(" - ");
}
