/**
 * Repeatable field groups — resource names, row shapes and value encoding.
 *
 * A `field_groups` row with `is_repeatable = true` defines the **shape of one
 * instance**; the record then holds 0..n of them.
 * One `field_group_entries` row per instance, one `field_group_entry_values`
 * row per field per instance.
 *
 * **Every table and column name for this feature lives in this one file**, so a
 * backend rename is one edit rather than twenty. Nothing else in `src/` should
 * type these strings.
 *
 * Value helpers take `(fieldType, value)` — never `(definition, value)` — so
 * contacts, accounts and deals can all use them without unifying their three
 * divergent per-module `formatFieldValue` signatures.
 */

import type { FieldType } from "./fieldValues";

/** Refine resource names (logical; the provider adds the `<app-slug>_` prefix). */
export const FIELD_GROUP_ENTRIES = "field_group_entries";
export const FIELD_GROUP_ENTRY_VALUES = "field_group_entry_values";

/** `field_group_entries.record_type` / `field_groups.module`. */
export type EntryRecordType = "contact" | "account" | "deal";

/**
 * The parent FK column for a module.
 *
 * Both tables carry all three as real, nullable, declared FKs — the values table
 * denormalises them so a record's entries and values can be read in **two
 * parallel queries** instead of a dependent `entry_id__in`, and so traversal
 * from `contacts` is one hop rather than two.
 *
 * Real FKs are load-bearing, not a style choice: the data service derives
 * reverse relationships from declared FKs only, so the polymorphic
 * `activities.record_id` pattern would make the traversal filter — the entire
 * point of this design — inexpressible.
 */
export const parentColumnFor = (module: EntryRecordType) =>
  `${module}_id` as "contact_id" | "account_id" | "deal_id";

export type FieldGroupEntry = {
  id: string;
  field_group_id: string;
  record_type: EntryRecordType;
  contact_id: string | null;
  account_id: string | null;
  deal_id: string | null;
  position: number;
  created_at?: string;
  updated_at?: string;
};

export type FieldGroupEntryValue = {
  id: string;
  entry_id: string;
  /** Nullable — the FK is `ON DELETE SET NULL` so deleting a field definition never destroys stored values. */
  field_definition_id: string | null;
  field_key: string;
  field_type: FieldType;
  contact_id: string | null;
  account_id: string | null;
  deal_id: string | null;
  value_text: string | null;
  value_number: number | null;
  value_bool: boolean | null;
  value_date: string | null;
  value_datetime: string | null;
  /** Server-generated (`GENERATED ALWAYS AS … STORED`). Never write it. */
  match_key: string | null;
  created_at?: string;
  updated_at?: string;
};

/** One instance, collapsed to the key space the form/render layers already use. */
export type ResolvedEntry = {
  id: string;
  fieldGroupId: string;
  position: number;
  /** `field_definitions.id` → scalar, ready for `FieldControl` / `formatFieldValue`. */
  values: Record<string, unknown>;
  /**
   * `field_definitions.id` → the ids of that field's value rows.
   *
   * Always an array, even for single-valued fields, because a `listbox` stores
   * **one row per selected choice** (see `toValueRows`). An empty or absent
   * entry means no row exists yet.
   */
  valueRowIds: Record<string, string[]>;
};

/** The typed column a field's value lives in. Derived from `field_type` only. */
export type ValueColumn =
  | "value_text"
  | "value_number"
  | "value_bool"
  | "value_date"
  | "value_datetime";

export const valueColumnFor = (fieldType: FieldType): ValueColumn => {
  switch (fieldType) {
    case "number":
    case "money":
      return "value_number";
    case "checkbox":
      return "value_bool";
    case "date":
      return "value_date";
    case "datetime":
      return "value_datetime";
    default:
      // text · textarea · dropdown · radio · listbox · hidden
      return "value_text";
  }
};

type ValueColumns = Pick<
  FieldGroupEntryValue,
  "value_text" | "value_number" | "value_bool" | "value_date" | "value_datetime"
>;

const NO_VALUES: ValueColumns = {
  value_text: null,
  value_number: null,
  value_bool: null,
  value_date: null,
  value_datetime: null,
};

/**
 * Splits an already-coerced value into a row patch.
 *
 * Every unused `value_*` column is explicitly `null`, so changing a field's type
 * can never leave a stale sibling populated and make the read ambiguous. The DB
 * enforces this too — `ck_fgev_exactly_one_value` requires exactly one non-null,
 * so a blank value has **no row at all** rather than a row full of nulls. Callers
 * must delete the row instead of writing a blank one.
 */
