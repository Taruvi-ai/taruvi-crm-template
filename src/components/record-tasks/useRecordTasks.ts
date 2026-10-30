/**
 * The queries and writes behind the record Tasks panel.
 *
 * ## Scoping
 *
 * `activities.record_id` carries **no foreign key** — the table is polymorphic
 * by design — so `record_type` + `record_id` *is* the join.
 *
 * `record_id` is filtered with `in`, never `eq`. A flat `record_id=<uuid>` query
 * param is read by the datatable API as "fetch the record with this id" and 404s
 * the whole query — see `src/utils/crudFilters.ts`.
 *
 * ## Filtering
 *
 * Type and status are **server-side filters**, pushed into Refine's `filters[]`.
 * Nothing is re-filtered in React.
 *
 * Status only means something for `task`, `call` and `meeting`. A note is
 * neither scheduled nor assigned and an automated `email` / `sms` row is
 * a fact rather than an outstanding action, so asking for "Open" narrows to the
 * completable types as well — otherwise every note ever written would report as
 * an outstanding action item. When the user has already picked a single
 * non-completable type, the status filter is simply not sent rather than
 * contradicting itself into zero rows.
 */

import { useCallback, useMemo } from "react";
import { useCreate, useList, useUpdate } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";

import { recordIdFilter } from "../../utils/crudFilters";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import {
  ACTIVITIES_RESOURCE,
  COMPLETABLE_TYPES,
  isCompletableType,
  TYPE_LABEL,
  type RecordTask,
  type TaskRecordType,
  type TaskStatusFilter,
  type TaskType,
} from "./types";

/**
 * Confirmation that names what was actually written — a call logged from a
 * record is not a "task added". Notes are always just saved; anything marked
 * done is logged; anything else is scheduled (a task is "added").
 */
const createdMessage = (type: TaskType, completed: boolean): string => {
  const label = TYPE_LABEL[type] ?? "Task";
  if (type === "note") return "Note saved";
  if (completed) return `${label} logged`;
  return type === "task" ? "Task added" : `${label} scheduled`;
};

/** How many rows a panel loads at a time before "Show more". */
export const PAGE_STEP = 10;

const NEWEST_FIRST = [{ field: "created_at", order: "desc" as const }];

export type UseRecordTasksArgs = {
  recordType: TaskRecordType;
  recordId: string;
  /** Empty string = every type, including the two nobody can create. */
  type: TaskType | "";
  status: TaskStatusFilter;
  pageSize: number;
};

