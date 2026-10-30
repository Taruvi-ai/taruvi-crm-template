import { operatorArity, operatorsForField } from "./operators";
import type {
  ConditionNode,
  ConditionObject,
  CriteriaNode,
  GroupNode,
  LogicalOp,
  SegmentField,
  SegmentModule,
} from "./types";

/** How the tree resolves a `field_key` to its definition and group facts. */
export type CriteriaLookup = (
  object: ConditionObject,
  fieldKey: string,
) => SegmentField | undefined;

/**
 * Immutable helpers over the segment criteria tree.
 *
 * The tree has no ids, so a node is addressed by its **path**: an array of
 * indices into successive `conditions` arrays. `[]` is the root group,
 * `[1, 0]` is the first child of the second child of the root.
 */

export type CriteriaPath = number[];

export const pathKey = (path: CriteriaPath): string =>
  path.length === 0 ? "root" : path.join("-");

export const isGroup = (node: CriteriaNode): node is GroupNode =>
  node !== null && typeof node === "object" && Array.isArray((node as GroupNode).conditions);

export const isCondition = (node: CriteriaNode): node is ConditionNode =>
  !isGroup(node);

export const emptyGroup = (op: LogicalOp = "AND"): GroupNode => ({
  op,
  conditions: [],
});

export const newCondition = (
  module: SegmentModule,
  object: ConditionObject = module,
): ConditionNode => ({
  object,
  field: "",
  operator: "eq",
  value: "",
  ...(object !== module ? { quantifier: "exists" as const } : {}),
});

export const newGroup = (module: SegmentModule, op: LogicalOp = "OR"): GroupNode => ({
  op,
  conditions: [newCondition(module)],
});

/**
 * Reads whatever is in the jsonb column into a guaranteed-valid root group.
 *
 * Tolerant on purpose: the column is `jsonb` with no DB-side shape check, and a
 * segment could have been written by an import or by the future server-side
 * compiler. Anything unrecognisable degrades to an empty group rather than
 * throwing inside a render.
 */
export const parseCriteria = (raw: unknown): GroupNode => {
  if (!raw || typeof raw !== "object") return emptyGroup();

  const node = raw as Partial<GroupNode> & Partial<ConditionNode>;

  if (Array.isArray(node.conditions)) {
    return {
      op: node.op === "OR" ? "OR" : "AND",
      conditions: node.conditions
        .filter((child): child is CriteriaNode => !!child && typeof child === "object")
        .map((child) => (isGroup(child) ? parseCriteria(child) : (child as ConditionNode))),
    };
  }

  // A bare condition at the root — wrap it so the editor always has a group.
  if (typeof node.field === "string" && typeof node.operator === "string") {
    return { op: "AND", conditions: [raw as ConditionNode] };
  }

  return emptyGroup();
};

export const countConditions = (node: CriteriaNode): number =>
  isGroup(node)
    ? node.conditions.reduce((sum, child) => sum + countConditions(child), 0)
    : 1;

export const getNode = (
  root: CriteriaNode,
  path: CriteriaPath,
): CriteriaNode | undefined => {
  let current: CriteriaNode | undefined = root;

  for (const index of path) {
    if (!current || !isGroup(current)) return undefined;
    current = current.conditions[index];
  }

  return current;
};

/** Returns a new tree with the node at `path` replaced by `updater`'s result. */
export const updateNodeAt = (
  root: GroupNode,
  path: CriteriaPath,
  updater: (node: CriteriaNode) => CriteriaNode,
): GroupNode => {
  if (path.length === 0) return updater(root) as GroupNode;

  const [index, ...rest] = path;
  const child = root.conditions[index];
  if (!child) return root;

  const nextChild =
    rest.length === 0
      ? updater(child)
      : isGroup(child)
        ? updateNodeAt(child, rest, updater)
        : child;

  const conditions = [...root.conditions];
  conditions[index] = nextChild;

  return { ...root, conditions };
};

export const removeNodeAt = (root: GroupNode, path: CriteriaPath): GroupNode => {
  if (path.length === 0) return emptyGroup(root.op);

  const parentPath = path.slice(0, -1);
  const index = path[path.length - 1];

  return updateNodeAt(root, parentPath, (parent) => {
    if (!isGroup(parent)) return parent;
    return {
      ...parent,
      conditions: parent.conditions.filter((_, i) => i !== index),
    };
  });
};

