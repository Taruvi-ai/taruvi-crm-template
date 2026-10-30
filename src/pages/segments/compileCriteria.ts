import type { CrudFilter, LogicalFilter } from "@refinedev/core";
import {
  FIELD_GROUP_ENTRY_VALUES,
  encodeMatchKey,
  matchKeyPrefix,
  valueColumnFor,
  type ValueColumn,
} from "../../utils/fieldEntries";
import { findRepeatableConflicts, isGroup } from "./criteria";
import { NEGATIVE_OPERATORS } from "./operators";
import type {
  ConditionNode,
  ConditionObject,
  CriteriaNode,
  GroupNode,
  SegmentField,
  SegmentModule,
  SegmentOperator,
} from "./types";

/**
 * Compiles a segment criteria tree into data-provider filters — **as far as the data
 * service can actually go today.**
 *
 * What it can do: any predicate on the segment's own module whose field is
 * `storage=column`, nested AND/OR to any depth, `exclusion_criteria` subtracted
 * by negating its tree through De Morgan, and — since 2026-08-24 — positive
 * predicates on **repeatable field-group** fields.
 *
 * What it cannot do, verified against the live app rather than assumed:
 *
 * 1. **`storage=jsonb` fields.** The data service rejects every JSON path form
 *    (`custom_fields.category_name`, `custom_fields->>category_name`,
 *    `custom_fields__category_name`) with "'custom_fields' is not a
 *    relationship". 152 of the 158 seeded fields are jsonb, including
 *    `category_name`.
 * 2. **Cross-object conditions.** `object != module` compiles to a correlated
 *    `EXISTS` / `NOT EXISTS`. Reverse-FK traversal covers the
 *    `exists` half, but `NOT EXISTS` needs the backend's `not` combinator, which
 *    Refine's `CrudFilter` union (`and` / `or` only) cannot express — and only
 *    `deals.primary_contact_id` would be traversed, never the second linkage
 *    path through `deal_contacts`.
 * 3. **Two conditions on the same repeatable group joined by AND**, any
 *    negation of a repeatable condition, and operands outside the encoding
 *    domain. See the repeatable section below.
 *
 * So this returns a **capability verdict**, never a silently-partial filter set.
 * Callers must render the `reason` instead of a number when `ok` is false —
 * a wrong count here would look exactly like a right one.
 *
 * ## Repeatable field groups — why one leaf, and why only one
 *
 * The data service decomposes **each traversal leaf into its own independent
 * `EXISTS`**, before the boolean tree is applied, at every nesting depth
 * Two filters on one relation path are therefore **not**
 * correlated. Reproduced live against the QA fixtures while this compiler was
 * written:
 *
 * ```
 * contacts?field_group_entry_values.field_key=location_city
 *         &field_group_entry_values.value_text=Austin           -> 3  WRONG
 * contacts?field_group_entry_values.match_key=<city-uuid>|t|Austin -> 2  right
 * ```
 *
 * The extra row is Nathaniel Boone, whose city is *Denver* and whose site name
 * is *Austin*: the two predicates landed on two different value rows. So a
 * repeatable condition must compile to **exactly one leaf**, on `match_key`,
 * which carries field identity and value in one comparable column.
 *
 * The values table denormalises `contact_id` / `account_id` / `deal_id`, so from
 * a contact segment the path is **one hop** — `field_group_entry_values.match_key`.
 *
 * The same decomposition is what makes two ANDed conditions on one group
 * irrecoverable: `E(A) ∧ E(B)` is not `E(A ∧ B)`, at any nesting depth. Proven
 * live — "City contains Austin AND Year opened < 2020" returns Aisha Bennett
 * through the data service (she has a 2022 Austin location *and* a 2018 Denver
 * one), while the
 * correlated SQL returns nobody. Hence a verdict rather than a number.
 */

export type CompileResult =
  | { ok: true; filters: CrudFilter[] }
  | { ok: false; reason: string };

export type FieldLookup = (
  object: ConditionObject,
  fieldKey: string,
) => SegmentField | undefined;

class Unsupported extends Error {}

const POSITIVE: Record<SegmentOperator, LogicalFilter["operator"]> = {
  eq: "eq",
  neq: "ne",
  // The data service treats `contains` / `startswith` as case-insensitive ILIKE,
  // which is what the segment semantics want.
  contains: "contains",
  not_contains: "ncontains",
  starts_with: "startswith",
  is_set: "nnull",
  is_not_set: "null",
  gt: "gt",
  lt: "lt",
  between: "between",
  in: "in",
};

