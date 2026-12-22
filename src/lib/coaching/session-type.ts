/**
 * What KIND OF MEETING a coaching session was.
 *
 * Not to be confused with `sessionKind` (session-kind.ts), which is a
 * different axis entirely: that one is "standard" vs "ad_hoc" and
 * decides whether a session participates in metrics. The two are
 * independent — a deal review can be ad hoc, a roleplay can be part of
 * the measurement cadence. Kind governs the numbers; type describes
 * the conversation.
 *
 * This exists to be filtered on. The point is to ask questions of one
 * type, several, or all of them — "what have we decided in deal
 * reviews?", "how have my roleplays gone?" — so the value is a stable
 * discrete key, stored indexed, never a free-text label. The label is
 * presentation and can be reworded without rewriting history.
 *
 * NULLABLE ON PURPOSE. Sessions recorded before this existed have no
 * type, and they are left that way rather than backfilled to Sprint
 * Meeting: a guess would be indistinguishable from a founder's answer,
 * and it would quietly corrupt the filtering this is built for. An
 * untyped session is a real state the UI shows and the founder can
 * resolve.
 */

export type SessionType = "sprint" | "deal_review" | "roleplay";

export interface SessionTypeInfo {
  key: SessionType;
  label: string;
  icon: string;
  /** One line, for the selector and for explaining a filter. */
  description: string;
}

export const SESSION_TYPES: Record<SessionType, SessionTypeInfo> = {
  sprint: {
    key: "sprint",
    label: "Sprint Meeting",
    icon: "🏃",
    description: "Regular cadence — goals, metrics, what's next.",
  },
  deal_review: {
    key: "deal_review",
    label: "Deal Review",
    icon: "💼",
    description: "Working specific opportunities and pipeline.",
  },
  roleplay: {
    key: "roleplay",
    label: "Roleplay / Call Review",
    icon: "🎭",
    description: "Practising the pitch, or reviewing a recorded call.",
  },
};

/** Canonical order for selectors and filter lists. */
export const SESSION_TYPE_KEYS: SessionType[] = ["sprint", "deal_review", "roleplay"];

export function isSessionType(v: unknown): v is SessionType {
  return typeof v === "string" && (SESSION_TYPE_KEYS as string[]).includes(v);
}

/** The info for a stored value, or null when unset or unrecognised. */
export function sessionTypeInfo(v: unknown): SessionTypeInfo | null {
  return isSessionType(v) ? SESSION_TYPES[v] : null;
}

/** Display label, or null when a session has no type. */
export function sessionTypeLabel(v: unknown): string | null {
  return sessionTypeInfo(v)?.label ?? null;
}

/**
 * Normalise an incoming value for storage.
 *
 * Returns undefined when the caller didn't mention the field (leave it
 * alone), and null when they explicitly cleared it. An unrecognised
 * string is treated as "not mentioned" rather than silently stored, so
 * a typo can't create a fourth type that nothing filters on.
 */
export function normalizeSessionType(v: unknown): SessionType | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  return isSessionType(v) ? v : undefined;
}

/**
 * A Prisma `where` fragment for a set of selected types.
 *
 * Empty or full selection means "no filter" rather than "nothing",
 * because a filter UI with every box ticked should show everything —
 * and one with none ticked is a user who hasn't chosen yet, not a
 * request for an empty page.
 */
export function sessionTypeFilter(selected: readonly string[] | null | undefined) {
  if (!selected || selected.length === 0) return {};
  const valid = selected.filter(isSessionType);
  if (valid.length === 0 || valid.length === SESSION_TYPE_KEYS.length) return {};
  return { sessionType: { in: valid } };
}
