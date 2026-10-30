/**
 * Reads every repeatable-group instance on one record — in **two queries total**.
 *
 * ## Call this ONCE, at panel level.
 *
 * Calling it inside `RepeatableGroupSection` (or inside `EntryCard`) is the N+1
 * bug, and it is the single most likely mistake in this feature. It compiles, it
 * renders, and it quietly fires 2 × (number of repeatable groups) requests per
 * record — the exact cost this schema was shaped to avoid. The panel resolves
 * every group's instances here and hands each section its already-bucketed
 * slice.
 *
 * ## Why two queries and not one-plus-N
 *
 * **Query A** reads `field_group_entries` filtered by the **parent column only**
 * (`contact_id` / `account_id` / `deal_id`), never by `field_group_id`. One
 * request covers all of the record's repeatable groups; bucketing by group is
 * free in memory.
 *
 * **Query B** reads `field_group_entry_values` filtered by the **same parent
 * id**. The values table carries denormalised `contact_id` / `account_id` /
 * `deal_id` precisely so this can fire *in parallel* with A rather
 * than waiting on A's ids for a dependent `entry_id__in`. That denormalisation
 * is the whole reason the query budget is two and not two round-trips deep.
 */

import { useCallback, useMemo } from "react";
import { useList } from "@refinedev/core";
import {
  FIELD_GROUP_ENTRIES,
  FIELD_GROUP_ENTRY_VALUES,
  fromValueRows,
  parentColumnFor,
  type EntryRecordType,
  type FieldGroupEntry,
  type FieldGroupEntryValue,
  type ResolvedEntry,
} from "../utils/fieldEntries";
import type { FieldType } from "../utils/fieldValues";

/**
 * The slice of a `field_definitions` row this layer needs.
 *
 * Structurally satisfied by the contacts / accounts / deals `FieldDefinition`
 * types without importing any of them — `src/hooks` must not depend on a page.
 */
export type EntryFieldDefinition = {
  id: string;
  field_key: string;
  field_type: FieldType;
};

/**
 * One page big enough for any real record. A contact with more than 100
 * instances or 500 stored values across all its repeatable groups is not a
 * shape this UI is designed for; if it ever happens the counts truncate rather
 * than paginate, which is why both limits sit well above the realistic ceiling
 * (six locations × six fields = 36 rows).
 */
const ENTRY_PAGE = { currentPage: 1, pageSize: 100 } as const;
const VALUE_PAGE = { currentPage: 1, pageSize: 500 } as const;

/** Instances are user-ordered. */
const ENTRY_SORTERS = [{ field: "position", order: "asc" as const }];

/** Stable identity so `entriesByGroup` never changes reference while idle. */
const EMPTY_ENTRIES: ReadonlyMap<string, ResolvedEntry[]> = new Map();

export type UseFieldGroupEntriesParams = {
  /** Which record type owns the instances — picks the parent FK column. */
  module: EntryRecordType;
  /** The record's id. Falsy disables both queries. */
  parentId: string | undefined;
  /**
   * `field_groups.id` for every group with `is_repeatable = true`.
   *
   * **Memoise this** — a fresh array each render re-runs the resolve. Empty
   * disables both queries entirely, so a CRM with no repeatable groups pays
   * nothing.
   */
  repeatableGroupIds: readonly string[];
  /**
   * `field_definitions.id` → definition, for every field in those groups.
   * **Memoise this** for the same reason.
   */
  definitionsById: ReadonlyMap<string, EntryFieldDefinition>;
};

export type UseFieldGroupEntriesResult = {
  /** `field_groups.id` → its instances, `position` ascending. Every requested group id is present, possibly with an empty array. */
  entriesByGroup: ReadonlyMap<string, ResolvedEntry[]>;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
};

