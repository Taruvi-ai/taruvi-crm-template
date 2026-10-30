/**
 * The task **type** vocabulary. **Canonical; the single source.**
 *
 * Lives in `utils/` rather than beside either consumer because both the Tasks
 * module (`src/pages/tasks/`) and the shared record panel
 * (`src/components/record-tasks/`) need it, and a shared component must not
 * import from a page. Those two files re-export from here under their own
 * local names; neither declares a vocabulary of its own. Two lists of one
 * concept is exactly the confusion the activities/tasks merge set out to remove.
 *
 * Activities and Tasks are one concept now: a Task with a type. There is **no
 * schema change** — `activities.type` already stores
 * `call｜note｜task｜email｜sms｜meeting` and still defaults to `note`, which is
 * exactly why every create in this module sends `type` explicitly. Omit
 * it and the row silently lands as a note.
 *
 * ## Two vocabularies, and why they are not the same list
 *
 * - **{@link TASK_TYPES}** — every type that can exist in the column. This is
 *   what the list renders and what the filter offers.
 * - **{@link PICKABLE_TASK_TYPES}** — the four a person may *create*.
 *
 * `email` and `sms` are written by other systems through the API, never by
 * hand, so they are absent from the picker. They are **not** absent from
 * anywhere else: a row you cannot see is a record you have lost.
 * Any code that narrows to the pickable four is making a statement about *who
 * writes the row*, never about what may be displayed.
 *
 * ## Where the per-type behaviour lives
 *
 * Two rules drive the whole create form, and both are data here rather
 * than conditionals scattered through the drawer:
 *
 * - {@link taskTypeIsScheduled} — a `note` is neither scheduled nor assigned, so
 *   the form hides due date and assignee for it and writes both as null.
 * - {@link taskTypeLogsByDefault} — a past-tense type opens the form already
 *   set to "this already happened". The user can always override it.
 *
 * This module is the canonical vocabulary for the merged concept. The shared
 * record panel should import from here rather than re-declaring labels
 * or icons — the old per-timeline copies are what the merge collapsed.
 */

import type { SvgIconComponent } from "@mui/icons-material";
import CallRoundedIcon from "@mui/icons-material/CallRounded";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import NotesRoundedIcon from "@mui/icons-material/NotesRounded";
import SmsRoundedIcon from "@mui/icons-material/SmsRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";

/** The four a user may create. */
export type PickableTaskType = "task" | "call" | "note" | "meeting";

/** Written by other systems, never by a person — but always displayed. */
export type SystemTaskType = "email" | "sms";

/** Every value `activities.type` can hold. The DB CHECK enforces this set. */
export type TaskType = PickableTaskType | SystemTaskType;

/**
 * Display order for the filter and the type column. Pickable first, system
 * last, so the picker's four and the filter's six read as the same list with
 * two extra entries rather than as two different orderings.
 */
export const TASK_TYPES: readonly TaskType[] = [
  "task",
  "call",
  "meeting",
  "note",
  "email",
  "sms",
];

export const PICKABLE_TASK_TYPES: readonly PickableTaskType[] = [
  "task",
  "call",
  "note",
  "meeting",
];

export const SYSTEM_TASK_TYPES: readonly SystemTaskType[] = ["email", "sms"];

/** What a new item is unless the user picks otherwise. */
export const DEFAULT_TASK_TYPE: PickableTaskType = "task";

export const TASK_TYPE_LABEL: Record<TaskType, string> = {
  task: "Task",
  call: "Call",
  meeting: "Meeting",
  note: "Note",
  email: "Email",
  // "Text", not "SMS" — the word the record panel's vocabulary uses. Two words
  // for one type in one app is a bug, even when both are correct.
  sms: "Text",
};

export const TASK_TYPE_ICON: Record<TaskType, SvgIconComponent> = {
  task: TaskAltRoundedIcon,
  call: CallRoundedIcon,
  meeting: EventRoundedIcon,
  note: NotesRoundedIcon,
  email: EmailRoundedIcon,
  sms: SmsRoundedIcon,
};

