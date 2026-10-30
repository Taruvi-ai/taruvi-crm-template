/**
 * Turning backend failures into copy a user can act on (UI_Guidelines §4.11 —
 * "failures say what happened and what to do next", never a raw error code).
 *
 * `contacts.email` is NOT NULL and unique, so the single most likely write
 * failure on this module is a duplicate address. The raw Postgres message names
 * the constraint, which means nothing to a user entering a contact.
 */

import type { HttpError } from "@refinedev/core";

export const DUPLICATE_EMAIL_MESSAGE =
  "A contact with this email address already exists. Enter a different address, or open the existing contact.";

const errorText = (error: unknown): string => {
  if (!error) return "";
  const parts: string[] = [];
  const candidate = error as Partial<HttpError> & {
    response?: { data?: unknown };
    errors?: unknown;
    detail?: unknown;
  };

  if (typeof candidate.message === "string") parts.push(candidate.message);
  // The Taruvi SDK puts the generic "Data integrity error" in `message` and the
  // Postgres text (constraint + column) in `detail` — read both.
  if (typeof candidate.detail === "string") parts.push(candidate.detail);
  try {
    if (candidate.response?.data) parts.push(JSON.stringify(candidate.response.data));
    if (candidate.errors) parts.push(JSON.stringify(candidate.errors));
  } catch {
    /* non-serialisable payload — the message alone is enough to classify */
  }

  return parts.join(" ").toLowerCase();
};

export const isDuplicateEmailError = (error: unknown): boolean => {
  const text = errorText(error);
  if (!text) return false;
  const collides = text.includes("duplicate") || text.includes("unique") || text.includes("already exists");
  return collides && text.includes("email");
};

/** Message for a failed contact create/update. */
export const contactErrorMessage = (error: unknown, fallback: string): string => {
  if (isDuplicateEmailError(error)) return DUPLICATE_EMAIL_MESSAGE;
  const message = (error as Partial<HttpError> | undefined)?.message;
  return typeof message === "string" && message.trim() !== "" ? message : fallback;
};