export const useFieldGroupEntries = ({
  module,
  parentId,
  repeatableGroupIds,
  definitionsById,
}: UseFieldGroupEntriesParams): UseFieldGroupEntriesResult => {
  const parentColumn = parentColumnFor(module);

  const enabled = Boolean(parentId) && repeatableGroupIds.length > 0;

  /*
   * Filtered by the parent id alone — deliberately NOT by `field_group_id`.
   * One request returns every repeatable instance on the record; splitting it
   * per group is the N+1 this hook exists to prevent.
   */
  const parentFilters = useMemo(
    () => [
      { field: parentColumn, operator: "eq" as const, value: parentId ?? "" },
    ],
    [parentColumn, parentId],
  );

  const entriesQuery = useList<FieldGroupEntry>({
    resource: FIELD_GROUP_ENTRIES,
    filters: parentFilters,
    sorters: ENTRY_SORTERS,
    pagination: ENTRY_PAGE,
    queryOptions: { enabled },
  });

  /*
   * The same parent filter, not `entry_id__in` — that is what makes this fire
   * alongside the query above instead of after it.
   */
  const valuesQuery = useList<FieldGroupEntryValue>({
    resource: FIELD_GROUP_ENTRY_VALUES,
    filters: parentFilters,
    pagination: VALUE_PAGE,
    queryOptions: { enabled },
  });

  // Memoise on `result.data`, never on `result` — `useList` hands back a fresh
  // `result` object every render, so a memo keyed on it never holds.
  const entryRows = entriesQuery.result?.data;
  const valueRows = valuesQuery.result?.data;

  /** Joined so a caller's un-memoised array can't churn the resolve. */
  const groupKey = repeatableGroupIds.join(",");

  const entriesByGroup = useMemo<ReadonlyMap<string, ResolvedEntry[]>>(() => {
    const groupIds = groupKey === "" ? [] : groupKey.split(",");
    if (groupIds.length === 0) return EMPTY_ENTRIES;

    const buckets = new Map<string, ResolvedEntry[]>();
    for (const id of groupIds) buckets.set(id, []);

    if (!entryRows || entryRows.length === 0) return buckets;

    // `field_definition_id` is `ON DELETE SET NULL`, so a value
    // row can outlive its definition. It stays readable via `field_key`.
    const byKey = new Map<string, EntryFieldDefinition>();
    definitionsById.forEach((definition) => {
      byKey.set(definition.field_key, definition);
    });

    const valuesByEntry = new Map<string, FieldGroupEntryValue[]>();
    for (const row of valueRows ?? []) {
      const bucket = valuesByEntry.get(row.entry_id);
      if (bucket) bucket.push(row);
      else valuesByEntry.set(row.entry_id, [row]);
    }

    for (const entry of entryRows) {
      const bucket = buckets.get(entry.field_group_id);
      // An entry whose group is no longer flagged repeatable is hidden, not
      // deleted — un-marking a group is explicitly non-destructive.
      if (!bucket) continue;

      const values: Record<string, unknown> = {};
      const valueRowIds: Record<string, string[]> = {};

      /*
       * Grouped per field before resolving, because a `listbox` stores **one
       * row per selected choice** — the `(entry_id, field_key)`
       * unique index is partial (`WHERE field_type <> 'listbox'`) precisely so
       * it can. Reading row-at-a-time would keep only the last choice.
       */
      const perField = new Map<
        string,
        { definition: EntryFieldDefinition; rows: FieldGroupEntryValue[] }
      >();

      for (const row of valuesByEntry.get(entry.id) ?? []) {
        const definition =
          (row.field_definition_id
            ? definitionsById.get(row.field_definition_id)
            : undefined) ?? byKey.get(row.field_key);
        if (!definition) continue;

        const bucket = perField.get(definition.id);
        if (bucket) bucket.rows.push(row);
        else perField.set(definition.id, { definition, rows: [row] });
      }

      perField.forEach(({ definition, rows }, definitionId) => {
        // The API returns a field's rows in no guaranteed order. Sorting by id
        // keeps a listbox's choices — and the row ids the write path diffs
        // against — from reshuffling between refetches.
        rows.sort((a, b) => a.id.localeCompare(b.id));

        let value = fromValueRows(definition.field_type, rows);
        // The admin can retype a field after values are stored, which strands
        // them in the previous typed column (a known open risk in the plan).
        // Falling back to the type the rows were *written* with keeps the value
        // visible instead of silently blanking it.
        const readNothing =
          value == null || (Array.isArray(value) && value.length === 0);
        if (readNothing && rows[0].field_type !== definition.field_type) {
          value = fromValueRows(rows[0].field_type, rows);
        }

        values[definitionId] = value;
        valueRowIds[definitionId] = rows.map((row) => row.id);
      });

      bucket.push({
        id: entry.id,
        fieldGroupId: entry.field_group_id,
        position: entry.position,
        values,
        valueRowIds,
      });
    }

    // The server already sorted by `position`; re-assert it so a tie (two rows
    // sharing a position after a partial reorder) is at least stable by id.
    buckets.forEach((list) => {
      list.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
    });

    return buckets;
  }, [entryRows, valueRows, definitionsById, groupKey]);

  // Depends on the two `refetch` functions, not on the `query` objects: those
  // are a fresh reference every render, which would make this callback — and
  // therefore `useFieldEntryMutations`' `onChanged` — churn on every render.
  const refetchEntries = entriesQuery.query.refetch;
  const refetchValues = valuesQuery.query.refetch;

  const refetch = useCallback(() => {
    void refetchEntries();
    void refetchValues();
  }, [refetchEntries, refetchValues]);

  return {
    entriesByGroup,
    // A disabled query is `isPending` forever in TanStack Query v5, so gate on
    // `enabled` or every group would show skeletons for a record that has none.
    isLoading:
      enabled && (entriesQuery.query.isLoading || valuesQuery.query.isLoading),
    isError:
      enabled && (entriesQuery.query.isError || valuesQuery.query.isError),
    refetch,
  };
};
