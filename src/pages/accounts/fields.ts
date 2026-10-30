/**
 * Account field model — driven entirely by `field_definitions` (module=`account`).
 *
 * Nothing about the account form is hardcoded here: the 11 seeded definitions
 * (6 system + 5 custom) decide which fields exist, what they
 * are called, what type they are, and whether they are required. This module owns
 * only the *mechanics* — where a value lives, how it reads, how it writes back.
 *
 * Storage contract:
 *   source=system + storage=column → the real column named in `column_name`
 *   source=custom + storage=jsonb  → `accounts.custom_fields[field_key]`
 */

import type { LookupResource } from "../../hooks/useLookup";
import { parseServerDate } from "../../utils/datetime";
import { formatNumberValue } from "../../utils/fieldValues";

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

export type FieldDefinition = {
  id: string;
  group_id: string | null;
  module: string;
  field_key: string;
  source: "system" | "custom";
  storage: "column" | "jsonb";
  column_name: string | null;
  label: string;
  merge_tag: string | null;
  field_type: FieldType;
  options: unknown;
  is_enabled: boolean;
  is_required: boolean;
  is_deletable: boolean;
  position: number;
};

export type FieldGroup = {
  id: string;
  module: string;
  name: string;
  position: number;
};

export type FieldGroupWithFields = {
  id: string | null;
  name: string;
  position: number;
  fields: FieldDefinition[];
};

/**
 * `accounts.address` is **jsonb**, not flat columns.
 * The seed types it as `textarea`; it is rendered as a grouped address block
 * instead, keyed off the column name.
 */
export type AccountAddress = {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
};

export type AccountRecord = {
  id: string;
  name: string;
  phone?: string | null;
  website?: string | null;
  /** FK → `industries` (user-managed pick list, docs/spec.md §E.3). */
  industry_id?: string | null;
  /** FK → `account_types` (user-managed pick list, docs/spec.md §E.3). */
  account_type_id?: string | null;
  address?: AccountAddress | null;
  owner_id?: string | null;
  custom_fields?: Record<string, unknown> | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export const ADDRESS_COLUMN = "address";
export const OWNER_COLUMN = "owner_id";

export const ADDRESS_PARTS: {
  key: keyof AccountAddress;
  label: string;
  autoComplete: string;
  half?: boolean;
}[] = [
  { key: "line1", label: "Address line 1", autoComplete: "address-line1" },
  { key: "line2", label: "Address line 2", autoComplete: "address-line2" },
  { key: "city", label: "City", autoComplete: "address-level2", half: true },
  { key: "state", label: "State", autoComplete: "address-level1", half: true },
  { key: "postal_code", label: "Postal code", autoComplete: "postal-code", half: true },
  { key: "country", label: "Country", autoComplete: "country-name", half: true },
];

/** The address block replaces the generic input for the `address` column. */
export const isAddressField = (def: FieldDefinition) =>
  def.storage === "column" && def.column_name === ADDRESS_COLUMN;

/** Owner resolves to a `team_members` row, so it gets a member picker, not a text box. */
export const isOwnerField = (def: FieldDefinition) =>
  def.storage === "column" && def.column_name === OWNER_COLUMN;

/**
 * FK columns whose options live in a user-managed pick-list table rather than
 * in `field_definitions.options` (docs/spec.md §E.2–§E.4).
 */
export const LOOKUP_COLUMNS: Readonly<Record<string, LookupResource>> = {
  industry_id: "industries",
  account_type_id: "account_types",
};

/** The pick-list table behind a field, or `undefined` for every other field. */
export const lookupResourceFor = (def: FieldDefinition): LookupResource | undefined =>
  def.storage === "column" && def.column_name
    ? LOOKUP_COLUMNS[def.column_name]
    : undefined;

/**
 * Fields whose stored value is an id that only means something once resolved to
 * a label (owner, pick lists). Their display string is injected by the caller.
 */
export const isRelationField = (def: FieldDefinition) =>
  isOwnerField(def) || lookupResourceFor(def) !== undefined;

/** `hidden` fields are storage-only — never rendered, never edited. */
export const isRenderableField = (def: FieldDefinition) =>
  def.is_enabled && def.field_type !== "hidden";

/* ------------------------------------------------------------------ values */

export const readFieldValue = (
  record: AccountRecord | undefined,
  def: FieldDefinition,
): unknown => {
  if (!record) return undefined;
  if (def.storage === "column") {
    if (!def.column_name) return undefined;
    return (record as unknown as Record<string, unknown>)[def.column_name];
  }
  return record.custom_fields?.[def.field_key];
};

export const isEmptyAddress = (value: unknown): boolean => {
  if (!value || typeof value !== "object") return true;
  return ADDRESS_PARTS.every(({ key }) => {
    const part = (value as AccountAddress)[key];
    return part === undefined || part === null || String(part).trim() === "";
  });
};

export const isEmptyValue = (value: unknown, def?: FieldDefinition): boolean => {
  if (def && isAddressField(def)) return isEmptyAddress(value);
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  // `false` on a checkbox is a real answer, not an absence.
  return false;
};

/* ----------------------------------------------------------------- options */

export type FieldOption = { label: string; value: string };

/**
 * `field_definitions.options` is untyped jsonb. Accept every shape an admin
 * could plausibly have saved rather than assuming one — an unreadable shape
 * degrades to a free-text input rather than an empty, unusable dropdown.
 */
export const parseOptions = (options: unknown): FieldOption[] => {
  const raw = Array.isArray(options)
    ? options
    : options && typeof options === "object" && Array.isArray((options as { options?: unknown }).options)
      ? ((options as { options: unknown[] }).options)
      : [];

  return raw
    .map((entry): FieldOption | null => {
      if (typeof entry === "string" || typeof entry === "number") {
        return { label: String(entry), value: String(entry) };
      }
      if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;
        const value = obj.value ?? obj.key ?? obj.label;
        const label = obj.label ?? obj.name ?? obj.value;
        if (value === undefined || value === null) return null;
        return { label: String(label ?? value), value: String(value) };
      }
      return null;
    })
    .filter((option): option is FieldOption => option !== null);
};