const NEGATED: Record<SegmentOperator, LogicalFilter["operator"]> = {
  eq: "ne",
  neq: "eq",
  contains: "ncontains",
  not_contains: "contains",
  starts_with: "nstartswith",
  is_set: "null",
  is_not_set: "nnull",
  gt: "lte",
  lt: "gte",
  between: "nbetween",
  in: "nin",
};

/** Operators whose plain (un-negated) reading is itself a negative. */
const NEGATIVE_BY_NATURE = new Set<SegmentOperator>(["neq", "not_contains"]);

const coerceScalar = (field: SegmentField, value: unknown): unknown => {
  switch (field.field_type) {
    case "checkbox":
      return value === true || value === "true";
    case "number":
    case "money": {
      const asNumber = Number(value);
      return Number.isFinite(asNumber) ? asNumber : value;
    }
    default:
      return value;
  }
};

const coerceValue = (
  field: SegmentField,
  operator: SegmentOperator,
  value: unknown,
): unknown => {
  if (operator === "between") {
    const pair = Array.isArray(value) ? value : [];
    return [coerceScalar(field, pair[0]), coerceScalar(field, pair[1])];
  }

  if (operator === "in") {
    const list = Array.isArray(value) ? value : [value];
    return list.map((entry) => coerceScalar(field, entry));
  }

  return coerceScalar(field, value);
};

/* ------------------------------------------------------------------ *
 * Repeatable field groups
 * ------------------------------------------------------------------ */

/**
 * The single leaf every repeatable condition compiles to.
 *
 * One hop from `contacts`, because `field_group_entry_values` carries a real,
 * declared `contact_id` FK. The reverse-relationship name is the
 * child table name, which is why it is built from the `fieldEntries` constant
 * rather than spelled here — a backend rename stays a one-file edit.
 */
const MATCH_KEY_FIELD = `${FIELD_GROUP_ENTRY_VALUES}.match_key`;

/**
 * Fixed-width floor and ceiling per encoding.
 *
 * Every encoded value under a given marker has the same width, so these bracket
 * the whole domain, and the 36-char UUID in the prefix confines the range to one
 * field. Checked in Postgres under the database's `en_US.UTF-8` collation: a
 * sibling field's `match_key` does not fall inside another field's range.
 */
const RANGE_FLOOR: Partial<Record<ValueColumn, string>> = {
  value_number: "0000000000000.000000",
  value_date: "0000-01-01T00:00:00.000000Z",
  value_datetime: "0".repeat(19),
};

const RANGE_CEILING: Partial<Record<ValueColumn, string>> = {
  value_number: "9999999999999.999999",
  value_date: "9999-12-31T00:00:00.000000Z",
  value_datetime: "9".repeat(19),
};

/** Fixed-width decimal-string arithmetic, in `BigInt` so nothing loses digits. */
const stepFixedInteger = (digits: string, delta: bigint): string | null => {
  if (!/^\d+$/.test(digits)) return null;
  const next = BigInt(digits) + delta;
  if (next < 0n) return null;
  const text = next.toString();
  return text.length > digits.length ? null : text.padStart(digits.length, "0");
};

/**
 * The neighbouring encoded value — what turns a strict `gt` / `lt` into the
 * inclusive `between` that a single leaf can express.
 *
 * Every encoding is fixed width and order-preserving, so "the next encodable
 * value" is exact: nothing sorts between `v` and `step(v, +1)`. The residual
 * imprecision is the encoding's own quantum (1e-6 for numbers, one day for
 * dates, one microsecond for datetimes) — a stored value that rounds to the same
 * key as the operand counts as equal to it, which is a property of `match_key`
 * itself and not of this range.
 */
const stepEncoded = (
  column: ValueColumn,
  encoded: string,
  delta: bigint,
): string | null => {
  if (column === "value_number") {
    const [whole, fraction] = encoded.split(".");
    if (whole === undefined || fraction === undefined) return null;
    const stepped = stepFixedInteger(whole + fraction, delta);
    if (stepped === null) return null;
    return `${stepped.slice(0, whole.length)}.${stepped.slice(whole.length)}`;
  }

  if (column === "value_datetime") return stepFixedInteger(encoded, delta);

  if (column === "value_date") {
    // `YYYY-MM-DDT00:00:00.000000Z` — every value for one calendar day encodes
    // identically, so the neighbouring encoded value is the neighbouring day.
    // Built through `Date.UTC` so no local-zone guess can shift the day.
    const day = new Date(`${encoded.slice(0, 10)}T00:00:00.000Z`);
    if (Number.isNaN(day.getTime())) return null;
    day.setUTCDate(day.getUTCDate() + Number(delta));
    if (Number.isNaN(day.getTime())) return null;
    return `${day.toISOString().slice(0, 10)}T00:00:00.000000Z`;
  }

  return null;
};

