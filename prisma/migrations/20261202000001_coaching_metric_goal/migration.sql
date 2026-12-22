-- Per-session goal on coaching KPI entries.
--
-- The goal lives on the ENTRY, not the definition, so history records
-- what the target was at the time. A goal raised in March shouldn't
-- retroactively change whether February was a hit.
--
-- Nullable with no default: NULL means "no goal set", which every
-- existing row correctly becomes. Safe to apply before or after the
-- code ships.
--
-- Safe to re-run.

BEGIN;

ALTER TABLE "coaching_metric_entries" ADD COLUMN IF NOT EXISTS "goalValue" DOUBLE PRECISION;

COMMIT;
