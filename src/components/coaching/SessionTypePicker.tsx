"use client";

import { SESSION_TYPE_KEYS, SESSION_TYPES, sessionTypeInfo } from "@/lib/coaching/session-type";
import type { SessionType } from "@/lib/coaching/session-type";

/**
 * What kind of meeting this session was.
 *
 * A row of chips rather than a <select>: there are three options, they
 * are the whole vocabulary, and showing them makes the choice obvious
 * to someone who has never set one. A dropdown would hide the fact
 * that the feature exists.
 *
 * Clicking the selected chip clears it. Untyped is a real state —
 * sessions predate this field and nothing was backfilled — so there
 * has to be a way back to it, and "clear" belongs on the thing that
 * set it rather than in a separate control.
 */
export interface SessionTypePickerProps {
  value: string | null;
  canEdit: boolean;
  onChange: (next: SessionType | null) => void;
  className?: string;
}

export default function SessionTypePicker({
  value,
  canEdit,
  onChange,
  className = "",
}: SessionTypePickerProps) {
  const current = sessionTypeInfo(value);

  // Read-only viewers see the type when there is one, and nothing at
  // all when there isn't — an empty picker on someone else's session
  // is just clutter they can't act on.
  if (!canEdit) {
    if (!current) return null;
    return (
      <div className={`text-xs text-gray-500 dark:text-gray-400 mb-2 ${className}`}>
        <span className="mr-1">{current.icon}</span>
        {current.label}
      </div>
    );
  }

  return (
    <div className={`flex flex-wrap items-center gap-1.5 mb-2 ${className}`}>
      {SESSION_TYPE_KEYS.map((key) => {
        const info = SESSION_TYPES[key];
        const selected = value === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(selected ? null : key)}
            title={selected ? `${info.description} — click to clear` : info.description}
            aria-pressed={selected}
            className={[
              "px-2 py-0.5 rounded-full text-xs border transition-colors",
              selected
                ? "bg-purple-50 dark:bg-purple-900/30 border-purple-300 dark:border-purple-700 text-purple-700 dark:text-purple-300 font-medium"
                : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600",
            ].join(" ")}
          >
            <span className="mr-1">{info.icon}</span>
            {info.label}
          </button>
        );
      })}
    </div>
  );
}
