/**
 * Write path for repeatable-group instances — **write-through, never buffered**.
 *
 * Every edit hits the server as it is made, exactly like the record Tasks
 * panel (`src/components/record-tasks/`) and unlike a form. There is
 * no transaction available to this layer, so buffering a stack of instances and
 * flushing them after a parent save would introduce this codebase's first
 * partial-write failure mode with no safe compensating action.
 *
 * Four rules the DB enforces and this module has to respect:
 *
 * 1. **Never write a blank value.** `ck_fgev_exactly_one_value` requires exactly
 *    one non-null `value_*` column, so a blank is *no row at all* — the write
 *    deletes the row instead. A blank row is rejected outright, not stored.
 * 2. **Never write `match_key`.** It is `GENERATED ALWAYS AS … STORED`
 *    — sending it is an error, and it cannot drift.
 * 3. **Always set the denormalised parent id** on a value row, taken from the
 *    entry. Nothing server-side enforces that `values.contact_id` agrees with
 *    `entries.contact_id`; verification query Q3 is what catches a disagreement,
 *    after the fact.
 * 4. **`updated_at` on every update** — there is no trigger to set it.
 *
 * Entry writes pass `invalidates: []` and drive the UI off the read hook's
 * `refetch()`: the `contacts` row did not change, so invalidating it would
 * refetch the record for nothing.
 */

import { useCallback, useState } from "react";
import {
  useCreate,
  useDelete,
  useDeleteMany,
  useNotification,
  useUpdate,
} from "@refinedev/core";
import { withUpdatedAt } from "../utils/withUpdatedAt";
import {
  FIELD_GROUP_ENTRIES,
  FIELD_GROUP_ENTRY_VALUES,
  parentColumnFor,
  toValueRows,
  type EntryRecordType,
  type ResolvedEntry,
} from "../utils/fieldEntries";
// Emptiness is no longer tested here: `toValueRows` returning zero rows *is*
// the emptiness answer, and it is the same one the DB's exactly-one-value CHECK
// gives. Two independent notions of "blank" is how the two drift apart.
import { coerceFieldValue, type FieldType } from "../utils/fieldValues";

/**
 * When `true`, deleting an instance relies on the `entry_id → field_group_entries`
 * `ON DELETE CASCADE` to remove its value rows.
 *
 * **`true` because the alternative is broken.** This was `false`, sweeping the
 * values first with `meta.deleteByFilter`. Verified in the browser 2026-08-24,
 * that path throws before it deletes anything:
 *
 * ```
 * ValidationError: Provide either 'ids' (comma-separated) or 'filter' (JSON) parameter
 *     at Object.deleteMany (@taruvi/refine-providers … deleteMany)
 * ```
 *
 * The provider builds `deleteFiltered()` from `meta.filters`, but the data API
 * wants an `ids` or `filter` query parameter and receives neither. The sweep
 * rejected, so the entry delete never ran and Remove silently did nothing.
 *
 * The cascade is also the *better* answer, not merely the working one. The
 * sweep existed to catch a value row whose `field_definition_id` went NULL and
 * whose `field_key` matches no definition, so it never reached `valueRowIds`.
 * The FK catches exactly those too — it removes every row with that `entry_id`,
 * with no dependence on what the client managed to resolve.
 *
 * The cost: a future `create_update_schema` push
 * to these tables strips raw-SQL-added constraints, and this FK is one of them.
 * Re-assert it after any schema push — the guarded branch below is the fallback
 * if it ever has to come back, and it now deletes by id, which works.
 */
const CASCADE_DELETES = true;