/* --------------------------------------------------------------- formatting */

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const moneyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

/** `MMM DD, YYYY` — UI_Guidelines §4.7. Never a raw ISO string. */
export const formatDate = (value: unknown): string => {
  if (!value) return "";
  const parsed = parseServerDate(value);
  return parsed ? dateFormatter.format(parsed) : String(value);
};

export const formatDateTime = (value: unknown): string => {
  if (!value) return "";
  const parsed = parseServerDate(value);
  return parsed ? dateTimeFormatter.format(parsed) : String(value);
};

export const formatAddressLines = (value: unknown): string[] => {
  if (isEmptyAddress(value)) return [];
  const address = value as AccountAddress;
  const cityLine = [address.city, address.state].filter(Boolean).join(", ");
  const regionLine = [cityLine, address.postal_code].filter(Boolean).join(" ").trim();

  return [address.line1, address.line2, regionLine, address.country]
    .map((line) => (line ?? "").toString().trim())
    .filter((line) => line !== "");
};

/**
 * Display string for a field value. `relationLabel` is injected for relation
 * fields (`isRelationField`) because resolving an id to a team member or a
 * pick-list name needs a query, which this module does not (and should not)
 * reach into.
 */
export const formatFieldValue = (
  value: unknown,
  def: FieldDefinition,
  relationLabel?: string,
): string => {
  if (isRelationField(def)) return relationLabel ?? "";
  if (isAddressField(def)) return formatAddressLines(value).join(" · ");
  if (isEmptyValue(value, def)) return "";

  switch (def.field_type) {
    case "checkbox":
      return value ? "Yes" : "No";
    case "date":
      return formatDate(value);
    case "datetime":
      return formatDateTime(value);
    case "money": {
      const amount = Number(value);
      return Number.isFinite(amount) ? moneyFormatter.format(amount) : String(value);
    }
    // Grouped, except a year — `2018`, not `2,018`. See `isYearField`.
    case "number":
      return formatNumberValue(value, def.field_key);
    case "listbox":
      return Array.isArray(value) ? value.map(String).join(", ") : String(value);
    default:
      return String(value);
  }
};

