import type { BaseRecord, CrudFilter } from "@refinedev/core";

import { parseServerDate } from "../../utils/datetime";

/**
 * Lists module — shared types, option tables and formatters.
 *
 * Concept:
 * a **list is a subscription / consent channel**, not a segment and not a tag.
 * Membership lives in `list_subscriptions` and carries its own `status`
 * (`subscribed` | `unsubscribed` | `bounced`) plus a `source`. Keep that
 * distinction visible — the UI copy here deliberately says "subscribers" and
 * "consent", never "filter" or "query".
 */

/** Refine resource names — logical table names; the provider adds the `<app-slug>_` prefix. */
export const LISTS_RESOURCE = "lists";
export const LIST_SUBSCRIPTIONS_RESOURCE = "list_subscriptions";
export const CONTACTS_RESOURCE = "contacts";

export const EM_DASH = "—";

/** A marketing channel. Lowercase DB CHECK values. */
export type MarketingChannel = "email" | "sms";

/** `list_subscriptions.status`. Lowercase DB CHECK values. */
export type SubscriptionStatus = "subscribed" | "unsubscribed" | "bounced";

export interface ListRecord extends BaseRecord {
  id: string;
  name: string;
  description: string | null;
  /**
   * The channels this list collects consent for — a list can carry more than
   * one (`<app-slug>_lists.channels`, `varchar(20)[]`).
   */
  channels: MarketingChannel[] | null;
  /**
   * Legacy single channel, kept in step with `channels[0]` on every write.
   *
   * It predates multi-select and is still `NOT NULL` with a `CHECK (type IN
   * ('email','sms'))` and an index on `type`. Nothing reads it —
   * `listChannels()` is the accessor — but dropping the column is a separate,
   * destructive migration, so writes keep it valid rather than leave a stale
   * value behind.
   */
  type: MarketingChannel;
  created_at: string;
  updated_at: string;
}

export interface ListSubscriptionRecord extends BaseRecord {
  id: string;
  list_id: string;
  contact_id: string;
  status: SubscriptionStatus;
  source: string | null;
  subscribed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContactRecord extends BaseRecord {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
}

/**
 * Channel is a **category**, not a status — so it uses the pastel tag rotation
 * (UI_Guidelines.md §2), never a severity colour.
 */
export const CHANNEL_OPTIONS: ReadonlyArray<{
  value: MarketingChannel;
  label: string;
  chipVariant: "tagBlue" | "tagPurple";
}> = [
  { value: "email", label: "Email", chipVariant: "tagBlue" },
  { value: "sms", label: "SMS", chipVariant: "tagPurple" },
];

export const channelOption = (value?: string | null) =>
  CHANNEL_OPTIONS.find((option) => option.value === value);

export const channelLabel = (value?: string | null) =>
  channelOption(value)?.label ?? EM_DASH;

const isChannel = (value: unknown): value is MarketingChannel =>
  value === "email" || value === "sms";

/**
 * The channels a list collects consent for, in `CHANNEL_OPTIONS` order.
 *
 * Reads `channels` and falls back to the legacy single `type` column, so a row
 * written before the multi-select migration (or by anything that still only
 * sets `type`) still reads correctly. Always use this rather than either column
 * directly.
 */
export const listChannels = (
  record?: Pick<ListRecord, "channels" | "type"> | null,
): MarketingChannel[] => {
  if (!record) return [];
  const stored = Array.isArray(record.channels)
    ? record.channels.filter(isChannel)
    : [];
  const resolved = stored.length > 0
    ? stored
    : isChannel(record.type)
      ? [record.type]
      : [];

  // Render order follows the option table, never insertion order, so two lists
  // with the same channels always look the same.
  return CHANNEL_OPTIONS.map((option) => option.value).filter((value) =>
    resolved.includes(value),
  );
};

/** "Email", "Email and SMS" — for prose, not chips. */
export const channelsSentence = (channels: MarketingChannel[]): string => {
  const labels = channels.map((channel) => channelLabel(channel));
  if (labels.length === 0) return EM_DASH;
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
};

/**
 * Subscription status reads as a severity ramp: fine → opted out → undeliverable.
 * Filled warning and error chips are already AA in the theme (UI_Guidelines.md §3).
 */
export const SUBSCRIPTION_STATUS_OPTIONS: ReadonlyArray<{
  value: SubscriptionStatus;
  label: string;
  color: "success" | "warning" | "error";
  help: string;
}> = [
  {
    value: "subscribed",
    label: "Subscribed",
    color: "success",
    help: "Consented — included in sends on this channel.",
  },
  {
    value: "unsubscribed",
    label: "Unsubscribed",
    color: "warning",
    help: "Opted out — excluded from sends until they opt back in.",
  },
  {
    value: "bounced",
    label: "Bounced",
    color: "error",
    help: "Delivery failed — the address or number is undeliverable.",
  },
];

export const subscriptionStatusOption = (value?: string | null) =>
  SUBSCRIPTION_STATUS_OPTIONS.find((option) => option.value === value);

export const subscriptionStatusLabel = (value?: string | null) =>
  subscriptionStatusOption(value)?.label ?? EM_DASH;

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
});

/** `MMM DD, YYYY` — never raw ISO, never two formats in one table (§4.7). */
export const formatDate = (value?: string | null): string => {
  const parsed = parseServerDate(value);
  return parsed ? DATE_FORMATTER.format(parsed) : EM_DASH;
};

export const contactDisplayName = (contact?: ContactRecord): string => {
  const name = [contact?.first_name, contact?.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return name || contact?.email || "Unknown contact";
};

/** Reads a single-field filter's value out of Refine's `filters[]` state. */
export const filterValue = (
  filters: CrudFilter[],
  field: string,
): string | undefined => {
  const match = filters.find(
    (filter) => "field" in filter && filter.field === field,
  );
  if (!match || !("value" in match) || match.value == null) return undefined;
  return String(match.value);
};

/** Best-effort readable text out of whatever the data service threw. */
export const errorText = (error: unknown): string => {
  if (!error) return "";
  if (typeof error === "string") return error;

  const candidate = error as Record<string, unknown> & {
    response?: { data?: unknown };
  };

  const parts = [
    typeof candidate.message === "string" ? candidate.message : undefined,
    typeof candidate.detail === "string" ? candidate.detail : undefined,
    candidate.errors ? safeStringify(candidate.errors) : undefined,
    candidate.response?.data ? safeStringify(candidate.response.data) : undefined,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(" ") : safeStringify(error);
};

const safeStringify = (value: unknown): string => {
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return String(value);
  }
};

/**
 * `lists(name)` is unique, so a repeat name comes back as a
 * constraint violation rather than a field-level validation error. Detect it so
 * the form can point at the name field instead of showing a raw database string.
 */
export const isDuplicateNameError = (error: unknown): boolean => {
  const text = errorText(error).toLowerCase();
  return (
    text.includes("already exists") ||
    text.includes("duplicate") ||
    text.includes("unique") ||
    text.includes("23505")
  );
};

/** A short, human sentence for a failed mutation — never a raw code (§4.11). */
export const friendlyErrorMessage = (
  error: unknown,
  fallback: string,
): string => {
  const text = errorText(error).trim();
  if (!text || text.length > 180) return fallback;
  return text;
};
