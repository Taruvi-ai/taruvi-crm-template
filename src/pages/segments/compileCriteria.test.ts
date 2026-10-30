import assert from "node:assert/strict";
import type { CrudFilter, LogicalFilter } from "@refinedev/core";
import { compileSegmentCriteria, type CompileResult } from "./compileCriteria";
import { findRepeatableConflicts, validateCriteria } from "./criteria";
import { operatorsForField } from "./operators";
import type { CriteriaNode, GroupNode, SegmentField, SegmentOperator } from "./types";

/**
 * Unit tests for the repeatable-field branch of the segment compiler.
 *
 * Run with `npx tsx src/pages/segments/compileCriteria.test.ts` — the repo has
 * no test runner, so the harness is the twenty lines at the bottom of this file
 * rather than a dependency.
 *
 * **What these tests are actually for.** `compileCriteria` returns a capability
 * verdict rather than a partial filter set, because a wrong count would look
 * exactly like a right one. Every unsupported case below therefore asserts on
 * the *verdict* — that the compiler refused, and said something a user can act
 * on. The same-group-AND case is the first time that stated risk became
 * *likely* rather than theoretical: two conditions on Vehicles is the obvious
 * thing to build, it returns a plausible number, and the number is wrong.
 *
 * The expected filter values are not invented. Every `match_key` string here was
 * run against the live QA fixtures
 * and the observed contact counts are recorded beside each assertion.
 */

/* ------------------------------------------------------------------ *
 * Fixtures — the real ids from the live QA data
 * ------------------------------------------------------------------ */

const VEHICLES_GROUP = "0bc56bf5-5f9b-1f3a-13ea-025acc3fb108";
const MAKE_ID = "b0c027a1-06a0-fa76-54ad-020b64e16365";
const MODEL_ID = "5f9e554a-dc00-cd37-54df-87b4ddb15e01";
const YEAR_ID = "28cb6d39-7e58-da0e-7135-298e042ccf99";

const MAKE_PREFIX = `${MAKE_ID}|t|`;
const YEAR_PREFIX = `${YEAR_ID}|n|`;

const base = {
  module: "contact" as const,
  options: null,
  is_enabled: true,
  position: 0,
};

const repeatable = (
  id: string,
  field_key: string,
  label: string,
  field_type: SegmentField["field_type"],
): SegmentField => ({
  ...base,
  id,
  field_key,
  label,
  field_type,
  // Fields in a repeatable group keep `storage='jsonb'`; nothing reads it for
  // them. This is why the compiler must branch *before* the jsonb
  // refusal — these fixtures would otherwise all be rejected as custom fields.
  storage: "jsonb",
  source: "custom",
  column_name: null,
  group_id: VEHICLES_GROUP,
  isRepeatable: true,
  groupId: VEHICLES_GROUP,
  instanceNoun: "Vehicle",
  groupLabel: "Vehicles",
});

const FIELDS: Record<string, SegmentField> = {
  vehicle_make: repeatable(MAKE_ID, "vehicle_make", "Make", "text"),
  vehicle_model: repeatable(MODEL_ID, "vehicle_model", "Model", "text"),
  vehicle_year: repeatable(YEAR_ID, "vehicle_year", "Year", "number"),

  // A second repeatable group — two groups ANDed together is correct, because
  // each is its own independent EXISTS and they were never meant to correlate.
  driver_name: {
    ...repeatable("11111111-1111-4111-8111-111111111111", "driver_name", "Name", "text"),
    groupId: "22222222-2222-4222-8222-222222222222",
    group_id: "22222222-2222-4222-8222-222222222222",
    instanceNoun: "Driver",
    groupLabel: "Drivers",
  },

  // A real `storage=column` field, for the mixed and regression cases.
  first_name: {
    ...base,
    id: "e1872626-8726-49ec-9c08-9132ef166e31",
    field_key: "first_name",
    label: "First Name",
    field_type: "text",
    storage: "column",
    source: "system",
    column_name: "first_name",
    group_id: "fe0dd2cd-9b64-4961-bf07-7eaf4491468c",
    isRepeatable: false,
    groupId: "fe0dd2cd-9b64-4961-bf07-7eaf4491468c",
    instanceNoun: "entry",
    groupLabel: "General Details",
  },

  // A reference field: `owner_id` holds a `team_members` row id (§E.1), so the
  // condition stores ids and only whole-value operators make sense.
  owner: {
    ...base,
    id: "3c1f6a52-0b8e-4f0e-9a51-6f1d2b7c9e10",
    field_key: "owner",
    label: "Owner",
    field_type: "dropdown",
    storage: "column",
    source: "system",
    column_name: "owner_id",
    group_id: null,
    isRepeatable: false,
    groupId: null,
    instanceNoun: "entry",
    groupLabel: "Standard fields",
  },
};

