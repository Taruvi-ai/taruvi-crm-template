/**
 * Parsing and formatting timestamps as they come off the Taruvi datatable API.
 *
 * **The bug this fixes.** The API serialises `timestamptz` columns with **no
 * zone designator** — `"2026-08-14T00:44:00.776"` — even though the instant is
 * UTC. ECMA-262 says a date-*time* form without an offset is **local time**, so
 * `new Date(value)` read every server timestamp as if it had happened in the
 * viewer's own zone. On a UTC-4 machine that shifted everything four hours into
 * the future, and any record stamped between 00:00 and 04:00 UTC displayed
 * *tomorrow's* date: a list created 20:44 on Aug 13 in New York showed as
 * "Aug 14, 2026".
 *
 * Date-*only* values are deliberately handled the other way round. `YYYY-MM-DD`
 * is a calendar date, not an instant, and ECMA-262 parses that form as UTC
 * midnight — formatting it in a negative-offset zone would render the day
 * before. So it is built from local components and shows the day it says.
 *
 * Everything here renders in the viewer's own timezone; nothing pins a zone.
 */

/** `2026-08-14` — a calendar date, no instant attached. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A trailing `Z`, `+05:30` or `-0400` — i.e. the string already knows its zone. */
const HAS_ZONE = /(?:[Zz]|[+-]\d{2}:?\d{2})$/;

const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * Turn an API value into a `Date`, or `null` when there isn't a usable one.
 *
 * Use this instead of `new Date(value)` anywhere the value came from the
 * server — that is the whole point of the module.
 */
export const parseServerDate = (value: unknown): Date | null => {
  if (value === null || value === undefined || value === "") return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === "number") {
    const fromEpoch = new Date(value);
    return Number.isNaN(fromEpoch.getTime()) ? null : fromEpoch;
  }

  if (typeof value !== "string") return null;

  const raw = value.trim();
  if (raw === "") return null;

  if (DATE_ONLY.test(raw)) {
    const [year, month, day] = raw.split("-").map(Number);
    const local = new Date(year, month - 1, day);
    return Number.isNaN(local.getTime()) ? null : local;
  }

  // Postgres/raw-SQL shapes sometimes separate with a space rather than `T`.
  const isoish = raw.replace(" ", "T");
  const parsed = new Date(HAS_ZONE.test(isoish) ? isoish : `${isoish}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * `YYYY-MM-DD` in the **viewer's** zone, for `<input type="date">`.
 *
 * Built from local components rather than `toISOString().slice(0, 10)`, which
 * would hand back the UTC day and put the picker a day off for anyone west of
 * Greenwich.
 */
export const toDateInputValue = (value: unknown): string => {
  if (typeof value === "string" && DATE_ONLY.test(value.trim())) {
    return value.trim();
  }
  const date = parseServerDate(value);
  if (!date) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** `YYYY-MM-DDTHH:mm` in the viewer's zone, for `<input type="datetime-local">`. */
export const toDateTimeInputValue = (value: unknown): string => {
  const date = parseServerDate(value);
  if (!date) return "";
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
};

/**
 * The inverse of `toDateTimeInputValue`: a `datetime-local` value is local wall
 * clock, so it has to be converted to a UTC instant before it is stored.
 * Without this the read fix alone would make a time entered as 1:30 PM come
 * back as 9:30 AM.
 */
export const fromDateTimeInputValue = (value: unknown): string | null => {
  if (typeof value !== "string" || value.trim() === "") return null;
  const raw = value.trim();
  // Already an absolute instant (an untouched value round-tripping through the
  // form) — leave it alone.
  if (HAS_ZONE.test(raw)) return raw;
  const local = new Date(raw);
  return Number.isNaN(local.getTime()) ? null : local.toISOString();
};
