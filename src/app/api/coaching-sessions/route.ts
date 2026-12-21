import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { latestGoalsByDefinition } from "@/lib/coaching/metric-goals";
import { countsTowardMetrics, isSessionKind } from "@/lib/coaching/session-kind";
import { normalizeSessionType } from "@/lib/coaching/session-type";
import { getCurrentUser } from "@/lib/auth";
import { generateSessionTitle } from "@/lib/openai";

// GET - List all coaching sessions visible to the current user (account-wide)
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    // If user belongs to an account, show all sessions from account members
    let whereClause: { userId: string } | { user: { accountId: string } };
    if (user.accountId) {
      whereClause = { user: { accountId: user.accountId } };
    } else {
      whereClause = { userId: user.id };
    }

    const sessions = await prisma.coachingSession.findMany({
      where: whereClause,
      orderBy: { sessionDate: "desc" },
      select: {
        id: true,
        title: true,
        sessionDate: true,
        notes: true,
        transcript: true,
        recordingUrl: true,
        sessionStatus: true,
        maturityStage: true,
        sessionKind: true,
        sessionType: true,
        // Synthesis fields — without these on the list response the
        // page state never sees the auto-generated synthesis and the
        // panel won't render in the view UI even after the background
        // job lands.
        synthesis: true,
        synthesisAt: true,
        // Outcome-candidate blob — the review chip/panel reads pending
        // candidates straight off the session list, same pattern as
        // synthesis above.
        outcomeCandidates: true,
        outcomeCandidatesAt: true,
        outcomesReviewedAt: true,
        createdAt: true,
        updatedAt: true,
        userId: true,
        user: {
          select: {
            name: true,
            email: true,
            slackUserName: true,
          },
        },
      },
    });

    return NextResponse.json({ sessions, currentUserId: user.id });
  } catch (error) {
    console.error("[Coaching Sessions] List error:", error);
    return NextResponse.json({ error: "Failed to fetch coaching sessions" }, { status: 500 });
  }
}

// POST - Create a new coaching session
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const body = await request.json();
    const { title, sessionDate, notes, transcript, recordingUrl, lockPrior, sessionKind, sessionType } = body;

    if (!sessionDate) {
      return NextResponse.json(
        { error: "Date is required." },
        { status: 400 }
      );
    }

    // Auto-generate title from session content if not provided (skip for drafts)
    const notesText = notes?.trim() || "";
    const isDraft = notesText === "(draft)" || notesText === "";
    const sessionTitle = title?.trim()
      ? title.trim()
      : isDraft
        ? ""
        : await generateSessionTitle(notesText, transcript?.trim());

    // ── Carry-forward logic ──────────────────────────────────────────

    // 1. Lock any previous NEW or IN_PROGRESS session. Fires whenever
    //    the creator isn't a draft (real session being created in one
    //    shot) OR when the client passed lockPrior=true (startCreate
    //    in the UI sends this when creating the auto-saved draft, so
    //    the user's prior sessions lock the moment they click
    //    "New Session" rather than waiting for the "Create Session"
    //    promotion click).
    if (!isDraft || lockPrior) {
      await prisma.coachingSession.updateMany({
        where: {
          userId: user.id,
          sessionStatus: { in: ["new", "in_progress"] },
        },
        data: { sessionStatus: "locked" },
      });
    }

    // 2. Snapshot current maturity stage
    const maturityStage = await prisma.salesMaturityStage.findUnique({
      where: { userId: user.id },
    });

    // 3. Create the new session
    const session = await prisma.coachingSession.create({
      data: {
        userId: user.id,
        title: sessionTitle,
        sessionDate: new Date(sessionDate),
        notes: notesText,
        transcript: transcript?.trim() || null,
        recordingUrl: recordingUrl?.trim() || null,
        sessionStatus: "new",
        maturityStage: maturityStage?.currentStage || null,
        sessionKind: isSessionKind(sessionKind) ? sessionKind : "standard",
        // undefined (not sent, or unrecognised) leaves it null rather
        // than inventing a type nothing filters on.
        sessionType: normalizeSessionType(sessionType) ?? null,
      },
    });

    // 4. Create default metric definitions if this is the user's first session
    const existingMetrics = await prisma.coachingMetricDefinition.count({
      where: { userId: user.id },
    });

    if (existingMetrics === 0) {
      await prisma.coachingMetricDefinition.createMany({
        // Order is the tile order on the Coaching page, so these are
        // grouped deliberately: the customer stock and the flow into it
        // sit together, then revenue, then the activity that feeds both.
        data: [
          { userId: user.id, name: "Customer Count", definition: "Number of paying customers (signed contract, active subscription, etc.)", format: "number", isDefault: true, order: 0 },
          { userId: user.id, name: "New Customers Added", definition: "Last Two Weeks", format: "number", isDefault: true, order: 1 },
          { userId: user.id, name: "ARR", definition: "Annual Recurring Revenue — total annualized value of recurring contracts", format: "currency", isDefault: true, order: 2 },
          { userId: user.id, name: "First Meetings with Good Potential Fit Prospects", definition: "Per Week Per Rep", format: "number", isDefault: true, order: 3 },
          { userId: user.id, name: "Total Meetings with Good Potential Fit Prospects", definition: "Per Week Per Rep", format: "number", isDefault: true, order: 4 },
        ],
      });
    }

    // 5. Create empty metric entries for all active (non-archived) metric
    //    definitions. Sections are layout markers, not data — exclude
    //    them so we don't seed bogus entries for them.
    const allMetrics = await prisma.coachingMetricDefinition.findMany({
      where: { userId: user.id, archived: false, kind: "metric" },
      orderBy: { order: "asc" },
    });

    // An ad-hoc session gets NO seeded entries. This is the load-bearing
    // half of the feature: a seeded 0 would become the "previous value"
    // for the next real session, which would then report its entire
    // cumulative total as "added since last" — and the sparkline would
    // show a crater to zero. Skipping the seed is what keeps the
    // measurement cadence intact.
    if (allMetrics.length > 0 && countsTowardMetrics(session.sessionKind)) {
      // Check which metrics already have entries for this session (avoid dupes)
      const existingEntries = await prisma.coachingMetricEntry.findMany({
        where: { sessionId: session.id },
        select: { metricDefinitionId: true },
      });
      const existingDefIds = new Set(existingEntries.map((e) => e.metricDefinitionId));
      const newMetrics = allMetrics.filter((m) => !existingDefIds.has(m.id));

      if (newMetrics.length > 0) {
        // Goals carry forward; the seeded value does not. A founder
        // who set a target last session should open this one with the
        // bar already in place and only the number left to fill in.
        const goals = await latestGoalsByDefinition(user.id, {
          excludeSessionId: session.id,
        });
        await prisma.coachingMetricEntry.createMany({
          data: newMetrics.map((m) => ({
            userId: user.id,
            metricDefinitionId: m.id,
            sessionId: session.id,
            currentValue: 0,
            addedSinceLastSession: 0,
            goalValue: goals[m.id] ?? null,
          })),
        });
      }
    }

    return NextResponse.json({ session }, { status: 201 });
  } catch (error) {
    console.error("[Coaching Sessions] Create error:", error);
    return NextResponse.json({ error: "Failed to create coaching session" }, { status: 500 });
  }
}
