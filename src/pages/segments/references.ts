import type { SegmentField } from "./types";

/**
 * Fields whose value is a **row id** in another table rather than free text
 * (`docs/spec.md` §E.1–§E.3).
 *
 * Their `field_definitions` rows carry no `options.choices` — the choices are
 * the rows of the referenced table, which users edit under Admin → Pick lists
 * and Admin → Team. A condition on one of them stores ids, so it survives a
 * rename ("Won" → "Won – paid") and the compiler can send it to the server as
 * is.
 *
 * Keyed on the physical `column_name`, which is fixed by the schema contract;
 * the `field_key` and label are user-editable.
 *
 * Pure on purpose — `operators.ts` and the compiler tests import it, and must
 * not pull in React or the data provider.
 */
export type ReferenceSource =
  | "deal_statuses"
  | "industries"
  | "account_types"
  | "lead_sources"
  | "team_members";

const REFERENCE_COLUMNS = new Map<string, ReferenceSource>([
  ["status_id", "deal_statuses"],
  ["industry_id", "industries"],
  ["account_type_id", "account_types"],
  ["lead_source_id", "lead_sources"],
  ["owner_id", "team_members"],
]);

export const referenceSourceOf = (
  definition: Pick<SegmentField, "storage" | "column_name"> | undefined,
): ReferenceSource | undefined => {
  if (!definition || definition.storage !== "column" || !definition.column_name) {
    return undefined;
  }
  return REFERENCE_COLUMNS.get(definition.column_name);
};