/**
 * `contains` is the one operator with no exact form inside Refine's operator
 * union.
 *
 * `{operator: "contains", value: prefix + text}` generates
 * `ILIKE '%<prefix><text>%'` — and because `match_key` *is* `prefix || value`,
 * that only matches values which **start** with `text`. It is `starts_with`
 * wearing the `contains` label: narrower than what was asked, and silent about
 * it, which is the exact class of bug this file exists to refuse.
 *
 * `ilike` takes a raw pattern, so `prefix || '%' || text || '%'` says precisely
 * "this field's value contains text", stays confined to this field by the UUID
 * prefix, and is served by the GIN trgm index on `match_key`. It is a real
 * Taruvi operator — `@taruvi/refine-providers` maps it in `REFINE_OPERATOR_MAP`,
 * and it was verified live against the QA fixtures, including that a backslash
 * suppresses a `_` wildcard — but it is absent from `@refinedev/core`'s
 * `CrudOperators` union, so the leaf is built through one narrow cast here
 * rather than by widening every filter type in the file.
 *
 * **Hazard to re-check on any provider upgrade.** If a future release drops
 * `ilike`, `crudFilterToBackendNodeOrNull` logs a warning and returns `null`,
 * and the leaf is then *silently dropped* — the query returns a superset with
 * `200 OK`. Same failure mode as `not`. The `contains` assertion in
 * `compileCriteria.test.ts` is the tripwire.
 */
const ilikeLeaf = (pattern: string): LogicalFilter =>
  ({
    field: MATCH_KEY_FIELD,
    operator: "ilike",
    value: pattern,
  }) as unknown as LogicalFilter;

/** `%`, `_` and `\` are wildcards in an ILIKE pattern; a typed one is a literal. */
const escapeLikePattern = (text: string): string =>
  text.replace(/[\\%_]/g, (character) => `\\${character}`);

const describeOperand = (raw: unknown): string =>
  raw === null || raw === undefined || raw === "" ? "an empty value" : `"${String(raw)}"`;

/**
 * Compiles one condition on a repeatable-group field to exactly one `match_key`
 * leaf, or throws a verdict.
 *
 * Reached **before** the `storage !== "column"` refusal: a repeatable field is
 * neither `column` nor addressable as `jsonb` — its values live in
 * `field_group_entry_values`, and `field_definitions.storage` is not read for it
 * at all.
 */