/**
 * The id of a just-created row, from whichever shape the create came back in.
 *
 * **The data API returns `data` as an ARRAY on create** — `{status, message,
 * data: [row], total}` — and the provider passes it through untouched
 * (`create: … return { data: response.data }`). So `response.data` here is
 * `[row]`, not `row`, and reading `.id` off it yields `undefined`.
 *
 * Verified against the live API 2026-08-24. The cost of getting this wrong is
 * invisible rather than loud: `addEntry` returned `null`, so the just-added
 * instance was never marked new, and the fresh card rendered "no values yet —
 * turn off Hide empty fields" instead of its fields. The row was created
 * correctly every time; only the follow-up affordance broke.
 *
 * Both shapes are accepted because the array is undocumented, and a provider
 * that normalised it later would otherwise break this a second time.
 */
const createdId = (created: unknown): string | null => {
  const data = (created as { data?: unknown } | undefined)?.data;
  const row = Array.isArray(data) ? data[0] : data;
  const id = (row as { id?: unknown } | undefined)?.id;
  return typeof id === "string" ? id : null;
};

/** The slice of a `field_definitions` row a value write needs. */
export type EntryFieldTarget = {
  id: string;
  field_key: string;
  field_type: FieldType;
  label: string;
};

export type UseFieldEntryMutationsParams = {
  module: EntryRecordType;
  /** The record that owns the instances. */
  parentId: string;
  /** The read hook's `refetch` — every successful write calls it. */
  onChanged: () => void;
};

export type UseFieldEntryMutationsResult = {
  /** Creates one empty instance and resolves with its id. Writes **no** value rows. */
  addEntry: (args: {
    fieldGroupId: string;
    position: number;
    itemLabel: string;
  }) => Promise<string | null>;
  /** Creates / updates / deletes the single value row for one field of one instance. */
  saveValue: (args: {
    entry: ResolvedEntry;
    definition: EntryFieldTarget;
    raw: unknown;
  }) => Promise<void>;
  deleteEntry: (args: {
    entry: ResolvedEntry;
    itemLabel: string;
  }) => Promise<void>;
  /** Rewrites `position` for every row whose stored value no longer matches its index. */
  reorderEntries: (args: {
    ordered: readonly ResolvedEntry[];
    itemLabel: string;
  }) => Promise<void>;
  addingGroupId: string | null;
  deletingEntryId: string | null;
  reorderingGroupId: string | null;
};