/* ------------------------------------------------------------------- write */

/**
 * Coerce a form value into what the column/jsonb key should actually hold.
 * Numbers land as numbers (so `money`/`number` stay sortable and comparable in
 * jsonb) and blanks land as `null` rather than `""`.
 */
export const coerceForStorage = (def: FieldDefinition, value: unknown): unknown => {
  if (isAddressField(def)) {
    return isEmptyAddress(value) ? null : value;
  }

  switch (def.field_type) {
    case "checkbox":
      return Boolean(value);
    case "money":
    case "number": {
      if (value === "" || value === null || value === undefined) return null;
      const amount = Number(value);
      return Number.isFinite(amount) ? amount : null;
    }
    case "listbox":
      return Array.isArray(value) && value.length > 0 ? value : null;
    default: {
      if (value === null || value === undefined) return null;
      const text = String(value).trim();
      return text === "" ? null : text;
    }
  }
};

/** Blank value appropriate to the field type, for a fresh create form. */
export const emptyValueFor = (def: FieldDefinition): unknown => {
  if (isAddressField(def)) return {};
  switch (def.field_type) {
    case "checkbox":
      return false;
    case "listbox":
      return [];
    default:
      return "";
  }
};

/**
 * A single field's contribution to a write payload.
 *
 * jsonb fields must be merged against the record's existing `custom_fields` —
 * a `PATCH` replaces the whole jsonb column, so writing `{ description: … }`
 * alone would silently drop the other four custom values.
 */
export const buildFieldPatch = (
  def: FieldDefinition,
  value: unknown,
  existingCustomFields: Record<string, unknown> | null | undefined,
): Record<string, unknown> => {
  const stored = coerceForStorage(def, value);

  if (def.storage === "column") {
    if (!def.column_name) return {};
    return { [def.column_name]: stored };
  }

  const next = { ...(existingCustomFields ?? {}) };
  if (stored === null) {
    delete next[def.field_key];
  } else {
    next[def.field_key] = stored;
  }
  return { custom_fields: next };
};

/**
 * Whole-record payload from a values map keyed by `field_definitions.id`.
 * Used by create and edit; `id` and `created_at` are never emitted here.
 */
export const buildRecordPayload = (
  defs: FieldDefinition[],
  values: Record<string, unknown>,
  existingCustomFields?: Record<string, unknown> | null,
): Record<string, unknown> => {
  const payload: Record<string, unknown> = {};
  const customFields: Record<string, unknown> = { ...(existingCustomFields ?? {}) };
  let touchedCustom = false;

  for (const def of defs) {
    if (!def.is_enabled) continue;
    const stored = coerceForStorage(def, values[def.id]);

    if (def.storage === "column") {
      if (def.column_name) payload[def.column_name] = stored;
      continue;
    }

    touchedCustom = true;
    if (stored === null) {
      delete customFields[def.field_key];
    } else {
      customFields[def.field_key] = stored;
    }
  }

  if (touchedCustom) payload.custom_fields = customFields;
  return payload;
};

/** Required fields (`is_required`) that are still blank, as `{ [defId]: message }`. */
export const validateValues = (
  defs: FieldDefinition[],
  values: Record<string, unknown>,
): Record<string, string> => {
  const errors: Record<string, string> = {};
  for (const def of defs) {
    if (!def.is_enabled || !def.is_required) continue;
    if (isEmptyValue(values[def.id], def)) {
      errors[def.id] = `Enter ${def.label.toLowerCase()} — this field is required.`;
    }
  }
  return errors;
};

/** Normalizes a website value into something an `<a href>` can actually use. */
export const toExternalHref = (value: unknown): string | null => {
  if (!value) return null;
  const text = String(value).trim();
  if (text === "") return null;
  return /^https?:\/\//i.test(text) ? text : `https://${text}`;
};
