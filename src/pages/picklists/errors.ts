import type { HttpError } from "@refinedev/core";

/**
 * `name` is the only unique column on every pick-list table
 * (`docs/spec.md` §E.2), so any uniqueness violation on a save
 * is a duplicate name. The data service reports it as a 400/409 carrying the
 * Postgres constraint text, so match the text as well as the status.
 */
const DUPLICATE_HINTS = ["unique", "duplicate", "already exists", "23505"];

const errorText = (error: unknown): string => {
  if (!error) return "";
  const httpError = error as HttpError;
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

export const isUniqueViolation = (error: unknown): boolean => {
  if (!error) return false;
  if ((error as HttpError).statusCode === 409) return true;
  const text = errorText(error);
  return DUPLICATE_HINTS.some((hint) => text.includes(hint));
};

export const duplicateNameMessage = (name: string, listLabel: string) =>
  `“${name.trim()}” already exists in ${listLabel}. Choose a different name.`;