const compileRepeatableCondition = (
  condition: ConditionNode,
  definition: SegmentField,
  negate: boolean,
): CrudFilter => {
  const group = definition.groupLabel;
  const noun = definition.instanceNoun.toLowerCase();

  /**
   * The existing negation machinery is actively wrong on a traversal, so it is
   * intercepted before it can run. `NEGATED` turns `eq` into `ne`, which asks
   * for *an instance that is not Austin* — a contact with an Austin **and** a
   * Denver location passes a filter they wrote as "has no Austin location". Opposite answer,
   * same-looking number. The honest form is `NOT EXISTS`, which the wire format
   * cannot carry.
   */
  if (negate) {
    throw new Unsupported(
      `"${definition.label}" repeats per ${noun}, so excluding it means "has no ${noun} where ${definition.label} matches" — a NOT EXISTS that Refine's filter format (and / or only) cannot send. Move this condition into the include rules instead.`,
    );
  }

  if (NEGATIVE_OPERATORS.has(condition.operator)) {
    throw new Unsupported(
      `"${definition.label}" repeats per ${noun}, so a negative comparison matches a contact who has some other ${noun} that differs — not one who has no matching ${noun}. Use a positive comparison on ${group}.`,
    );
  }

  const column = valueColumnFor(definition.field_type);
  const prefix = matchKeyPrefix(definition.id, definition.field_type);
  const isText = column === "value_text";

  /** Encodes one operand, or refuses. Never falls back to a looser predicate. */
  const encode = (raw: unknown): string => {
    const key = encodeMatchKey(
      definition.id,
      definition.field_type,
      coerceScalar(definition, raw),
    );

    if (key === null) {
      throw new Unsupported(
        `"${definition.label}" repeats per ${noun} and is matched through a fixed-width encoding that ${describeOperand(raw)} falls outside of (numbers must satisfy |v| < 1e12). Enter a value inside that range.`,
      );
    }

    return key;
  };

  const rangeLeaf = (low: string, high: string): LogicalFilter => ({
    field: MATCH_KEY_FIELD,
    operator: "between",
    value: [low, high],
  });

  const bound = (edge: "floor" | "ceiling"): string => {
    const value = (edge === "floor" ? RANGE_FLOOR : RANGE_CEILING)[column];
    if (value === undefined) {
      throw new Unsupported(
        `"${definition.label}" repeats per ${noun} and its values are not ordered, so a range comparison has no meaning here. Use "is", "is one of" or "contains".`,
      );
    }
    return prefix + value;
  };

  const neighbour = (key: string, delta: bigint): string => {
    const stepped = stepEncoded(column, key.slice(prefix.length), delta);
    if (stepped === null) {
      throw new Unsupported(
        `"${definition.label}" repeats per ${noun} and this comparison falls off the end of its encodable range. Choose a value further inside it.`,
      );
    }
    return prefix + stepped;
  };

  switch (condition.operator) {
    /**
     * The DB CHECK (`ck_fgev_exactly_one_value`) guarantees a blank value has
     * **no row at all**, so "any row for this field exists" is exactly "is set".
     * The null-inclusive `or` wrapper the column path adds would append a branch
     * that can never fire.
     */
    case "is_set":
      return { field: MATCH_KEY_FIELD, operator: "startswith", value: prefix };

    case "eq":
      return { field: MATCH_KEY_FIELD, operator: "eq", value: encode(condition.value) };

    case "in": {
      const list = Array.isArray(condition.value) ? condition.value : [condition.value];
      if (list.length === 0) {
        throw new Unsupported(
          `"${definition.label}" has no values to match against. Add at least one.`,
        );
      }
      return { field: MATCH_KEY_FIELD, operator: "in", value: list.map(encode) };
    }

    case "contains":
    case "starts_with": {
      if (!isText) {
        throw new Unsupported(
          `"${definition.label}" repeats per ${noun} and its values are matched whole, not as text. Use "is", "is one of" or a range comparison.`,
        );
      }

      const text = escapeLikePattern(String(condition.value ?? ""));

      if (text === "") {
        throw new Unsupported(
          `"${definition.label}" has no text to match against. Enter a value.`,
        );
      }

      return ilikeLeaf(
        condition.operator === "contains" ? `${prefix}%${text}%` : `${prefix}${text}%`,
      );
    }

    /**
     * A strict inequality becomes the inclusive `between` a single leaf can
     * express, by stepping to the neighbouring encodable value. This is exactly
     * why the encoding is bias-shifted and fixed width: it is lexicographically
     * ordered, so a text range over `match_key` *is* a numeric or chronological
     * range over the value.
     */
    case "gt":
      return rangeLeaf(neighbour(encode(condition.value), 1n), bound("ceiling"));

    case "lt":
      return rangeLeaf(bound("floor"), neighbour(encode(condition.value), -1n));

    case "between": {
      const pair = Array.isArray(condition.value) ? condition.value : [];

      if (pair.length < 2) {
        throw new Unsupported(
          `"${definition.label}" needs both ends of the range. Enter a start and an end.`,
        );
      }

      bound("floor"); // Refuses an unordered type before either end is encoded.
      return rangeLeaf(encode(pair[0]), encode(pair[1]));
    }

    default:
      throw new Unsupported(
        `"${definition.label}" repeats per ${noun} and does not support this comparison from the segment builder.`,
      );
  }
};

/* ------------------------------------------------------------------ *
 * Column fields
 * ------------------------------------------------------------------ */