export const toValueColumns = (
  fieldType: FieldType,
  coerced: unknown,
): ValueColumns => {
  const column = valueColumnFor(fieldType);

  if (column === "value_number") {
    const n = typeof coerced === "number" ? coerced : Number(coerced);
    return Number.isFinite(n) ? { ...NO_VALUES, value_number: n } : { ...NO_VALUES };
  }

  if (column === "value_bool") {
    return { ...NO_VALUES, value_bool: Boolean(coerced) };
  }

  if (column === "value_date") {
    return { ...NO_VALUES, value_date: coerced == null ? null : String(coerced) };
  }

  if (column === "value_datetime") {
    return { ...NO_VALUES, value_datetime: coerced == null ? null : String(coerced) };
  }

  // For `listbox` this receives ONE choice, not the array — see `toValueRows`.
  return { ...NO_VALUES, value_text: coerced == null ? null : String(coerced) };
};

/** True when a patch carries a value at all — the DB requires exactly one. */
const hasValue = (row: ValueColumns): boolean =>
  row.value_text !== null ||
  row.value_number !== null ||
  row.value_bool !== null ||
  row.value_date !== null ||
  row.value_datetime !== null;

/**
 * **Every value row for one field on one instance.** This is what write paths
 * should call — not `toValueColumns` directly.
 *
 * A `listbox` yields **one row per selected choice**; everything else yields
 * one row, or *zero* when the value is blank.
 *
 * Two database facts force this shape, and both are load-bearing:
 *
 * 1. `ck_fgev_exactly_one_value` requires exactly one non-null `value_*`, so a
 *    blank value has **no row at all** rather than a row full of nulls. That is
 *    what keeps "is set" honest and "hide empty" exact.
 * 2. The `(entry_id, field_key)` unique index is **partial** —
 *    `WHERE field_type <> 'listbox'` — so multiple rows per listbox field are
 *    not merely allowed, they are the intended design.
 *
 * Storing a listbox as one JSON row instead would satisfy the CHECK, but its
 * `match_key` would read `…|t|["a","b"]` and match no filter — silently making
 * every listbox in a repeatable group unqueryable, which is the one thing this
 * whole storage model exists to prevent.
 */
export const toValueRows = (
  fieldType: FieldType,
  coerced: unknown,
): ValueColumns[] => {
  if (fieldType === "listbox") {
    const choices = Array.isArray(coerced)
      ? coerced
      : coerced === null || coerced === undefined
        ? []
        : [coerced];

    return choices
      .filter((choice) => choice !== null && choice !== undefined && String(choice) !== "")
      .map((choice) => ({ ...NO_VALUES, value_text: String(choice) }));
  }

  const row = toValueColumns(fieldType, coerced);
  return hasValue(row) ? [row] : [];
};

/** Inverse of `toValueColumns` — the scalar a control or formatter expects. */
export const fromValueColumns = (
  fieldType: FieldType,
  row: Pick<FieldGroupEntryValue, keyof ValueColumns>,
): unknown => {
  switch (valueColumnFor(fieldType)) {
    case "value_number":
      return row.value_number;
    case "value_bool":
      return row.value_bool;
    case "value_date":
      return row.value_date;
    case "value_datetime":
      return row.value_datetime;
    default:
      break;
  }

  // A listbox row holds ONE choice; `fromValueRows` collects them.
  return row.value_text;
};

/**
 * Collect one field's value rows back into what a control expects.
 *
 * The inverse of `toValueRows`: a `listbox` becomes the array of its choices,
 * everything else the single scalar (or `null` when no row exists).
 */
export const fromValueRows = (
  fieldType: FieldType,
  rows: readonly Pick<FieldGroupEntryValue, keyof ValueColumns>[],
): unknown => {
  if (fieldType === "listbox") {
    return rows
      .map((row) => row.value_text)
      .filter((choice): choice is string => choice !== null);
  }
  return rows.length > 0 ? fromValueColumns(fieldType, rows[0]) : null;
};

/* ------------------------------------------------------------------ *
 * match_key — the single-leaf filter handle
 * ------------------------------------------------------------------ */

/**
 * **Why this exists at all.** The data service decomposes each traversal leaf
 * into its own independent `EXISTS` — two filters on one relation path are NOT
 * correlated (verified live). So
 * `{values.field_key = city, values.value_text = Austin}` does *not* mean "one
 * row that is a city and is Austin"; it matches a contact whose "Austin" is the
 * *site name* of a Denver location. Putting field identity and value in one column makes a
 * condition a single leaf, which is correct by construction.
 *
 * The column is `GENERATED ALWAYS AS … STORED` server-side, so it cannot drift.
 * These encoders are for the **query** side only — they must stay byte-identical
 * to the DB expression or a filter silently returns nothing rather than erroring.
 *
 * Format: `<field_definition_id>|<marker>|<encoded value>`.
 */

/** Prefix for every value of one field — the handle for `startswith` / range scans. */
export const matchKeyPrefix = (
  fieldDefinitionId: string,
  fieldType: FieldType,
): string => `${fieldDefinitionId}|${MARKER[valueColumnFor(fieldType)]}|`;

const MARKER: Record<ValueColumn, string> = {
  value_text: "t",
  value_number: "n",
  value_bool: "b",
  value_date: "d",
  value_datetime: "u",
};

const NUMBER_BIAS = 1_000_000_000_000n;
const MICRO = 1_000_000n;