export const useFieldEntryMutations = ({
  module,
  parentId,
  onChanged,
}: UseFieldEntryMutationsParams): UseFieldEntryMutationsResult => {
  const { open: notify } = useNotification();
  const parentColumn = parentColumnFor(module);

  const { mutateAsync: createRecord } = useCreate();
  const { mutateAsync: updateRecord } = useUpdate();
  const { mutateAsync: deleteRecord } = useDelete();
  const { mutateAsync: deleteRecords } = useDeleteMany();

  const [addingGroupId, setAddingGroupId] = useState<string | null>(null);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const [reorderingGroupId, setReorderingGroupId] = useState<string | null>(null);

  /* ------------------------------------------------------------------ add -- */

  /**
   * One create on `field_group_entries` and **no value rows at all**.
   *
   * An empty instance is genuinely zero value rows — the exactly-one-value CHECK
   * makes pre-creating blanks impossible, and it would be wrong anyway: rows
   * appear lazily, on the first save of each field.
   */
  const addEntry = useCallback<UseFieldEntryMutationsResult["addEntry"]>(
    async ({ fieldGroupId, position, itemLabel }) => {
      setAddingGroupId(fieldGroupId);
      try {
        const created = await createRecord({
          resource: FIELD_GROUP_ENTRIES,
          values: {
            field_group_id: fieldGroupId,
            record_type: module,
            [parentColumn]: parentId,
            position,
          },
          invalidates: [],
          successNotification: () => ({
            message: `${itemLabel} added`,
            type: "success",
          }),
          errorNotification: () => ({
            message: `Could not add another ${itemLabel.toLowerCase()}. Try again.`,
            type: "error",
          }),
        });
        onChanged();
        return createdId(created);
      } finally {
        setAddingGroupId(null);
      }
    },
    [createRecord, module, parentColumn, parentId, onChanged],
  );

  /* ---------------------------------------------------------------- value -- */

  /**
   * Diffs the field's stored rows against what it should now hold.
   *
   * `toValueRows` returns **zero** rows for a blank (the DB has no
   * representation for one — `ck_fgev_exactly_one_value` requires exactly one
   * non-null `value_*`), **one** row normally, and **N** rows for a `listbox`,
   * which stores one row per selected choice. So this is a set diff, not a
   * single upsert:
   *
   *   - nothing wanted → delete every row the field has
   *   - `listbox`      → delete all, create all (a choice has no stable row id)
   *   - anything else  → update the row in place, or create it
   *
   * Rejects rather than swallowing, so `InlineEditableField` keeps its editor
   * open with the message shown.
   */
  const saveValue = useCallback<UseFieldEntryMutationsResult["saveValue"]>(
    async ({ entry, definition, raw }) => {
      const coerced = coerceFieldValue(definition.field_type, raw);
      const existingIds = entry.valueRowIds[definition.id] ?? [];
      const desired = toValueRows(definition.field_type, coerced);

      if (desired.length === 0 && existingIds.length === 0) return;

      // Per-row notifications are suppressed throughout: one field save can be
      // several requests, and a toast each would be noise. One summary follows.
      const removeRow = (id: string) =>
        deleteRecord({
          resource: FIELD_GROUP_ENTRY_VALUES,
          id,
          invalidates: [],
          successNotification: false,
          errorNotification: false,
        });

      const createRow = (columns: Record<string, unknown>) =>
        createRecord({
          resource: FIELD_GROUP_ENTRY_VALUES,
          values: {
            entry_id: entry.id,
            field_definition_id: definition.id,
            field_key: definition.field_key,
            field_type: definition.field_type,
            // Denormalised from the entry's parent. Nothing enforces agreement
            // server-side.
            [parentColumn]: parentId,
            // `match_key` is never in this payload: it is
            // `GENERATED ALWAYS AS … STORED` and cannot be written.
            ...columns,
          },
          invalidates: [],
          successNotification: false,
          errorNotification: false,
        });

      try {
        if (desired.length === 0) {
          // A blank has no row. Writing one would be rejected outright, and
          // storing it would make "is set" dishonest and "hide empty" inexact.
          for (const id of existingIds) await removeRow(id);
          notify?.({
            type: "success",
            message: `${definition.label} cleared`,
          });
        } else if (definition.field_type === "listbox") {
          // Choices carry no identity of their own, so there is nothing to
          // match an existing row against — replace the set wholesale.
          for (const id of existingIds) await removeRow(id);
          for (const columns of desired) await createRow(columns);
          notify?.({
            type: "success",
            message: `${definition.label} updated`,
          });
        } else {
          const [columns] = desired;
          const [keepId, ...extraIds] = existingIds;

          if (keepId) {
            await updateRecord({
              resource: FIELD_GROUP_ENTRY_VALUES,
              id: keepId,
              values: withUpdatedAt({
                ...columns,
                field_key: definition.field_key,
                field_type: definition.field_type,
              }),
              invalidates: [],
              successNotification: false,
              errorNotification: false,
            });
          } else {
            await createRow(columns);
          }

          // A field retyped away from `listbox` leaves its extra choice rows
          // behind: the exactly-one-value CHECK is per row, and the unique
          // index that would have blocked them excludes listbox. Nothing else
          // sweeps them, so the first single-valued save does.
          for (const id of extraIds) await removeRow(id);

          notify?.({
            type: "success",
            message: `${definition.label} updated`,
          });
        }
      } catch (error) {
        notify?.({
          type: "error",
          message: `Could not update ${definition.label}. Try again.`,
          // There is no transaction here, so a multi-row field can be left
          // partly written. The refetch below shows what actually stuck.
          description:
            desired.length > 1 || existingIds.length > 1
              ? "Some of this field's values may already have changed — it has been reloaded."
              : undefined,
        });
        onChanged();
        throw error;
      }

      onChanged();
    },
    [
      createRecord,
      updateRecord,
      deleteRecord,
      parentColumn,
      parentId,
      notify,
      onChanged,
    ],
  );

  /* --------------------------------------------------------------- delete -- */

  const deleteEntry = useCallback<UseFieldEntryMutationsResult["deleteEntry"]>(
    async ({ entry, itemLabel }) => {
      setDeletingEntryId(entry.id);
      try {
        const valueRowIds = Object.values(entry.valueRowIds).flat();

        if (!CASCADE_DELETES && valueRowIds.length > 0) {
          // By id, not by filter. `meta.deleteByFilter` rejects with
          // "Provide either 'ids' or 'filter'" — see the CASCADE_DELETES note.
          // This misses a value row that never reached `valueRowIds` (one whose
          // `field_definition_id` went NULL), which is the other reason the
          // cascade is preferred over re-enabling this branch.
          await deleteRecords({
            resource: FIELD_GROUP_ENTRY_VALUES,
            ids: valueRowIds,
            invalidates: [],
            successNotification: false,
            errorNotification: () => ({
              message: `Could not remove this ${itemLabel.toLowerCase()}. Try again.`,
              type: "error",
            }),
          });
        }

        await deleteRecord({
          resource: FIELD_GROUP_ENTRIES,
          id: entry.id,
          invalidates: [],
          successNotification: () => ({
            message: `${itemLabel} removed`,
            type: "success",
          }),
          errorNotification: () => ({
            message: `Could not remove this ${itemLabel.toLowerCase()}. Try again.`,
            type: "error",
          }),
        });

        onChanged();
      } finally {
        setDeletingEntryId(null);
      }
    },
    [deleteRecords, deleteRecord, onChanged],
  );

  /* -------------------------------------------------------------- reorder -- */

  /**
   * A **sequential per-row loop**, not `useUpdateMany`.
   *
   * Verified in `@taruvi/refine-providers/dist/index.js:591`: `updateMany`
   * builds `ids.map(id => ({ [idColumn]: id, ...variables }))` — the *same*
   * `variables` on every id. It cannot write a different `position` per row, so
   * using it here would set every instance to one position and silently destroy
   * the order. Same shape as `ManageFields.persistOrder` (`:334-393`):
   * per-row notifications suppressed, one summary toast, one refetch at the end.
   */
  const reorderEntries = useCallback<
    UseFieldEntryMutationsResult["reorderEntries"]
  >(
    async ({ ordered, itemLabel }) => {
      const updates = ordered
        .map((entry, index) => ({ id: entry.id, index, stored: entry.position }))
        .filter((row) => row.stored !== row.index);

      if (updates.length === 0) return;

      setReorderingGroupId(ordered[0]?.fieldGroupId ?? null);
      try {
        for (const update of updates) {
          await updateRecord({
            resource: FIELD_GROUP_ENTRIES,
            id: update.id,
            values: withUpdatedAt({ position: update.index }),
            invalidates: [],
            successNotification: false,
            errorNotification: false,
          });
        }
        notify?.({
          type: "success",
          message: `${itemLabel} order updated.`,
        });
      } catch (error) {
        notify?.({
          type: "error",
          message: "Couldn't save the new order",
          // Rows are written one at a time, so some may already have moved.
          // The refetch below shows what actually stuck.
          description:
            error instanceof Error
              ? `${error.message} The list has been reloaded — check the order and try again.`
              : "The list has been reloaded — check the order and try again.",
        });
      } finally {
        setReorderingGroupId(null);
        onChanged();
      }
    },
    [updateRecord, notify, onChanged],
  );

  return {
    addEntry,
    saveValue,
    deleteEntry,
    reorderEntries,
    addingGroupId,
    deletingEntryId,
    reorderingGroupId,
  };
};