/** Appends a node to the group at `groupPath`. */
export const appendToGroup = (
  root: GroupNode,
  groupPath: CriteriaPath,
  node: CriteriaNode,
): GroupNode =>
  updateNodeAt(root, groupPath, (group) => {
    if (!isGroup(group)) return group;
    return { ...group, conditions: [...group.conditions, node] };
  });

export const setGroupOp = (
  root: GroupNode,
  groupPath: CriteriaPath,
  op: LogicalOp,
): GroupNode =>
  updateNodeAt(root, groupPath, (group) => (isGroup(group) ? { ...group, op } : group));

/**
 * Applies an edit to a condition, keeping the node internally consistent:
 * a quantifier exists exactly when the condition reaches outside the segment's
 * own module, and `value` is dropped for the value-less operators.
 */
export const patchCondition = (
  condition: ConditionNode,
  patch: Partial<ConditionNode>,
  module: SegmentModule,
): ConditionNode => {
  const next: ConditionNode = { ...condition, ...patch };

  if (next.object === module) {
    delete next.quantifier;
  } else if (!next.quantifier) {
    next.quantifier = "exists";
  }

  if (operatorArity(next.operator) === "none") {
    delete next.value;
  }

  return next;
};

/** Strips empty groups; returns `null` when nothing is left to store. */
export const normalizeCriteria = (root: GroupNode): GroupNode | null => {
  const prune = (group: GroupNode): GroupNode => ({
    op: group.op,
    conditions: group.conditions
      .map((child) => (isGroup(child) ? prune(child) : child))
      .filter((child) => !isGroup(child) || child.conditions.length > 0),
  });

  const pruned = prune(root);
  return pruned.conditions.length > 0 ? pruned : null;
};

/**
 * Two conditions on the same repeatable group whose nearest common ancestor is
 * an `AND` group.
 *
 * `path` is that ancestor — the group whose join is the problem, and the one
 * control a user can actually change.
 */
export type RepeatableConflict = {
  path: CriteriaPath;
  /** `field_groups.id` — what makes the two conditions "the same group". */
  groupId: string;
  /** "Locations". */
  groupLabel: string;
  /** "Location". */
  instanceNoun: string;
};

/**
 * Finds every same-repeatable-group AND conflict in a tree.
 *
 * **Why this is a real constraint and not a fussy one.** The data service
 * decomposes each traversal leaf into its own independent `EXISTS`,
 * so two conditions on one repeatable group ask "has an instance
 * matching A" *and separately* "has an instance matching B" — never "has one
 * instance matching both". `E(A) ∧ E(B) ≠ E(A ∧ B)`, and no amount of nesting
 * recovers it, because the split happens before the boolean tree is applied.
 *
 * **It is only a problem under AND.** `E(A) ∨ E(B)` *is* `E(A ∨ B)`, so the
 * same two conditions joined by Or are exactly correct and must be allowed.
 * Detection is therefore structural: a group id is in conflict only when it
 * appears in two different children of an `AND` group — which is precisely the
 * statement that the two occurrences' nearest common ancestor is that `AND`.
 * Two occurrences inside one child are handled by the recursion, at whatever
 * deeper node actually joins them.
 *
 * Shared by `validateCriteria` (blocks Save, with a fix) and
 * `compileSegmentCriteria` (the backstop for segments saved before this check
 * existed), so the two can never disagree about what is expressible.
 */
