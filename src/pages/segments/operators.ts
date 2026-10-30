import { referenceSourceOf } from "./references";
import type { FieldType, SegmentField, SegmentOperator } from "./types";

/**
 * The operator vocabulary is fixed — eleven operators, no
 * more. What varies is which of them make sense for a given `field_type`, and
 * how many value inputs each one needs.
 */

export const ALL_OPERATORS: SegmentOperator[] = [
  "eq",
  "neq",
  "contains",
  "not_contains",
  "starts_with",
  "is_set",
  "is_not_set",
  "gt",
  "lt",
  "between",
  "in",
];

/** How many value inputs the operator takes. */
export type ValueArity = "none" | "one" | "two" | "list";

export const operatorArity = (operator: SegmentOperator): ValueArity => {
  switch (operator) {
    case "is_set":
    case "is_not_set":
      return "none";
    case "between":
      return "two";
    case "in":
      return "list";
    default:
      return "one";
  }
};

const TEXTUAL: SegmentOperator[] = [
  "eq",
  "neq",
  "contains",
  "not_contains",
  "starts_with",
  "in",
  "is_set",
  "is_not_set",
];

/**
 * `contains` stays available on dropdowns on purpose: a common real-world
 * segment is `Category Name` **contains** "Enterprise", and Category Name is
 * seeded as a dropdown. Dropping `contains` for choice fields
 * would make that segment unbuildable.
 */
const CHOICE: SegmentOperator[] = [
  "eq",
  "neq",
  "contains",
  "not_contains",
  "in",
  "is_set",
  "is_not_set",
];

/**
 * A reference field (deal status, industry, owner, …) stores a row id, so text
 * matching has nothing to match against — "contains 'Won'" on a uuid column
 * would always be empty. Only whole-value comparisons are offered.
 */
const REFERENCE: SegmentOperator[] = ["eq", "neq", "in", "is_set", "is_not_set"];

const NUMERIC: SegmentOperator[] = [
  "eq",
  "neq",
  "gt",
  "lt",
  "between",
  "in",
  "is_set",
  "is_not_set",
];

const TEMPORAL: SegmentOperator[] = [
  "eq",
  "neq",
  "gt",
  "lt",
  "between",
  "is_set",
  "is_not_set",
];

const BOOLEAN: SegmentOperator[] = ["eq", "neq", "is_set", "is_not_set"];

export const operatorsForFieldType = (
  fieldType: FieldType | undefined,
): SegmentOperator[] => {
  switch (fieldType) {
    case "dropdown":
    case "listbox":
    case "radio":
      return CHOICE;
    case "number":
    case "money":
      return NUMERIC;
    case "date":
    case "datetime":
      return TEMPORAL;
    case "checkbox":
      return BOOLEAN;
    case "text":
    case "textarea":
    case "hidden":
      return TEXTUAL;
    default:
      // No field picked yet — offer the full set so the control is never empty.
      return ALL_OPERATORS;
  }
};

/**
 * The operators whose plain reading is a negative.
 *
 * On a **repeatable** field every condition is a traversal — "has at least one
 * location where…". Negating inside that reads *"has an instance that is not
 * Austin"*, so a contact with an Austin **and** a Denver location passes a
 * filter the user wrote as "has no Austin location". The honest form is `NOT EXISTS`, which
 * Refine's `CrudFilter` union (`and` / `or` only) cannot send — so these are
 * removed from the menu rather than offered and then refused at compile time.
 */
export const NEGATIVE_OPERATORS = new Set<SegmentOperator>([
  "neq",
  "not_contains",
  "is_not_set",
]);

/**
 * The operators a specific field offers — `operatorsForFieldType` narrowed by
 * what the field references and by the field's group. Prefer this over `operatorsForFieldType` everywhere a real
 * definition is in hand; the raw form stays for the no-field-picked-yet case.
 */
export const operatorsForField = (
  definition:
    | Pick<SegmentField, "field_type" | "isRepeatable" | "storage" | "column_name">
    | undefined,
): SegmentOperator[] => {
  const base = referenceSourceOf(definition)
    ? REFERENCE
    : operatorsForFieldType(definition?.field_type);
  if (!definition?.isRepeatable) return base;
  return base.filter((operator) => !NEGATIVE_OPERATORS.has(operator));
};

/**
 * Operator wording follows the object it reads: "is after" beats "is greater
 * than" on a date, which is the phrasing the system being replaced uses too.
 */
export const operatorLabel = (
  operator: SegmentOperator,
  fieldType?: FieldType,
): string => {
  const temporal = fieldType === "date" || fieldType === "datetime";

  switch (operator) {
    case "eq":
      return temporal ? "is on" : "is";
    case "neq":
      return temporal ? "is not on" : "is not";
    case "contains":
      return "contains";
    case "not_contains":
      return "does not contain";
    case "starts_with":
      return "starts with";
    case "is_set":
      return "is set";
    case "is_not_set":
      return "is not set";
    case "gt":
      return temporal ? "is after" : "is greater than";
    case "lt":
      return temporal ? "is before" : "is less than";
    case "between":
      return "is between";
    case "in":
      return "is one of";
    default:
      return operator;
  }
};
