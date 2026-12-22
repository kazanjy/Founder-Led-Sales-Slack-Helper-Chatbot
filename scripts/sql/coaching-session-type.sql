-- What kind of MEETING a coaching session was.
--
-- A different axis from "sessionKind", which is "standard" | "ad_hoc"
-- and decides whether a session counts toward metrics. This one is
-- "sprint" | "deal_review" | "roleplay" and describes the conversation.
-- They are independent: a deal review can be ad hoc.
--
-- Nullable with no default on purpose. Existing sessions are left
-- untyped rather than backfilled to a guess — the column exists to be
-- filtered on, and a guessed value is indistinguishable from an answer
-- the founder actually gave.
--
-- Safe to re-run.

BEGIN;

ALTER TABLE "coaching_sessions" ADD COLUMN IF NOT EXISTS "sessionType" TEXT;

-- Drives "show me only deal reviews" across a user's history.
CREATE INDEX IF NOT EXISTS "coaching_sessions_userId_sessionType_idx"
  ON "coaching_sessions" ("userId", "sessionType");

COMMIT;
