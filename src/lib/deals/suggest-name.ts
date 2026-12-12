import { openai } from "@/lib/openai";
import { MODELS } from "@/lib/model-config";

/**
 * Shared helper used by both /api/deals/suggest-name (new-deal modal
 * intake from imported calls) and src/lib/deals/enrich.ts (post-
 * validation rename pass). Takes a list of call-shaped summaries and
 * returns a `{Prospect Company} — {brief opportunity descriptor}`
 * deal name, plus a clean company name.
 */

export interface SuggestNameInput {
  title?: string;
  date?: string;
  attendees?: Array<{ name: string; email?: string; title?: string; company?: string }>;
  summary?: string;
}

export interface SuggestNameResult {
  companyName: string;
  dealName: string;
}

// Title-case fully-lowercase tokens while preserving already-cased ones
// ("DoorDash", "HubSpot", "iOS" pass through; "styleframe" → "Styleframe").
export function properCaseName(input: string): string {
  if (!input) return input;
  return input.replace(/\b([a-z][a-z0-9]*)\b/g, (w) => w.charAt(0).toUpperCase() + w.slice(1));
}

const SYSTEM_PROMPT = `You are a CRM assistant. Given metadata from one or more sales calls, suggest a company name and deal name for a sales deal tracker.

## What the deal name is
A short, durable label for the sales OPPORTUNITY — the thing the seller is working to close. It should stay stable across dozens of interactions (calls, emails, screenshots) over weeks or months.

## Naming rules
- Company Name: the PROSPECT company (not the seller's company). Infer from attendee emails, titles, and company fields. Proper capitalization.
- Deal Name format: "{Prospect Company} — {brief opportunity descriptor}". Use an em dash. Descriptor is 2-4 words.
  * Good: "Visana — Enterprise Pilot", "DoorDash — Accruals Migration", "inDrive — Mesh Expansion", "Acme — Platform Rollout"
- Good descriptors reference the product/motion/stage/outcome: "Enterprise Pilot", "Platform Rollout", "Accruals Migration", "Design Partner", "New Business", "Renewal Expansion", "POC Evaluation".

## Hard "do not"s
- DO NOT use the call title as the deal name. Call titles describe a single meeting; deal names describe the whole opportunity.
- DO NOT include meeting-shaped tokens: "Check-In", "Sync", "Kickoff Call", "Intro Call", "Weekly", "Standup", "Follow-up Call", "1:1".
- DO NOT include bracketed tags from the call title: "[HOLD]", "[INTERNAL]", "[DRAFT]", etc.
- DO NOT include "<>" / "x" / "&" seller↔buyer constructions from meeting titles (e.g. "Acme <> Mesh", "Acme x Mesh").
- DO NOT include dates, times, or sequence numbers.
- DO NOT end the deal name in "— Potential" — that's a placeholder, not an opportunity descriptor.
- If the calls don't give you enough to infer a real opportunity descriptor, fall back to "{Prospect Company} — New Business".

## Examples of transformation
- Call title "[HOLD] inDrive <> Mesh - Check-In"  ->  Deal Name "inDrive — Mesh Expansion" (or "inDrive — New Business" if no clear product hook)
- Call title "Acme / TechCorp Weekly Sync"         ->  Deal Name "TechCorp — Platform Rollout"
- Call title "Discovery — Visana Health"           ->  Deal Name "Visana — Enterprise Pilot"

Respond with ONLY a JSON object: {"companyName": "...", "dealName": "..."}`;

export async function suggestDealNameFromCalls(
  calls: SuggestNameInput[]
): Promise<SuggestNameResult> {
  if (!calls?.length) return { companyName: "", dealName: "" };

  const callSummaries = calls
    .map((c, i) => {
      const parts = [`Call ${i + 1}: ${c.title || "Untitled"}`];
      if (c.date) {
        parts.push(
          `Date: ${new Date(c.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
        );
      }
      if (c.attendees?.length) {
        const people = c.attendees.map((a) => {
          const info = [a.name];
          if (a.title) info.push(a.title);
          if (a.company) info.push(`@ ${a.company}`);
          if (a.email) info.push(`(${a.email})`);
          return info.join(", ");
        });
        parts.push(`Attendees: ${people.join("; ")}`);
      }
      if (c.summary) parts.push(`Summary: ${c.summary.substring(0, 300)}`);
      return parts.join("\n");
    })
    .join("\n\n");

  try {
    const response = await openai.chat.completions.create({
      ...MODELS.extraction,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: callSummaries.substring(0, 3000) },
      ],
      max_completion_tokens: 120,
      temperature: 0.3,
    });
    const content = response.choices[0]?.message?.content?.trim() || "";
    const parsed = JSON.parse(content);
    return {
      companyName: properCaseName(parsed.companyName || ""),
      dealName: properCaseName(parsed.dealName || ""),
    };
  } catch (err) {
    console.error("[suggest-name] LLM call failed:", err);
    return { companyName: "", dealName: "" };
  }
}