export const findRepeatableConflicts = (
  root: CriteriaNode,
  module: SegmentModule,
  lookup: CriteriaLookup,
): RepeatableConflict[] => {
  const conflicts: RepeatableConflict[] = [];

  type GroupFacts = Pick<RepeatableConflict, "groupId" | "groupLabel" | "instanceNoun">;

  /** The repeatable groups this subtree touches, keyed by `field_groups.id`. */
  const walk = (node: CriteriaNode, path: CriteriaPath): Map<string, GroupFacts> => {
    if (!isGroup(node)) {
      // A cross-object condition is refused by the compiler for its own reason;
      // counting it here would stack a second, more confusing message on it.
      if (node.object !== module || !node.field) return new Map();

      const definition = lookup(node.object, node.field);
      if (!definition?.isRepeatable || !definition.groupId) return new Map();

      return new Map([
        [
          definition.groupId,
          {
            groupId: definition.groupId,
            groupLabel: definition.groupLabel,
            instanceNoun: definition.instanceNoun,
          },
        ],
      ]);
    }

    const perChild = node.conditions.map((child, index) => walk(child, [...path, index]));
    const touched = new Map<string, GroupFacts>();
    const reported = new Set<string>();

    for (const child of perChild) {
      for (const [groupId, facts] of child) {
        if (node.op === "AND" && touched.has(groupId) && !reported.has(groupId)) {
          reported.add(groupId);
          conflicts.push({ path, ...facts });
        }
        touched.set(groupId, facts);
      }
    }

    return touched;
  };

  walk(root, []);

  return conflicts;
};

export type CriteriaIssue = {
  path: CriteriaPath;
  /** Which control on the row the message belongs to. */
  target: "field" | "operator" | "value" | "quantifier" | "group";
  message: string;
};

const isBlank = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "");

/**
 * Validates the tree against the field catalogue. Runs on every render (it is
 * cheap and tree-local) so the form can both block submit and mark the exact
 * control that needs attention.
 */
export const validateCriteria = (
  root: GroupNode,
  module: SegmentModule,
  lookup: CriteriaLookup,
): CriteriaIssue[] => {
  const issues: CriteriaIssue[] = [];

  /**
   * Reported against the offending `AND` group rather than against either
   * condition, because the group's join is the control that fixes it — and
   * blaming one of two equally valid conditions would send the user to the
   * wrong row. `compileSegmentCriteria` refuses the same shape, so a segment
   * saved before this check existed still shows a verdict instead of a number.
   */
  for (const conflict of findRepeatableConflicts(root, module, lookup)) {
    const one = conflict.instanceNoun.toLowerCase();
    issues.push({
      path: conflict.path,
      target: "group",
      message: `Two conditions on ${conflict.groupLabel} joined by And would match contacts who satisfy them on different ${one}s, not on one ${one}. Switch this group to Or, or keep a single ${conflict.groupLabel} condition.`,
    });
  }

  const walk = (node: CriteriaNode, path: CriteriaPath) => {
    if (isGroup(node)) {
      if (path.length > 0 && node.conditions.length === 0) {
        issues.push({
          path,
          target: "group",
          message: "This condition group is empty. Add a condition or remove the group.",
        });
      }
      node.conditions.forEach((child, index) => walk(child, [...path, index]));
      return;
    }

    const definition = node.field ? lookup(node.object, node.field) : undefined;

    if (!node.field) {
      issues.push({ path, target: "field", message: "Choose a field." });
    } else if (!definition) {
      issues.push({
        path,
        target: "field",
        message: `"${node.field}" is not a ${node.object} field. Choose another field.`,
      });
    }

    if (node.object !== module && !node.quantifier) {
      issues.push({
        path,
        target: "quantifier",
        message: "Choose whether the related record must exist or must not exist.",
      });
    }

    const allowed = operatorsForField(definition);
    if (definition && !allowed.includes(node.operator)) {
      issues.push({
        path,
        target: "operator",
        message: `"${definition.label}" does not support this comparison. Choose another one.`,
      });
    }

    const arity = operatorArity(node.operator);

    if (arity === "one" && isBlank(node.value)) {
      issues.push({ path, target: "value", message: "Enter a value to compare against." });
    }

    if (arity === "two") {
      const pair = Array.isArray(node.value) ? node.value : [];
      if (isBlank(pair[0]) || isBlank(pair[1])) {
        issues.push({
          path,
          target: "value",
          message: "Enter both ends of the range.",
        });
      }
    }

    if (arity === "list") {
      const list = Array.isArray(node.value) ? node.value : [];
      if (list.length === 0) {
        issues.push({ path, target: "value", message: "Add at least one value." });
      }
    }
  };

  walk(root, []);

  return issues;
};

export const issuesFor = (
  issues: CriteriaIssue[],
  path: CriteriaPath,
): CriteriaIssue[] => issues.filter((issue) => pathKey(issue.path) === pathKey(path));
