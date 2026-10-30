import type { HttpError } from "@refinedev/core";

/**
 * `tags(name)` is unique, so any uniqueness
 * violation on this table is a duplicate name — there is no other unique
 * constraint to confuse it with. The data service surfaces it as a 400/409 with
 * the Postgres constraint text, so match on the text as well as the status.
 */
const DUPLICATE_HINTS = [
  "unique",
  "duplicate",
  "already exists",
  "23505",
];

const errorText = (error: unknown): string => {
  if (!error) return "";
  const httpError = error as HttpError & { response?: unknown };
  const parts = [
    httpError.message,
    typeof httpError.errors === "object" ? JSON.stringify(httpError.errors) : "",
  ];
  try {
    parts.push(JSON.stringify(httpError));
  } catch {
    // Circular payloads (axios responses) — the message alone is enough.
  }
  return parts.filter(Boolean).join(" ").toLowerCase();
};

export const isDuplicateNameError = (error: unknown): boolean => {
  if (!error) return false;
  const status = (error as HttpError).statusCode;
  if (status === 409) return true;
  const text = errorText(error);
  return DUPLICATE_HINTS.some((hint) => text.includes(hint));
};

export const duplicateNameMessage = (name: string) =>
  `A tag named “${name.trim()}” already exists. Choose a different name.`;

/**
 * End-user copy for a failed save. Never surfaces a raw status code or stack
 * trace (`UI_Guidelines.md` §4.11).
 */
export const saveErrorMessage = (error: unknown, name: string): string =>
  isDuplicateNameError(error)
    ? duplicateNameMessage(name)
    : "The tag could not be saved. Check the fields above and try again.";
