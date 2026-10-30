/**
 * Reading and writing a contact value through a `field_definitions` row.
 *
 * Two storage modes:
 *   - `source=system` + `storage=column` → the real column named in `column_name`
 *   - `source=custom` + `storage=jsonb`  → `contacts.custom_fields[field_key]`
 *
 * Nothing here hardcodes a field list — the definitions are seeded once and
 * admins add their own.
 */

import type { LookupResource } from "../../hooks/useLookup";
import type { Contact, FieldDefinition } from "./types";

/** The `contacts` columns the account and owner (team member) pickers write to. */
export const ACCOUNT_COLUMN = "account_id";
export const OWNER_COLUMN = "owner_id";

export const isAccountField = (field: FieldDefinition) =>
  field.storage === "column" && field.column_name === ACCOUNT_COLUMN;

export const isOwnerField = (field: FieldDefinition) =>
  field.storage === "column" && field.column_name === OWNER_COLUMN;

/**
 * FK columns whose options live in a user-managed pick-list table rather than
 * in `field_definitions.options` (docs/spec.md §E.2–§E.4).
 */
export const LOOKUP_COLUMNS: Readonly<Record<string, LookupResource>> = {
  lead_source_id: "lead_sources",
};

/** The pick-list table behind a field, or `undefined` for every other field. */
export const lookupResourceFor = (field: FieldDefinition): LookupResource | undefined =>
  field.storage === "column" && field.column_name
    ? LOOKUP_COLUMNS[field.column_name]
    : undefined;

/**
 * Columns that store an id the reader only understands once it is resolved to
 * a label (account, owner, pick lists) — see `useReferenceLabels`.
 */
export const isReferenceField = (field: FieldDefinition) =>
  isAccountField(field) || isOwnerField(field) || lookupResourceFor(field) !== undefined;

/** Current value for a field, from whichever storage the definition names. */
export const readFieldValue = (
  contact: Partial<Contact> | undefined,
  field: FieldDefinition,
): unknown => {
  if (!contact) return undefined;

  if (field.storage === "column") {
    if (!field.column_name) return undefined;
    const raw = (contact as Record<string, unknown>)[field.column_name];
    // `account_id` arrives expanded when the query populates it — read the id.
    if (raw && typeof raw === "object" && "id" in (raw as object)) {
      return (raw as { id: string }).id;
    }
    return raw;
  }

  return contact.custom_fields?.[field.field_key];
};

/**
 * The patch that writes `value` back, merged onto the contact's existing
 * `custom_fields` for jsonb storage so a single-field save can't drop the rest.
 */
/**
 * Emails are stored trimmed and lower-cased: the unique index on
 * `contacts.email` is case-sensitive, so "Jane@x.com" and "jane@x.com" would
 * otherwise both save as separate contacts.
 */
const normalizeColumnValue = (column: string, value: unknown): unknown =>
  column === "email" && typeof value === "string"
    ? value.trim().toLowerCase()
    : value;

export const buildFieldPatch = (
  contact: Pick<Contact, "custom_fields"> | undefined,
  field: FieldDefinition,
  value: unknown,
): Record<string, unknown> => {
  if (field.storage === "column") {
    if (!field.column_name) return {};
    return { [field.column_name]: normalizeColumnValue(field.column_name, value) };
  }

  return {
    custom_fields: {
      ...(contact?.custom_fields ?? {}),
      [field.field_key]: value,
    },
  };
};

/** Merges many field values into one create/update payload. */
export const buildValuesPayload = (
  fields: FieldDefinition[],
  values: Record<string, unknown>,
  baseCustomFields: Record<string, unknown> = {},
): Record<string, unknown> => {
  const payload: Record<string, unknown> = {};
  const customFields: Record<string, unknown> = { ...baseCustomFields };

  for (const field of fields) {
    if (!(field.id in values)) continue;
    const value = values[field.id];

    if (field.storage === "column") {
      if (field.column_name) {
        payload[field.column_name] = normalizeColumnValue(field.column_name, value);
      }
    } else {
      customFields[field.field_key] = value;
    }
  }

  payload.custom_fields = customFields;
  return payload;
};

/** True when the field has no meaningful value — drives "Hide empty fields". */
/**
 * Type-keyed coercion and display now live in `src/utils/fieldValues.ts`, so the
 * repeatable-group entry layer can use them without importing from
 * a page directory. Re-exported here so every existing `./fieldValues` import
 * keeps working unchanged — same trick this file already uses for the datetime
 * helpers below.
 */
export {
  coerceFieldValue,
  emptyValueFor,
  formatDate,
  formatDateTime,
  formatFieldValue,
  inputPropsFor,
  isEmptyValue,
} from "../../utils/fieldValues";

/**
 * `<input type="date">` wants `YYYY-MM-DD` and `datetime-local` wants local
 * wall clock — both in the viewer's zone, which is what these return. See
 * `src/utils/datetime.ts` for why slicing `toISOString()` is wrong here.
 */
export { toDateInputValue, toDateTimeInputValue } from "../../utils/datetime";

export const contactDisplayName = (
  contact: Pick<Contact, "first_name" | "last_name" | "email"> | undefined,
): string => {
  if (!contact) return "";
  const name = [contact.first_name, contact.last_name]
    .filter((part) => part && String(part).trim() !== "")
    .join(" ")
    .trim();
  return name || contact.email || "Unnamed contact";
};