/**
 * Category chips, not status chips — the pastel rotation is exactly what
 * UI_Guidelines §2 reserves for "different from each other" rather than
 * "different in severity". Pinned per type, never hashed: a type's colour must
 * not move when the vocabulary gains an entry.
 *
 * The theme paints fill *and* label for these variants but nothing for a chip
 * `icon`, which would inherit the wrong tone — so a type chip is text and
 * colour only. The icons below are for menus and headings, where they are plain
 * `SvgIcon`s carrying their own colour.
 */
export type TaskTypeChipVariant =
  | "tagBlue"
  | "tagPurple"
  | "tagGreen"
  | "tagOrange"
  | "tagTeal"
  | "tagPink";

export const TASK_TYPE_CHIP_VARIANT: Record<TaskType, TaskTypeChipVariant> = {
  task: "tagOrange",
  call: "tagBlue",
  note: "tagPurple",
  meeting: "tagPink",
  email: "tagGreen",
  sms: "tagTeal",
};

/** One line under the type picker, so the choice explains itself. */
export const TASK_TYPE_HINT: Record<PickableTaskType, string> = {
  task: "Something to do, with an owner and a due date.",
  call: "A call — usually one that has already happened.",
  note: "A record of something. Notes aren't scheduled or assigned.",
  meeting: "A meeting, scheduled or already held.",
};

/** Placeholder per type — an example, never an instruction (§4.3). */
export const TASK_TYPE_PLACEHOLDER: Record<PickableTaskType, string> = {
  task: "e.g. Send the proposal",
  call: "e.g. Called about pricing",
  note: "e.g. Prefers to be contacted after 5pm",
  meeting: "e.g. Quarterly review with Acme",
};

/** Why these two aren't in the picker — shown wherever they are offered. */
export const SYSTEM_TYPE_EXPLANATION =
  "Logged automatically by other systems — you can't create one by hand, but they always show here.";

export const isTaskType = (value: unknown): value is TaskType =>
  typeof value === "string" && (TASK_TYPES as readonly string[]).includes(value);

export const isSystemTaskType = (value: unknown): value is SystemTaskType =>
  typeof value === "string" &&
  (SYSTEM_TASK_TYPES as readonly string[]).includes(value);

export const isPickableTaskType = (value: unknown): value is PickableTaskType =>
  typeof value === "string" &&
  (PICKABLE_TASK_TYPES as readonly string[]).includes(value);

/**
 * The label for anything the column might hold.
 *
 * Falls back to the raw value rather than an em-dash: if a seventh type ever
 * lands in the database, the row must still be legible instead of anonymous.
 */
export const taskTypeLabel = (value: unknown): string =>
  isTaskType(value) ? TASK_TYPE_LABEL[value] : String(value ?? "").trim() || "—";

/**
 * Does this type carry a due date and an assignee?
 *
 * `false` only for `note` — a note is neither scheduled nor assigned,
 * so the form hides both controls rather than showing dead ones, and the save
 * writes both columns null. `email` / `sms` answer `true` because the rows
 * API writes may legitimately carry either.
 */
export const taskTypeIsScheduled = (value: unknown): boolean => value !== "note";

/**
 * Can this type be open or completed at all?
 *
 * `false` for `note` — a note is a record of something, not an outstanding
 * action, so there is nothing to complete — and for `email` / `sms`, which an
 * automation logs *after* the message has gone out. Those three carry no
 * completion control anywhere, and `completed_at` is never written for them.
 */
export const taskTypeIsCompletable = (value: unknown): boolean =>
  value === "task" || value === "call" || value === "meeting";

/**
 * Does the create form open with "this already happened" ticked?
 *
 * The past-tense types (`call`, `meeting`) default to logging
 * completed, `task` defaults to open, and the user can always override. `note`
 * never shows the control — see {@link taskTypeIsCompletable}.
 */
export const taskTypeLogsByDefault = (value: unknown): boolean =>
  value === "call" || value === "meeting";

/**
 * The three types for which "open" and "completed" mean anything, as an array
 * for callers that need to iterate or send them as a filter value.
 *
 * A `note` is a record of something rather than an outstanding action, and an
 * `email`/`sms` is logged by an automation *after* the message went out — so
 * none of the three can ever be completed. Counting them as open would report
 * every note ever written as outstanding work.
 */
export const COMPLETABLE_TASK_TYPES: readonly TaskType[] = [
  "task",
  "call",
  "meeting",
];
