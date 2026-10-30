/**
 * Display helpers for the record Tasks panel.
 *
 * Every value here comes off the datatable API as **naive UTC with no zone
 * designator** (`"2026-08-14T00:44:00.776"`). `new Date()` reads that as local
 * time and shifts the day, so every parse goes through `parseServerDate` —
 * that is the whole reason `src/utils/datetime.ts` exists.
 */

import { parseServerDate } from "../../utils/datetime";

export const EM_DASH = "—";

/** `MMM DD, YYYY` — one date format across the panel (UI_Guidelines §4.7). */
const longDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
});

const dateTime = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export const formatDate = (value: unknown): string => {
  const parsed = parseServerDate(value);
  return parsed ? longDate.format(parsed) : EM_DASH;
};

export const formatDateTime = (value: unknown): string => {
  const parsed = parseServerDate(value);
  return parsed ? dateTime.format(parsed) : EM_DASH;
};

/** True when an open task's due date is already behind us, to the day. */
export const isOverdue = (dueAt: unknown, now: number): boolean => {
  const due = parseServerDate(dueAt);
  if (!due) return false;
  const startOfDue = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const today = new Date(now);
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  return startOfDue.getTime() < startOfToday.getTime();
};

/**
 * Who a row belongs to.
 *
 * A null `owner_id` is a legitimate state — nothing wrote the column until the
 * composer learned to — so it reads *Unassigned*. `owner_id` is a
 * `team_members` id; the directory includes inactive members, so an id it
 * can't name (a deleted team member) reads *Unknown user*; the row still
 * renders either way.
 */
export const ownerCaption = (
  ownerId: string | null | undefined,
  labelFor: (id?: string | null) => string,
): string => {
  if (!ownerId) return "Unassigned";
  return labelFor(ownerId) || "Unknown user";
};
