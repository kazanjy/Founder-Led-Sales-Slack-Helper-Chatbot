/**
 * Give existing users the default metrics added since they started.
 *
 *   npx tsx scripts/backfill-default-metrics.ts            # dry run
 *   npx tsx scripts/backfill-default-metrics.ts --apply
 *   npx tsx scripts/backfill-default-metrics.ts --only "Customers Lost" --apply
 *
 * The seed in the create-session route only fires for a user with NO
 * metrics at all, so adding to DEFAULT_COACHING_METRICS reaches new
 * users and nobody else. This pushes the gap out deliberately.
 *
 * Two rules that matter more than they look:
 *
 *  - Matching is by NAME, including archived metrics. Someone who
 *    archived "ARR" chose that; resurrecting it because the default
 *    list mentions it would override a decision they made.
 *  - New tiles are APPENDED past the user's highest order, never
 *    inserted at the canonical position. The default order is a
 *    suggestion for a blank slate; an existing user has arranged their
 *    board and shouldn't find it reshuffled.
 *
 * Users with no metrics at all are skipped: they have never run a
 * session, and the create-session route will seed them the current
 * list when they do.
 */

import { prisma } from "@/lib/db";
import { DEFAULT_COACHING_METRICS } from "@/lib/coaching/default-metrics";

const APPLY = process.argv.includes("--apply");
const onlyIdx = process.argv.indexOf("--only");
const ONLY = onlyIdx !== -1 ? process.argv[onlyIdx + 1] : null;

async function main() {
  const wanted = ONLY
    ? DEFAULT_COACHING_METRICS.filter((m) => m.name === ONLY)
    : DEFAULT_COACHING_METRICS;

  if (wanted.length === 0) {
    console.error(`No default metric named "${ONLY}".`);
    console.error("Known:", DEFAULT_COACHING_METRICS.map((m) => m.name).join(", "));
    process.exit(1);
  }
  console.log(`Backfilling: ${wanted.map((m) => m.name).join(", ")}\n`);

  // Only users who already have metrics; the rest get seeded on their
  // first session anyway.
  const users = await prisma.coachingMetricDefinition.groupBy({
    by: ["userId"],
    _max: { order: true },
  });
  console.log(`${users.length} users with existing metrics\n`);

  const addedPerMetric = new Map<string, number>();
  let touchedUsers = 0;

  for (const u of users) {
    const existing = await prisma.coachingMetricDefinition.findMany({
      where: { userId: u.userId },
      select: { name: true },
    });
    const have = new Set(existing.map((e) => e.name.trim().toLowerCase()));
    const missing = wanted.filter((m) => !have.has(m.name.trim().toLowerCase()));
    if (missing.length === 0) continue;

    touchedUsers++;
    let nextOrder = (u._max.order ?? -1) + 1;
    const rows = missing.map((m) => ({
      userId: u.userId,
      name: m.name,
      definition: m.definition,
      format: m.format,
      isDefault: m.isDefault,
      kind: "metric",
      order: nextOrder++,
    }));

    for (const m of missing) {
      addedPerMetric.set(m.name, (addedPerMetric.get(m.name) ?? 0) + 1);
    }

    if (APPLY) await prisma.coachingMetricDefinition.createMany({ data: rows });
  }

  console.log(`${touchedUsers} users ${APPLY ? "updated" : "would change"}\n`);
  for (const m of wanted) {
    const n = addedPerMetric.get(m.name) ?? 0;
    console.log(`  ${m.name.padEnd(48)} ${String(n).padStart(5)} users`);
  }
  if (!APPLY) console.log("\nDry run. Re-run with --apply to write.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
