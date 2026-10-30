/**
 * One vocabulary for the record Tasks panel.
 *
 * Activities and Tasks are **one concept**: a Task with a type.
 * There is no schema change — `activities.type` already stores
 * `call｜note｜task｜email｜sms｜meeting` with a DB default of `note` — so the
 * table, the Refine resource and every identifier here stay `activities`. Only
 * the words the user reads changed.
 *
 * Three sets of types, and the difference between them is load-bearing:
 *
 * - `COMPOSABLE_TYPES` — what a person may create. Four values.
 * - `SYSTEM_TYPES` — `email` / `sms`, written by other systems through the
 *   API. **Not pickable, but they must still render and still be filterable**
 *   — dropping a row from the picker must never drop it from the
 *   panel, because a hidden row is a lost record.
 * - `COMPLETABLE_TYPES` — the types for which "open" and "completed" mean
 *   anything. A note is neither scheduled nor assigned, and an inbound
 *   email is a fact rather than an outstanding action, so neither carries a
 *   completion control and neither is counted as open.
 */

/**
 * The vocabulary itself is canonical in `src/utils/taskTypes.ts` and re-exported
 * here under this panel's local names. Nothing about the six types — their
 * labels, icons, chip colours, or which of them can be completed — is declared
 * in this file. See that module before changing any of it.
 */
export {
  TASK_TYPES,
  PICKABLE_TASK_TYPES as COMPOSABLE_TYPES,
  SYSTEM_TASK_TYPES as SYSTEM_TYPES,
  COMPLETABLE_TASK_TYPES as COMPLETABLE_TYPES,
  TASK_TYPE_LABEL as TYPE_LABEL,
  TASK_TYPE_ICON as TYPE_ICON,
  TASK_TYPE_CHIP_VARIANT as TYPE_CHIP_VARIANT,
  SYSTEM_TYPE_EXPLANATION,
  isSystemTaskType as isSystemType,
  taskTypeIsCompletable as isCompletableType,
  taskTypeIsScheduled,
  taskTypeLogsByDefault,
  taskTypeLabel,
} from "../../utils/taskTypes";

// Also imported (not just re-exported) so the panel-only types below can
// reference TaskType in this file's own scope.
import type { TaskType } from "../../utils/taskTypes";

export type {
  TaskType,
  PickableTaskType,
  SystemTaskType,
  TaskTypeChipVariant as TagVariant,
} from "../../utils/taskTypes";

/** Refine resource name — logical, unprefixed. Never renamed. */
export const ACTIVITIES_RESOURCE = "activities";

/** What the composer's submit button promises for each type (§4.3). */
export const SUBMIT_LABEL: Record<string, string> = {
  task: "Add task",
  call: "Log call",
  note: "Save note",
  meeting: "Log meeting",
};

/** `activities.record_type` — the record a task hangs off. */
export type TaskRecordType = "contact" | "account" | "deal";

export const RECORD_TYPE_NOUN: Record<TaskRecordType, string> = {
  contact: "contact",
  account: "account",
  deal: "deal",
};

/**
 * An `activities` row as this panel reads it.
 *
 * Every timestamp arrives as **naive UTC with no zone marker**,
 * so none of them may be handed to `new Date()` — see `src/utils/datetime.ts`.
 * `owner_id` is a `team_members` id. It is null on every row written before the
 * composer learned to assign one, and that is a legitimate state that reads *Unassigned*, never an error.
 */
export type RecordTask = {
  id: string;
  record_type: TaskRecordType | null;
  record_id: string | null;
  type: TaskType;
  subject: string | null;
  body: string | null;
  due_at: string | null;
  completed_at: string | null;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
};

/** Panel filter state. Both are pushed into the server query, never re-filtered. */
export type TaskStatusFilter = "all" | "open" | "completed";

export const STATUS_LABEL: Record<TaskStatusFilter, string> = {
  all: "Any status",
  open: "Open",
  completed: "Completed",
};
