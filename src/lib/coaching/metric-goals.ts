/**
 * Carrying metric goals forward between sessions.
 *
 * A goal stands until the founder changes it, so a new session starts
 * with the last one's target already in place — they set "50 customers"
 * once, not every fortnight. It is still stored per session, so editing
 * it later never rewrites what earlier sessions were aiming at.
 *
 * This lives here because entries get created in three different
 * places: the create-session route seeds one per metric, the PATCH
 * route backfills entries for metrics added after the session existed,
 * and the entries route creates one on first edit. All three have to
 * inherit, or the goal silently resets depending on which path the
 * founder happened to take.
 */

import { prisma } from "@/lib/db";
import { METRIC_ELIGIBLE_SESSION } from "@/lib/coaching/session-kind";

/**
 * The most recent goal set for each of a user's metrics.
 *
 * Only sessions that count toward metrics are considered — an ad-hoc
 * session is deliberately outside the measurement cadence, and a draft
 * carries seeded zeroes rather than anything a founder typed.
 *
 * Returns a map of metricDefinitionId -> goal. Metrics that have never
 * had a goal are simply absent, which callers treat as null.
 */
export async function latestGoalsByDefinition(
  userId: string,
  opts: { excludeSessionId?: string } = {}
): Promise<Record<string, number>> {
  const rows = await prisma.coachingMetricEntry.findMany({
    where: {
      userId,
      goalValue: { not: null },
      ...(opts.excludeSessionId ? { sessionId: { not: opts.excludeSessionId } } : {}),
      session: METRIC_ELIGIBLE_SESSION,
    },
    orderBy: [
      { session: { sessionDate: "desc" } },
      { session: { createdAt: "desc" } },
    ],
    select: { metricDefinitionId: true, goalValue: true },
  });

  const out: Record<string, number> = {};
  for (const r of rows) {
    // Rows are newest-first, so the first one seen per metric wins.
    if (out[r.metricDefinitionId] === undefined && r.goalValue != null) {
      out[r.metricDefinitionId] = r.goalValue;
    }
  }
  return out;
}