export const useRecordTasks = ({
  recordType,
  recordId,
  type,
  status,
  pageSize,
}: UseRecordTasksArgs) => {
  /** The record predicate every query on this panel shares. */
  const recordFilters = useMemo<CrudFilter[]>(
    () => [
      { field: "record_type", operator: "eq", value: recordType },
      recordIdFilter(recordId),
    ],
    [recordType, recordId],
  );

  const filters = useMemo<CrudFilter[]>(() => {
    const applied = [...recordFilters];

    if (type) {
      applied.push({ field: "type", operator: "eq", value: type });
    }

    // Open/completed is meaningless for a note or an automated row, so it is
    // only sent when the visible set can actually carry it.
    const statusApplies =
      status !== "all" && (type === "" || isCompletableType(type));

    if (statusApplies) {
      applied.push({
        field: "completed_at",
        operator: status === "open" ? "null" : "nnull",
        value: true,
      });
      if (type === "") {
        applied.push({
          field: "type",
          operator: "in",
          value: [...COMPLETABLE_TYPES],
        });
      }
    }

    return applied;
  }, [recordFilters, type, status]);

  const pagination = useMemo(() => ({ currentPage: 1, pageSize }), [pageSize]);

  const { result, query } = useList<RecordTask>({
    resource: ACTIVITIES_RESOURCE,
    filters,
    sorters: NEWEST_FIRST,
    pagination,
    queryOptions: { enabled: Boolean(recordId) },
  });

  /**
   * `useList` hands back a fresh `result` object on every render, so anything
   * memoised on `result` itself memoises nothing. `result.data` is the stable
   * identity.
   */
  const rows = useMemo(() => result?.data ?? [], [result?.data]);
  const total = result?.total ?? 0;

  /**
   * Open work on this record, independent of what the panel is filtered to —
   * the header count has to stay honest while someone reads the completed list.
   * One row is fetched; `total` is what we want.
   */
  const openFilters = useMemo<CrudFilter[]>(
    () => [
      ...recordFilters,
      { field: "type", operator: "in", value: [...COMPLETABLE_TYPES] },
      { field: "completed_at", operator: "null", value: true },
    ],
    [recordFilters],
  );

  const openCountQuery = useList<RecordTask>({
    resource: ACTIVITIES_RESOURCE,
    filters: openFilters,
    pagination: { currentPage: 1, pageSize: 1 },
    queryOptions: { enabled: Boolean(recordId) },
    // A header count that fails is a missing number, not a red toast over a
    // panel whose list rendered perfectly well.
    errorNotification: false,
  });

  /**
   * `null` while the count is still in flight or if it failed — the header
   * renders a bare "Tasks" rather than briefly asserting "(0 open)" on a record
   * that has ten.
   */
  const openCount =
    openCountQuery.query.isError || openCountQuery.query.isLoading
      ? null
      : (openCountQuery.result?.total ?? 0);

  const openCountRefetch = openCountQuery.query.refetch;
  const listRefetch = query.refetch;

  const refetch = useCallback(() => {
    void listRefetch();
    void openCountRefetch();
  }, [listRefetch, openCountRefetch]);

  return {
    rows,
    total,
    openCount,
    isLoading: query.isLoading,
    isError: query.isError,
    isFetching: query.isFetching,
    refetch,
  };
};

/* ------------------------------------------------------------------- writes */

export type CreateTaskInput = {
  recordType: TaskRecordType;
  recordId: string;
  type: TaskType;
  subject: string;
  body: string | null;
  ownerId: string | null;
  /** ISO instant, or null. Doubles as "when it happened" for logged types. */
  dueAt: string | null;
  completed: boolean;
};

export const useRecordTaskWrites = (onWritten: () => void) => {
  const { mutate: create, mutation: createMutation } = useCreate();
  const { mutate: update, mutation: updateMutation } = useUpdate();

  const createTask = useCallback(
    (input: CreateTaskInput, onDone: () => void) => {
      create(
        {
          resource: ACTIVITIES_RESOURCE,
          values: {
            record_type: input.recordType,
            record_id: input.recordId,
            // Always explicit. The column defaults to `note`, so an omitted
            // `type` silently mistypes every row it writes.
            type: input.type,
            subject: input.subject,
            body: input.body,
            owner_id: input.ownerId,
            due_at: input.dueAt,
            completed_at: input.completed ? new Date().toISOString() : null,
          },
          successNotification: () => ({
            message: createdMessage(input.type, input.completed),
            type: "success",
          }),
          errorNotification: () => ({
            message: "Could not save it. Try again.",
            type: "error",
          }),
        },
        {
          onSuccess: () => {
            onDone();
            onWritten();
          },
        },
      );
    },
    [create, onWritten],
  );

  const setCompleted = useCallback(
    (task: RecordTask, complete: boolean) => {
      update(
        {
          resource: ACTIVITIES_RESOURCE,
          id: task.id,
          // There is no auto-update trigger on this app, so the
          // app sets `updated_at` on every update or it never moves.
          values: withUpdatedAt({
            completed_at: complete ? new Date().toISOString() : null,
          }),
          successNotification: () => ({
            message: `${TYPE_LABEL[task.type as TaskType] ?? "Task"} ${
              complete ? "completed" : "reopened"
            }`,
            type: "success",
          }),
          errorNotification: () => ({
            message: "Could not update the task. Try again.",
            type: "error",
          }),
        },
        { onSuccess: () => onWritten() },
      );
    },
    [update, onWritten],
  );

  return {
    createTask,
    setCompleted,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
  };
};