const compileCondition = (
  condition: ConditionNode,
  module: SegmentModule,
  lookup: FieldLookup,
  negate: boolean,
): CrudFilter => {
  if (condition.object !== module) {
    throw new Unsupported(
      `Conditions that reach into ${condition.object} records compile to a correlated EXISTS / NOT EXISTS subquery, which only the server-side compiler can run.`,
    );
  }

  const definition = lookup(condition.object, condition.field);

  if (!definition) {
    throw new Unsupported(
      `"${condition.field}" is not a ${condition.object} field.`,
    );
  }

  // Deliberately ahead of the storage check: a repeatable field's values do not
  // live in `custom_fields` at all, so the jsonb refusal below would be both
  // wrong about where they are and needlessly final.
  if (definition.isRepeatable) {
    return compileRepeatableCondition(condition, definition, negate);
  }

  if (definition.storage !== "column") {
    throw new Unsupported(
      `"${definition.label}" is a custom field stored in ${condition.object}.custom_fields; the data service cannot filter on JSON keys yet.`,
    );
  }

  const field = definition.column_name ?? definition.field_key;
  const operator = negate ? NEGATED[condition.operator] : POSITIVE[condition.operator];

  if (!operator) {
    throw new Unsupported(`Unknown operator "${condition.operator}".`);
  }

  const isNullCheck = operator === "null" || operator === "nnull";

  const leaf: LogicalFilter = {
    field,
    operator,
    value: isNullCheck ? true : coerceValue(definition, condition.operator, condition.value),
  };

  if (isNullCheck) return leaf;

  /**
   * SQL three-valued logic: `state <> 'OH'` is NULL — not true — for a contact
   * with no state, so a negative predicate would silently drop every row whose
   * field is empty. A user reading "state is not OH" expects those rows in. Any
   * negative reading therefore also accepts NULL.
   */
  const nullInclusive = negate || NEGATIVE_BY_NATURE.has(condition.operator);

  if (!nullInclusive) return leaf;

  return {
    operator: "or",
    value: [leaf, { field, operator: "null", value: true }],
  };
};

const compileNode = (
  node: CriteriaNode,
  module: SegmentModule,
  lookup: FieldLookup,
  negate: boolean,
): CrudFilter | null => {
  if (!isGroup(node)) return compileCondition(node, module, lookup, negate);

  const children = node.conditions
    .map((child) => compileNode(child, module, lookup, negate))
    .filter((child): child is CrudFilter => child !== null);

  if (children.length === 0) return null;
  if (children.length === 1) return children[0];

  // De Morgan: negating a group flips its join as well as its leaves.
  const op = negate ? (node.op === "AND" ? "or" : "and") : node.op === "AND" ? "and" : "or";

  return { operator: op, value: children as LogicalFilter[] };
};

/**
 * Compiles `filter_criteria` AND NOT(`exclusion_criteria`) for one segment.
 * An empty tree compiles to no filters — which is the literal reading: a
 * segment with no conditions selects every record in the module.
 */
export const compileSegmentCriteria = ({
  module,
  filterCriteria,
  exclusionCriteria,
  lookup,
}: {
  module: SegmentModule;
  filterCriteria: GroupNode | null;
  exclusionCriteria: GroupNode | null;
  lookup: FieldLookup;
}): CompileResult => {
  try {
    const filters: CrudFilter[] = [];

    if (filterCriteria) {
      /**
       * A pre-pass, and shared with `validateCriteria` so the Save-time block
       * and this backstop can never disagree — two implementations of the same
       * rule would eventually differ, which is the very mismatch being guarded
       * against. It cannot live inside `compileNode`, because the conflict is a
       * property of a *pair* of conditions and their nearest common ancestor,
       * which no single leaf can see.
       *
       * Only `filter_criteria` needs it: every repeatable condition inside
       * `exclusion_criteria` is negated, and negation is refused outright.
       */
      const [conflict] = findRepeatableConflicts(filterCriteria, module, lookup);

      if (conflict) {
        const one = conflict.instanceNoun.toLowerCase();
        throw new Unsupported(
          `Two conditions on ${conflict.groupLabel} joined by And ask for one ${one} that satisfies both, but the data service tests each condition against a separate ${one} — so the count would include contacts who satisfy them on different ${one}s. Use Or, or keep one condition on ${conflict.groupLabel}.`,
        );
      }

      const compiled = compileNode(filterCriteria, module, lookup, false);
      if (compiled) filters.push(compiled);
    }

    if (exclusionCriteria) {
      const compiled = compileNode(exclusionCriteria, module, lookup, true);
      if (compiled) filters.push(compiled);
    }

    return { ok: true, filters };
  } catch (error) {
    if (error instanceof Unsupported) {
      return { ok: false, reason: error.message };
    }
    throw error;
  }
};
