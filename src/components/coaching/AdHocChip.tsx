"use client";

/**
 * The ad-hoc toggle, as a chip for the session header.
 *
 * Sits beside the session-type chips because that is where a founder
 * looks to say what a session was — but it is NOT a fourth type, and
 * the styling says so: it is separated by a rule, and it reads as an
 * on/off state rather than one of a set.
 *
 * The distinction is load-bearing. The three types describe the
 * conversation and change nothing. This one changes the numbers: the
 * server seeds or drops a metric entry for every active metric when it
 * flips, and the session joins or leaves the chain that produces
 * "since last" deltas and the sparkline. Hence the explicit
 * consequence in the tooltip, rather than a bare label.
 */
export interface AdHocChipProps {
  adHoc: boolean;
  canEdit: boolean;
  busy?: boolean;
  onChange: (adHoc: boolean) => void;
}

export default function AdHocChip({ adHoc, canEdit, busy = false, onChange }: AdHocChipProps) {
  if (!canEdit) {
    if (!adHoc) return null;
    return (
      <span className="text-xs text-amber-700 dark:text-amber-400" title="Excluded from metric deltas and the trend chart">
        ⚡ Ad hoc
      </span>
    );
  }

  return (
    <>
      {/* A rule, so three-types-plus-one doesn't read as four types. */}
      <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-gray-200 dark:bg-gray-700" />
      <button
        type="button"
        disabled={busy}
        onClick={() => onChange(!adHoc)}
        aria-pressed={adHoc}
        title={
          adHoc
            ? "Ad hoc — this session is left out of metric deltas and the trend chart. Click to count it again."
            : "Mark ad hoc — a one-off conversation that shouldn't affect the metric cadence."
        }
        className={[
          "px-2 py-0.5 rounded-full text-xs border transition-colors disabled:opacity-50",
          adHoc
            ? "bg-amber-50 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 font-medium"
            : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600",
        ].join(" ")}
      >
        <span className="mr-1">⚡</span>
        Ad hoc
      </button>
    </>
  );
}
