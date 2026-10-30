/**
 * Value coercion and display, keyed by `field_definitions.field_type` alone.
 *
 * **Why this is in `utils` and not in a page directory.** Contacts, accounts and
 * deals each grew their own copy of this logic with mutually incompatible
 * signatures — `formatFieldValue(value, def, ownerLabel)` in
 * `pages/accounts/fields.ts`, `formatFieldValue(definition, value, resolveRelation)`
 * in `pages/deals/utils.ts`. Repeatable field groups need the same
 * coercion from a shared hook that belongs to none of the three, and a
 * `src/utils` module importing from `src/pages/contacts` would be backwards.
 *
 * So everything here takes **`(fieldType, value)`** — never `(definition, value)`.
 * That is the whole design constraint: it keeps the module usable by all three
 * modules and by the entry layer without unifying their divergent per-module
 * helpers, which is a much larger change and not one this feature needs.
 *
 * `pages/contacts/fieldValues.ts` re-exports every symbol below, so no existing
 * call site changed when these moved out of it.
 */

import { fromDateTimeInputValue, parseServerDate } from "./datetime";

/**
 * The `field_definitions.field_type` vocabulary — a DB `CHECK` constraint
 * Declared here rather than imported from a page so this module
 * has no page dependency; the per-page copies are the same union and are
 * assignable both ways.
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

/**
 * "Nothing was entered."
 *
 * `false` counts as empty so an unchecked box reads as blank rather than as the
 * word "No" in a hide-empty view — the checkbox display path handles `false`
 * explicitly instead.
 */
export const isEmptyValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "boolean") return value === false;
  return false;
};

/** Coerces raw input back to the type the column/jsonb key expects. */
export const coerceFieldValue = (
  fieldType: FieldType,
  raw: unknown,
): unknown => {
  if (raw === "" || raw === undefined) return null;

  switch (fieldType) {
    case "checkbox":
      return Boolean(raw);
    case "number":
    case "money": {
      const parsed = typeof raw === "number" ? raw : Number(raw);
      return Number.isFinite(parsed) ? parsed : null;
    }
    case "listbox":
      return Array.isArray(raw) ? raw : [raw];
    case "datetime":
      // The control hands back local wall clock; the column is UTC.
      return fromDateTimeInputValue(raw);
    default:
      return raw;
  }
};

/** The starting value an editor should show for a field type. */
export const emptyValueFor = (fieldType: FieldType): unknown => {
  switch (fieldType) {
    case "checkbox":
      return false;
    case "listbox":
      return [];
    default:
      return "";
  }
};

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

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

/**
 * A field whose `number` value is a calendar year, so it must render `2018`
 * rather than `2,018`.
 *
 * **Why the key and not the value.** Both are `field_type: number` — the
 * schema deliberately types years as `number` rather than `date`, because they are not
 * a calendar date. So a year and a quantity are indistinguishable by value:
 * `2018` is a perfectly good unit count and *should* group as `2,018`.
 * Only the field's identity settles it.
 *
 * **The rule:** any `_`-separated segment of `field_key` that is exactly
 * `year`. That catches `founded_year`, `fiscal_year` and a future `year_opened`,
 * in either word order, while leaving `years_employed` alone — its segment is
 * `years`, a count of years, which groups correctly. `company_age` is untouched
 * for the same reason.
 *
 * **The tradeoff, stated plainly.** This infers formatting from a name. The
 * fully-explicit alternatives are a `year` entry in the `field_type` CHECK
 * (an enum widening plus edits in five type files, the field dialog, the
 * segment operators and the value-column map) or a flag in the `options` jsonb
 * (no schema change, but nothing writes it and there is no UI for it). Neither
 * is proportionate to a thousands separator, and the worst case here is
 * cosmetic — a separator, never a wrong or lost value. It also self-applies to
 * a field an admin names "Year" later, which is the behaviour a user
 * would expect.
 */
export const isYearField = (fieldKey: string | null | undefined): boolean =>
  typeof fieldKey === "string" &&
  fieldKey.toLowerCase().split("_").includes("year");

/**
 * A `number` value for display: grouped (`15,000` miles) unless the field is a
 * year (`2018`). Shared by all three modules' formatters so the rule is stated
 * once.
 */
export const formatNumberValue = (
  value: unknown,
  fieldKey?: string | null,
): string => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);
  return isYearField(fieldKey)
    ? String(amount)
    : amount.toLocaleString("en-US");
};

/** `MMM DD, YYYY` — UI_Guidelines §4.7. Never a raw ISO string. */
export const formatDate = (value: unknown): string => {
  if (!value) return "—";
  const date = parseServerDate(value);
  return date ? dateFormatter.format(date) : String(value);
};

export const formatDateTime = (value: unknown): string => {
  if (!value) return "—";
  const date = parseServerDate(value);
  return date ? dateTimeFormatter.format(date) : String(value);
};

/** Human-readable value for display. Returns `null` when there's nothing to show. */
export const formatFieldValue = (
  fieldType: FieldType,
  value: unknown,
  /** The field's `field_key`. Only affects `number`, to suppress the thousands
   *  separator on a year — see `isYearField`. Optional so existing two-argument
   *  calls keep compiling; they simply get the grouped default. */
  fieldKey?: string | null,
): string | null => {
  if (isEmptyValue(value) && fieldType !== "checkbox") return null;

  switch (fieldType) {
    case "checkbox":
      return value ? "Yes" : "No";
    case "date":
      return formatDate(value);
    case "datetime":
      return formatDateTime(value);
    case "money": {
      const amount = Number(value);
      return Number.isFinite(amount) ? currencyFormatter.format(amount) : String(value);
    }
    case "number":
      return formatNumberValue(value, fieldKey);
    case "listbox":
      return Array.isArray(value) ? value.join(", ") : String(value);
    default:
      return String(value);
  }
};

/** The `<input type>` / `inputMode` a field type should use on mobile. */
export const inputPropsFor = (
  fieldType: FieldType,
): { type?: string; inputMode?: "numeric" | "decimal" | "tel" | "email" } => {
  switch (fieldType) {
    case "date":
      return { type: "date" };
    case "datetime":
      return { type: "datetime-local" };
    case "number":
      return { type: "number", inputMode: "numeric" };
    case "money":
      return { type: "number", inputMode: "decimal" };
    default:
      return { type: "text" };
  }
};
