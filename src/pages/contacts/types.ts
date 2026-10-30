/**
 * Shared types for the Contacts module.
 *
 * Every name here is verified against the live app schema — logical resource names (`contacts`,
 * `field_definitions`, …), real column names, and the exact lowercase enum
 * values the DB CHECK constraints accept.
 */

export type FieldType =
  | "text"
  | "textarea"
  | "date"
  | "datetime"
  | "dropdown"
  | "listbox"
  | "radio"
  | "checkbox"
  | "hidden"
  | "money"
  | "number";

export type ModuleName = "contact" | "account" | "deal";

/** `field_definitions` row. */
export type FieldDefinition = {
  id: string;
  group_id: string | null;
  module: ModuleName;
  field_key: string;
  source: "system" | "custom";
  storage: "column" | "jsonb";
  /** Real column on `contacts`. Non-null only when `storage === "column"`. */
  column_name: string | null;
  label: string;
  merge_tag: string | null;
  field_type: FieldType;
  options: { choices?: string[] } | null;
  is_enabled: boolean;
  is_required: boolean;
  is_deletable: boolean;
  position: number;
};

/** `field_groups` row. Ordered by `position ASC`. */
export type FieldGroup = {
  id: string;
  module: ModuleName;
  name: string;
  position: number;
  /**
   * Repeatable groups: the group defines the **shape of
   * one instance** and the record holds 0..n of them, in
   * `field_group_entries` / `field_group_entry_values` rather than on the
   * contact row. `is_repeatable` is the single authoritative switch — there is
   * no third `field_definitions.storage` value.
   */
  is_repeatable: boolean;
  /** Singular noun for one instance ("Location"). NULL on non-repeatable groups. */
  item_label: string | null;
  /** NULL = unlimited. Nothing enforces it server-side yet. */
  max_entries: number | null;
};

/** A group plus the enabled field definitions that belong to it, both ordered. */
export type ResolvedFieldGroup = {
  group: FieldGroup | null;
  fields: FieldDefinition[];
};

export const CONTACT_EMAIL_STATUSES = [
  "active",
  "unconfirmed",
  "unsubscribed",
  "bounced",
] as const;

export type ContactEmailStatus = (typeof CONTACT_EMAIL_STATUSES)[number];

/**
 * A populated foreign key. The Taruvi data provider **replaces** the uuid with
 * the whole related row when the path is in `meta.populate`, so a column is
 * either a uuid string or the expanded object — never both. Verified live.
 */
export type Populated<T> = string | T | null;

export type AccountRef = { id: string; name: string | null };

export type Contact = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  /** NOT NULL and unique — `unique(email)`. */
  email: string;
  phone: string | null;
  account_id: Populated<AccountRef>;
  /** FK → `team_members` (docs/spec.md §E.1). */
  owner_id: string | null;
  /** FK → `lead_sources`, a user-managed pick list (docs/spec.md §E.3). */
  lead_source_id: string | null;
  email_status: ContactEmailStatus;
  score: number | null;
  /** Keyed by `field_definitions.field_key` where storage = `jsonb`. */
  custom_fields: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export type Tag = {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  is_active: boolean;
};

export type ContactTag = {
  id: string;
  contact_id: string;
  tag_id: Populated<Tag>;
};

export const LIST_SUBSCRIPTION_STATUSES = [
  "subscribed",
  "unsubscribed",
  "bounced",
] as const;

export type ListSubscriptionStatus =
  (typeof LIST_SUBSCRIPTION_STATUSES)[number];

export type ContactList = {
  id: string;
  name: string;
  type: "email" | "sms";
  description: string | null;
};

export type ListSubscription = {
  id: string;
  list_id: Populated<ContactList>;
  contact_id: string;
  status: ListSubscriptionStatus;
  source: string | null;
  subscribed_at: string | null;
};

export type Deal = {
  id: string;
  title: string | null;
  amount: number | null;
  /**
   * FK → `deal_statuses`. Resolve the name with `useDealStatuses().labelFor`
   * and any open/won/lost logic with `outcomeOf` — never compare names
   * (docs/spec.md §E.2, §G.2).
   */
  status_id: string | null;
  stage_id: Populated<{ id: string; name: string; color: string | null }>;
  pipeline_id: Populated<{ id: string; name: string }>;
  primary_contact_id: string | null;
  created_at: string;
};

/** Reads a possibly-populated FK as its uuid, whatever shape came back. */
export const refId = (value: Populated<{ id: string }>): string | null => {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
};
