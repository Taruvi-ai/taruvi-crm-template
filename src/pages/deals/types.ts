/**
 * Row shapes for the Deals module.
 *
 * Names are verified against the live Taruvi app. A Deal's configurable fields are driven by `field_definitions`
 * rather than hardcoded here.
 *
 * Declared as `type` (not `interface`) on purpose: Refine's `BaseRecord` carries
 * an index signature, and only type aliases get an implicit one.
 */

/**
 * What a deal status *means* — open / won / lost. Statuses themselves are rows
 * in the user-managed `deal_statuses` table (`docs/spec.md`
 * §E.2), so their names can be anything; logic keys off this, never the name.
 */
export type { DealOutcome } from "../../hooks/useLookup";

/** `field_definitions.source` */
export type FieldSource = "system" | "custom";

/** `field_definitions.storage` */
export type FieldStorage = "column" | "jsonb";

/** `field_definitions.field_type`. */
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

/** `activities.type` */
export type ActivityType =
  | "call"
  | "note"
  | "task"
  | "email"
  | "sms"
  | "meeting";

export type Deal = {
  id: string;
  title: string;
  /** numeric, default 0 — arrives as number or numeric string. */
  amount: number | string | null;
  /** FK → `deal_statuses` (SET NULL) — display via `labelFor`, logic via `outcomeOf`. */
  status_id: string | null;
  /** FK → `lead_sources` (SET NULL). */
  lead_source_id: string | null;
  /** nullable — a deal can sit outside any pipeline. */
  pipeline_id: string | null;
  /** nullable — a deal can sit in a pipeline with no stage. */
  stage_id: string | null;
  account_id: string | null;
  primary_contact_id: string | null;
  /** FK → `team_members` (SET NULL). */
  owner_id: string | null;
  /** keyed by `field_definitions.field_key` where storage = jsonb. */
  custom_fields: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
};

export type Pipeline = {
  id: string;
  name: string;
  /** Stored as an integer, not text. */
  position: number | null;
  created_at?: string;
  updated_at?: string;
};

export type PipelineStage = {
  id: string;
  pipeline_id: string;
  name: string;
  position: number | null;
  /** hex string — the primary visual cue on the board. */
  color: string | null;
  win_probability: number | null;
  is_won: boolean | null;
  is_lost: boolean | null;
  created_at?: string;
  updated_at?: string;
};

export type FieldGroup = {
  id: string;
  module: "contact" | "account" | "deal";
  name: string;
  position: number | null;
};

export type FieldDefinition = {
  id: string;
  group_id: string | null;
  module: "contact" | "account" | "deal";
  field_key: string;
  source: FieldSource;
  storage: FieldStorage;
  /** set when storage = column — the real column on `deals`. */
  column_name: string | null;
  label: string;
  merge_tag: string | null;
  field_type: FieldType;
  /** `{ "choices": [...] }` as seeded; tolerated in several shapes. */
  options: unknown;
  is_enabled: boolean;
  is_required: boolean;
  is_deletable: boolean;
  position: number | null;
};

export type DealRole = {
  id: string;
  name: string;
  position: number | null;
};

export type DealContact = {
  id: string;
  deal_id: string;
  contact_id: string;
  role_id: string | null;
};

export type Contact = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  account_id: string | null;
};

export type Account = {
  id: string;
  name: string | null;
};

export type Activity = {
  id: string;
  record_type: "account" | "contact" | "deal";
  record_id: string;
  type: ActivityType;
  subject: string | null;
  body: string | null;
  due_at: string | null;
  completed_at: string | null;
  owner_id: string | null;
  created_at?: string;
  updated_at?: string;
};

/** One aggregate row from a `groupBy` query. */
export type AggregateRow = Record<string, unknown>;
