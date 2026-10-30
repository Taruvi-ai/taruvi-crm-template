import type { BaseRecord } from "@refinedev/core";

/**
 * Segment criteria model — the exact `filter_criteria` / `exclusion_criteria`
 * jsonb shape. Nothing here may drift from it:
 * the (not-yet-written) server-side compiler reads the same documents.
 *
 * ```jsonc
 * {
 *   "op": "AND",
 *   "conditions": [
 *     { "object": "contact", "field": "state", "operator": "eq", "value": "OH" },
 *     { "op": "OR", "conditions": [ … ] }
 *   ]
 * }
 * ```
 */

/** `segments.module` — the object being *selected*. Segments select contacts. */
export type SegmentModule = "contact" | "account" | "deal";

/** `condition.object` — the object a single predicate reads from. */
export type ConditionObject = SegmentModule;

export type LogicalOp = "AND" | "OR";

/** Required whenever `object !== module`. */
export type Quantifier = "exists" | "not_exists";

export type SegmentOperator =
  | "eq"
  | "neq"
  | "contains"
  | "not_contains"
  | "starts_with"
  | "is_set"
  | "is_not_set"
  | "gt"
  | "lt"
  | "between"
  | "in";

/**
 * A single predicate.
 *
 * `field` is the `field_definitions.field_key` — **not** the physical column.
 * `field` resolves through `field_definitions`: `storage=column` → real
 * column, `storage=jsonb` → `custom_fields->>field_key`. Storing the key keeps
 * both storages addressable with one identifier and survives a column rename.
 */
export type ConditionNode = {
  object: ConditionObject;
  field: string;
  operator: SegmentOperator;
  /** `string | number | boolean` · `[from, to]` for `between` · `string[]` for `in`. Absent for `is_set` / `is_not_set`. */
  value?: unknown;
  quantifier?: Quantifier;
};

export type GroupNode = {
  op: LogicalOp;
  conditions: CriteriaNode[];
};

export type CriteriaNode = ConditionNode | GroupNode;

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

export type FieldDefinition = BaseRecord & {
  id: string;
  group_id: string | null;
  module: SegmentModule;
  field_key: string;
  source: "system" | "custom";
  storage: "column" | "jsonb";
  column_name: string | null;
  label: string;
  field_type: FieldType;
  options: { choices?: string[] } | null;
  is_enabled: boolean;
  position: number;
};

export type FieldGroup = BaseRecord & {
  id: string;
  module: SegmentModule;
  name: string;
  position: number;
  /** The single authoritative "this group repeats" switch. */
  is_repeatable: boolean;
  /** Singular noun for one instance — "Location". NULL on non-repeatable groups. */
  item_label: string | null;
  /** NULL = unlimited. Nothing enforces it server-side yet. */
  max_entries: number | null;
};

/**
 * A field definition plus the facts about its group that the compiler and the
 * validator need.
 *
 * These live here rather than on `CatalogField` because `criteria.ts` and
 * `compileCriteria.ts` are pure modules — importing `useFieldCatalog` for a
 * type would drag React and the data provider into them (and into their
 * tests). `CatalogField` extends this with the picker-only presentation bits.
 */
export type SegmentField = FieldDefinition & {
  /** True when the field lives in a group with `is_repeatable = true`. */
  isRepeatable: boolean;
  /** `field_groups.id` — the correlation key for the same-group-AND check. */
  groupId: string | null;
  /** "Location" — what one instance is called, for verdict and hint wording. */
  instanceNoun: string;
  /** "Locations" — the group's own name, bare (no "(repeats)" suffix). */
  groupLabel: string;
};

export type SegmentRecord = BaseRecord & {
  id: string;
  name: string;
  description: string | null;
  module: SegmentModule;
  filter_criteria: GroupNode | null;
  exclusion_criteria: GroupNode | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
};

export const OBJECT_LABELS: Record<ConditionObject, string> = {
  contact: "Contact",
  account: "Account",
  deal: "Deal",
};

/** Refine resource name per module — used for counts and matching-record lists. */
export const MODULE_RESOURCE: Record<SegmentModule, string> = {
  contact: "contacts",
  account: "accounts",
  deal: "deals",
};