const lookup = (object: string, fieldKey: string): SegmentField | undefined =>
  object === "contact" ? FIELDS[fieldKey] : undefined;

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

const condition = (
  field: string,
  operator: SegmentOperator,
  value?: unknown,
): CriteriaNode => ({ object: "contact", field, operator, value });

const group = (op: "AND" | "OR", ...conditions: CriteriaNode[]): GroupNode => ({
  op,
  conditions,
});

const compile = (
  filterCriteria: GroupNode | null,
  exclusionCriteria: GroupNode | null = null,
): CompileResult =>
  compileSegmentCriteria({ module: "contact", filterCriteria, exclusionCriteria, lookup });

const filtersOf = (result: CompileResult): CrudFilter[] => {
  assert.equal(result.ok, true, result.ok ? "" : `unexpectedly refused: ${result.reason}`);
  return result.ok ? result.filters : [];
};

const reasonOf = (result: CompileResult): string => {
  assert.equal(result.ok, false, "expected a capability verdict, got a filter set");
  return result.ok ? "" : result.reason;
};

/** Every leaf in a compiled tree, flattened out of the and/or wrappers. */
const leaves = (filters: CrudFilter[]): LogicalFilter[] =>
  filters.flatMap((filter) =>
    filter.operator === "and" || filter.operator === "or"
      ? leaves(filter.value as CrudFilter[])
      : [filter as LogicalFilter],
  );

const MATCH_KEY = "field_group_entry_values.match_key";

/* ------------------------------------------------------------------ *
 * Supported — one condition, one leaf, on match_key
 * ------------------------------------------------------------------ */

