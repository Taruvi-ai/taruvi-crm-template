import { isGroup } from "./criteria";
import { operatorArity, operatorLabel } from "./operators";
import type { FieldCatalog } from "./useFieldCatalog";
import {
  OBJECT_LABELS,
  type ConditionNode,
  type CriteriaNode,
  type SegmentModule,
} from "./types";

/**
 * Plain-language rendering of a segment criteria tree. Kept apart from the component
 * that draws it so both can be used from a table cell, a tooltip or a page body
 * without pulling in the visual tree.
 */

const formatValue = (
  condition: ConditionNode,
  label: (value: unknown) => string,
): string => {
  const arity = operatorArity(condition.operator);

  if (arity === "none") return "";

  if (arity === "two") {
    const pair = Array.isArray(condition.value) ? condition.value : [];
    return `${pair[0] == null ? "—" : label(pair[0])} and ${pair[1] == null ? "—" : label(pair[1])}`;
  }

  if (arity === "list") {
    const list = Array.isArray(condition.value) ? condition.value : [];
    return list.length > 0 ? list.map(label).join(", ") : "—";
  }

  if (typeof condition.value === "boolean") return condition.value ? "checked" : "not checked";

  // Reference fields store a row id; show the name behind it.
  const raw = label(condition.value);
  return raw.trim() === "" ? "—" : raw;
};

/** One condition as a sentence, e.g. `Category Name contains "Enterprise"`. */
export const describeCondition = (
  condition: ConditionNode,
  catalog: FieldCatalog,
  module: SegmentModule,
): string => {
  const definition = catalog.lookup(condition.object, condition.field);
  const label = definition?.label ?? condition.field ?? "(no field)";
  const comparison = operatorLabel(condition.operator, definition?.field_type);
  const value = formatValue(condition, (raw) => catalog.valueLabel(definition, raw));
  const predicate = value ? `${label} ${comparison} "${value}"` : `${label} ${comparison}`;

  /**
   * A repeatable field is a traversal as much as a cross-object condition is,
   * so it earns the same reading. Without this, a list row or tooltip renders
   * `City is "Austin"` — which reads as a fact about the contact rather than
   * about one of their locations, and is the same misreading that makes a
   * same-group And feel like it ought to work.
   */
  if (definition?.isRepeatable) {
    return `has at least one ${definition.instanceNoun.toLowerCase()} where ${predicate}`;
  }

  if (condition.object === module) return predicate;

  const object = OBJECT_LABELS[condition.object].toLowerCase();
  return condition.quantifier === "not_exists"
    ? `has no ${object} where ${predicate}`
    : `has at least one ${object} where ${predicate}`;
};

/** Whole tree on one line — for table cells and tooltips. */
export const summarizeCriteria = (
  node: CriteriaNode | null,
  catalog: FieldCatalog,
  module: SegmentModule,
): string => {
  if (!node) return "No conditions";

  if (!isGroup(node)) return describeCondition(node, catalog, module);

  if (node.conditions.length === 0) return "No conditions";

  return node.conditions
    .map((child) => {
      const text = summarizeCriteria(child, catalog, module);
      return isGroup(child) && child.conditions.length > 1 ? `(${text})` : text;
    })
    .join(node.op === "AND" ? " and " : " or ");
};