/**
 * `(v + 1e12)` as exactly 13 integer digits, `.`, exactly 6 fraction digits.
 *
 * Fixed width and bias-shifted so the encoding is lexicographically ordered and
 * the sign never inverts it — that is what makes a single-leaf `between` work.
 * Domain: |v| < 1e12.
 *
 * **Done in `BigInt`, deliberately.** The obvious transcription of the DB
 * expression — `Math.round((v + 1e12) * 1e6)` — is wrong: the product reaches
 * ~1e18, far past `Number.MAX_SAFE_INTEGER` (~9e15), so it silently loses
 * precision. It encoded 2021 as `…2020.999936`, which matches no row and
 * returns an empty result rather than an error. Splitting the integer and
 * fraction with `toFixed(6)` and combining them exactly keeps every value in
 * range.
 */
export const encodeNumberForMatchKey = (value: number): string => {
  const fixed = value.toFixed(6);
  const negative = fixed.startsWith("-");
  const [integerPart, fractionPart] = (negative ? fixed.slice(1) : fixed).split(".");
  const sign = negative ? -1n : 1n;

  let whole = sign * BigInt(integerPart) + NUMBER_BIAS;
  let fraction = sign * BigInt(fractionPart);

  // A negative value borrows, so the fraction is always rendered non-negative.
  if (fraction < 0n) {
    whole -= 1n;
    fraction += MICRO;
  }

  return `${whole.toString().padStart(13, "0")}.${fraction.toString().padStart(6, "0")}`;
};

/** `YYYY-MM-DDT00:00:00.000000Z` — a calendar date, no instant attached. */
export const encodeDateForMatchKey = (value: string): string =>
  `${value.slice(0, 10)}T00:00:00.000000Z`;

/**
 * Biased epoch **microseconds**, 19 digits.
 *
 * Not ISO-8601 — `to_char` and `AT TIME ZONE` are `STABLE`, not `IMMUTABLE`, so
 * Postgres refuses them in a generated column; `extract(epoch …)` is the only
 * immutable route out of a `timestamptz`. It sidesteps the naive-UTC parsing
 * trap entirely, since no string formatting or zone guess is involved.
 *
 * **Limit:** JS is millisecond-precision, so a sub-millisecond datetime cannot
 * be reproduced here. The UI writes minute precision, so this is theoretical —
 * but do not store sub-ms datetimes in this table.
 */
export const encodeDateTimeForMatchKey = (value: Date): string =>
  String(value.getTime() * 1000 + 1e17).padStart(19, "0");

/**
 * The full `match_key` for a coerced value, or `null` when it cannot be encoded.
 *
 * `null` means "do not emit a filter" — never fall back to a looser predicate,
 * because a silently-wrong count is the failure this whole design avoids.
 */
export const encodeMatchKey = (
  fieldDefinitionId: string,
  fieldType: FieldType,
  coerced: unknown,
): string | null => {
  if (coerced === null || coerced === undefined || coerced === "") return null;

  const prefix = matchKeyPrefix(fieldDefinitionId, fieldType);

  switch (valueColumnFor(fieldType)) {
    case "value_number": {
      const n = typeof coerced === "number" ? coerced : Number(coerced);
      if (!Number.isFinite(n) || Math.abs(n) >= 1e12) return null;
      return prefix + encodeNumberForMatchKey(n);
    }
    case "value_bool":
      return prefix + (coerced ? "1" : "0");
    case "value_date":
      return prefix + encodeDateForMatchKey(String(coerced));
    case "value_datetime": {
      const date = coerced instanceof Date ? coerced : new Date(String(coerced));
      return Number.isNaN(date.getTime())
        ? null
        : prefix + encodeDateTimeForMatchKey(date);
    }
    default:
      // A `listbox` stores one row per choice, so a filter targets exactly one
      // choice and `eq` reads as "includes this choice". Handing an array here
      // would encode `["a","b"]`, which matches no row — refuse instead, so the
      // caller emits a verdict rather than a silently empty result.
      if (Array.isArray(coerced)) return null;
      return prefix + String(coerced);
  }
};

/* ------------------------------------------------------------------ *
 * Display helpers
 * ------------------------------------------------------------------ */

/** True when an instance holds no non-empty value at all. */
export const isEntryEmpty = (
  entry: ResolvedEntry,
  fieldIds: readonly string[],
  isEmpty: (value: unknown) => boolean,
): boolean => fieldIds.every((id) => isEmpty(entry.values[id]));

/**
 * "Austin Texas USA" — the first few non-empty values, for a collapsed card
 * header so a stack of instances can be scanned without reading every row.
 */
export const entrySummary = (
  entry: ResolvedEntry,
  fieldIds: readonly string[],
  format: (id: string, value: unknown) => string | null,
  max = 3,
): string => {
  const parts: string[] = [];
  for (const id of fieldIds) {
    if (parts.length >= max) break;
    const text = format(id, entry.values[id]);
    if (text) parts.push(text);
  }
  return parts.join(" ");
};