const tests: Record<string, () => void> = {
  "eq compiles to a single match_key leaf": () => {
    const filters = filtersOf(compile(group("AND", condition("vehicle_make", "eq", "Toyota"))));

    // Live: this exact filter returned 2 contacts (Bennett, Fontaine) and did
    // NOT include Nathaniel Boone, whose make is Honda and whose model is
    // Toyota. The naive {field_key, value_text} pair returns 3 and includes him.
    assert.deepEqual(filters, [
      { field: MATCH_KEY, operator: "eq", value: `${MAKE_PREFIX}Toyota` },
    ]);
  },

  "a repeatable condition never emits more than one leaf": () => {
    const filters = filtersOf(
      compile(
        group(
          "OR",
          condition("vehicle_make", "eq", "Toyota"),
          condition("vehicle_year", "gt", 2020),
          condition("vehicle_model", "is_set"),
        ),
      ),
    );

    // The whole design: field identity and value share one column, so no
    // condition can ever decompose into two independently-satisfied EXISTS.
    assert.equal(leaves(filters).length, 3);
    for (const leaf of leaves(filters)) assert.equal(leaf.field, MATCH_KEY);
  },

  "contains uses an anchored ilike pattern, not a prefix-narrowed contains": () => {
    const filters = filtersOf(
      compile(group("AND", condition("vehicle_make", "contains", "Toyota"))),
    );

    // Live: returned 2 (Bennett, Fontaine); Boone's model "Toyota" did not leak
    // in, because the UUID prefix confines the pattern to the Make field.
    //
    // This assertion is also the tripwire for the provider dropping `ilike`:
    // if it ever does, the leaf is silently discarded on the wire and the query
    // returns a superset with 200 OK.
    assert.deepEqual(filters, [
      { field: MATCH_KEY, operator: "ilike", value: `${MAKE_PREFIX}%Toyota%` },
    ]);
  },

  "starts_with anchors the pattern to the start of the value": () => {
    const filters = filtersOf(
      compile(group("AND", condition("vehicle_make", "starts_with", "Toy"))),
    );

    assert.deepEqual(filters, [
      { field: MATCH_KEY, operator: "ilike", value: `${MAKE_PREFIX}Toy%` },
    ]);
  },

  "ilike wildcards typed by the user are escaped into literals": () => {
    const filters = filtersOf(
      compile(group("AND", condition("vehicle_make", "contains", "o_o%"))),
    );

    // Live: `%o_o%` matched Toyota through the `_` wildcard; `%o\_o%` matched
    // nothing, which is the honest reading of "contains the text o_o".
    assert.deepEqual(filters, [
      { field: MATCH_KEY, operator: "ilike", value: `${MAKE_PREFIX}%o\\_o\\%%` },
    ]);
  },

  "is_set is a bare-prefix scan, with no null branch": () => {
    const filters = filtersOf(compile(group("AND", condition("vehicle_model", "is_set"))));

    // The DB CHECK guarantees a blank value has no row at all, so existence is
    // exactly "is set" — and the column path's null-inclusive `or` wrapper
    // would add a branch that can never fire.
    assert.deepEqual(filters, [
      { field: MATCH_KEY, operator: "startswith", value: `${MODEL_ID}|t|` },
    ]);
    assert.equal(leaves(filters).length, 1);
  },

  "gt on a number becomes a between over the fixed-width encoding": () => {
    const filters = filtersOf(compile(group("AND", condition("vehicle_year", "gt", 2020))));

    // Live: returned 3 (Ackerman 2021, Bennett 2022, Marsh 2023).
    assert.deepEqual(filters, [
      {
        field: MATCH_KEY,
        operator: "between",
        value: [
          `${YEAR_PREFIX}1000000002020.000001`,
          `${YEAR_PREFIX}9999999999999.999999`,
        ],
      },
    ]);
  },

  "lt steps down to the neighbouring encodable value": () => {
    const filters = filtersOf(compile(group("AND", condition("vehicle_year", "lt", 2020))));

    assert.deepEqual(filters, [
      {
        field: MATCH_KEY,
        operator: "between",
        value: [
          `${YEAR_PREFIX}0000000000000.000000`,
          `${YEAR_PREFIX}1000000002019.999999`,
        ],
      },
    ]);
  },

  "between encodes both ends inclusively": () => {
    const filters = filtersOf(
      compile(group("AND", condition("vehicle_year", "between", [2018, 2021]))),
    );

    assert.deepEqual(filters, [
      {
        field: MATCH_KEY,
        operator: "between",
        value: [
          `${YEAR_PREFIX}1000000002018.000000`,
          `${YEAR_PREFIX}1000000002021.000000`,
        ],
      },
    ]);
  },

  "in encodes every member": () => {
    const filters = filtersOf(
      compile(group("AND", condition("vehicle_make", "in", ["Toyota", "Honda"]))),
    );

    assert.deepEqual(filters, [
      {
        field: MATCH_KEY,
        operator: "in",
        value: [`${MAKE_PREFIX}Toyota`, `${MAKE_PREFIX}Honda`],
      },
    ]);
  },

  "a numeric string operand coerces before encoding": () => {
    // `vehicle_year` is typed `number` but the builder's input yields a string.
    const filters = filtersOf(compile(group("AND", condition("vehicle_year", "eq", "2021"))));

    assert.deepEqual(filters, [
      { field: MATCH_KEY, operator: "eq", value: `${YEAR_PREFIX}1000000002021.000000` },
    ]);
  },

  /* ---------------------------------------------------------------- *
   * Supported — combinations that really are correct
   * ---------------------------------------------------------------- */

  "two conditions on the same group joined by OR are allowed": () => {
    const filters = filtersOf(
      compile(
        group(
          "OR",
          condition("vehicle_make", "eq", "Toyota"),
          condition("vehicle_make", "eq", "Honda"),
        ),
      ),
    );

    // E(A) OR E(B) *is* E(A OR B) — decomposition changes nothing under a
    // disjunction, so this must not be refused.
    assert.equal(filters.length, 1);
    assert.equal(filters[0].operator, "or");
    assert.equal(leaves(filters).length, 2);
  },

  "two different repeatable groups joined by AND are allowed": () => {
    const filters = filtersOf(
      compile(
        group(
          "AND",
          condition("vehicle_make", "eq", "Toyota"),
          condition("driver_name", "eq", "Dana"),
        ),
      ),
    );

    // Separate groups were never meant to correlate: "has a Toyota" and "has a
    // driver named Dana" are two independent questions.
    assert.equal(leaves(filters).length, 2);
  },

  "a repeatable condition mixes with an ordinary column condition": () => {
    const filters = filtersOf(
      compile(
        group(
          "AND",
          condition("vehicle_make", "eq", "Toyota"),
          condition("first_name", "eq", "Aisha"),
        ),
      ),
    );

    const fields = leaves(filters).map((leaf) => leaf.field).sort();
    assert.deepEqual(fields, ["first_name", MATCH_KEY].sort());
  },

  /* ---------------------------------------------------------------- *
   * Verdicts — every unsupported case refuses, and says why
   * ---------------------------------------------------------------- */

  "two conditions on the same group joined by AND return a verdict": () => {
    const reason = reasonOf(
      compile(
        group(
          "AND",
          condition("vehicle_make", "contains", "Toyota"),
          condition("vehicle_year", "gt", 2020),
        ),
      ),
    );

    // Live proof this is not theoretical: the same shape with `Year < 2020`
    // returns Aisha Bennett through the data service (2022 Toyota + 2018 Honda),
    // while the correlated SQL returns nobody. A plausible number, and wrong.
    assert.match(reason, /Vehicles/);
    assert.match(reason, /vehicle/);
    assert.match(reason, /\bOr\b/);
  },

  "the same-group AND verdict survives nesting": () => {
    const reason = reasonOf(
      compile(
        group(
          "AND",
          condition("first_name", "eq", "Aisha"),
          group(
            "AND",
            group("OR", condition("vehicle_make", "eq", "Toyota")),
            condition("vehicle_year", "gt", 2020),
          ),
        ),
      ),
    );

    // The split happens before the boolean tree is applied, so depth never
    // recovers it — the nearest common ancestor is still an AND.
    assert.match(reason, /Vehicles/);
  },

  "two conditions on the same single field joined by AND return a verdict": () => {
    // The trap that looks most harmless: "Year > 2020 AND Year < 2025" would
    // match a contact whose two vehicles are a 2018 and a 2030.
    const reason = reasonOf(
      compile(
        group(
          "AND",
          condition("vehicle_year", "gt", 2020),
          condition("vehicle_year", "lt", 2025),
        ),
      ),
    );

    assert.match(reason, /Vehicles/);
  },

  "an OR group nested under an AND with the same group still conflicts": () => {
    const reason = reasonOf(
      compile(
        group(
          "AND",
          condition("vehicle_make", "eq", "Toyota"),
          group("OR", condition("vehicle_year", "gt", 2020)),
        ),
      ),
    );

    assert.match(reason, /Vehicles/);
  },

  "neq on a repeatable field returns a verdict": () => {
    const reason = reasonOf(compile(group("AND", condition("vehicle_make", "neq", "Toyota"))));

    // `NEGATED` would turn this into `ne`, meaning "has an instance that is not
    // Toyota" — a contact with a Toyota AND a Honda passes a filter they read
    // as "has no Toyota". Opposite answer, same-looking number.
    assert.match(reason, /Make/);
    assert.match(reason, /vehicle/);
  },

  "not_contains on a repeatable field returns a verdict": () => {
    const reason = reasonOf(
      compile(group("AND", condition("vehicle_make", "not_contains", "Toyota"))),
    );

    assert.match(reason, /Make/);
  },

  "is_not_set on a repeatable field returns a verdict": () => {
    const reason = reasonOf(compile(group("AND", condition("vehicle_make", "is_not_set"))));

    assert.match(reason, /Make/);
  },

  "a repeatable condition inside exclusion_criteria returns a verdict": () => {
    const reason = reasonOf(
      compile(
        group("AND", condition("first_name", "eq", "Aisha")),
        group("AND", condition("vehicle_make", "eq", "Toyota")),
      ),
    );

    // Subtraction needs NOT EXISTS, which Refine's CrudFilter union cannot send.
    assert.match(reason, /NOT EXISTS/);
  },

  "a numeric operand outside the encoding domain returns a verdict": () => {
    const reason = reasonOf(
      compile(group("AND", condition("vehicle_year", "eq", 1e12))),
    );

    assert.match(reason, /1e12/);
  },

  "an out-of-domain operand in a range also returns a verdict": () => {
    const reason = reasonOf(
      compile(group("AND", condition("vehicle_year", "gt", -1e13))),
    );

    assert.match(reason, /1e12/);
  },

  "an empty operand returns a verdict rather than a looser predicate": () => {
    const reason = reasonOf(compile(group("AND", condition("vehicle_make", "eq", ""))));

    assert.match(reason, /Make/);
  },

  "a range comparison on a text repeatable field returns a verdict": () => {
    const reason = reasonOf(
      compile(group("AND", condition("vehicle_make", "gt", "Toyota"))),
    );

    assert.match(reason, /Make/);
  },

  "contains on a numeric repeatable field returns a verdict": () => {
    const reason = reasonOf(
      compile(group("AND", condition("vehicle_year", "contains", "202"))),
    );

    // The stored form is a bias-shifted fixed-width key; a substring of it is
    // not a substring of the number the user sees.
    assert.match(reason, /Year/);
  },

  /* ---------------------------------------------------------------- *
   * The Save-time block, and the untouched column path
   * ---------------------------------------------------------------- */

  "validateCriteria blocks the same-group AND on the group control": () => {
    const tree = group(
      "AND",
      condition("vehicle_make", "contains", "Toyota"),
      condition("vehicle_year", "gt", 2020),
    );

    const issues = validateCriteria(tree, "contact", lookup);
    const groupIssue = issues.find((issue) => issue.target === "group");

    assert.ok(groupIssue, "expected a group-level issue that blocks Save");
    assert.deepEqual(groupIssue.path, [], "reported against the AND group itself");
    assert.match(groupIssue.message, /Vehicles/);
    assert.match(groupIssue.message, /\bOr\b/);
  },

  "validateCriteria raises nothing for the same two conditions under OR": () => {
    const tree = group(
      "OR",
      condition("vehicle_make", "contains", "Toyota"),
      condition("vehicle_year", "gt", 2020),
    );

    const issues = validateCriteria(tree, "contact", lookup);
    assert.equal(issues.filter((issue) => issue.target === "group").length, 0);
  },

  "validateCriteria rejects a negative operator on a repeatable field": () => {
    const tree = group("AND", condition("vehicle_make", "neq", "Toyota"));
    const issues = validateCriteria(tree, "contact", lookup);

    assert.ok(issues.some((issue) => issue.target === "operator"));
  },

  "findRepeatableConflicts reports the nearest AND ancestor, not the root": () => {
    const tree = group(
      "OR",
      condition("first_name", "eq", "Aisha"),
      group(
        "AND",
        condition("vehicle_make", "eq", "Toyota"),
        condition("vehicle_year", "gt", 2020),
      ),
    );

    const [conflict] = findRepeatableConflicts(tree, "contact", lookup);
    assert.ok(conflict);
    assert.deepEqual(conflict.path, [1]);
    assert.equal(conflict.groupLabel, "Vehicles");
    assert.equal(conflict.instanceNoun, "Vehicle");
  },

  "the operator menu drops the negatives for a repeatable field": () => {
    const forRepeatable = operatorsForField(FIELDS.vehicle_make);
    const forColumn = operatorsForField(FIELDS.first_name);

    for (const operator of ["neq", "not_contains", "is_not_set"] as const) {
      assert.ok(!forRepeatable.includes(operator), `${operator} should be hidden`);
      assert.ok(forColumn.includes(operator), `${operator} should stay for columns`);
    }

    assert.ok(forRepeatable.includes("eq"));
    assert.ok(forRepeatable.includes("contains"));
    assert.ok(forRepeatable.includes("is_set"));
  },

  "the column path is unchanged": () => {
    const filters = filtersOf(
      compile(group("AND", condition("first_name", "neq", "Aisha"))),
    );

    // Still null-inclusive: a contact with no first name reads as "is not Aisha".
    assert.deepEqual(filters, [
      {
        operator: "or",
        value: [
          { field: "first_name", operator: "ne", value: "Aisha" },
          { field: "first_name", operator: "null", value: true },
        ],
      },
    ]);
  },

  "a reference field offers whole-value operators only": () => {
    const forReference = operatorsForField(FIELDS.owner);

    for (const operator of ["contains", "not_contains", "starts_with"] as const) {
      assert.ok(!forReference.includes(operator), `${operator} should be hidden`);
    }
    for (const operator of ["eq", "neq", "in", "is_set", "is_not_set"] as const) {
      assert.ok(forReference.includes(operator), `${operator} should be offered`);
    }
  },

  "a reference condition sends its ids to the column": () => {
    const ids = [
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    ];
    const filters = filtersOf(compile(group("AND", condition("owner", "in", ids))));

    assert.deepEqual(filters, [{ field: "owner_id", operator: "in", value: ids }]);
  },

  "an empty tree still compiles to no filters": () => {
    assert.deepEqual(filtersOf(compile(null)), []);
    assert.deepEqual(filtersOf(compile(group("AND"))), []);
  },
};

/* ------------------------------------------------------------------ *
 * Harness
 * ------------------------------------------------------------------ */

let failed = 0;

for (const [name, run] of Object.entries(tests)) {
  try {
    run();
    console.log(`  ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL ${name}`);
    console.log(`       ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(
  failed === 0
    ? `\n${Object.keys(tests).length} passed`
    : `\n${failed} of ${Object.keys(tests).length} FAILED`,
);

if (failed > 0) throw new Error(`${failed} segment compiler test(s) failed`);
