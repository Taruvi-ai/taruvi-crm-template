/**
 * Tasks module helpers.
 *
 * Dates go through `deals/utils`, which goes through `src/utils/datetime.ts`.
 * That is deliberate: the API serialises every timestamp as **naive UTC with no
 * zone marker**, so `new Date(value)` reads it as local time and shifts the day
 * `due_at` and `completed_at` follow that rule — neither may
 * be parsed by hand.
 */

import {
  describeTaskDue,
  formatDate,
  formatDateTime,
  parseDate,
  type TaskDueState,
} from "../deals/utils";
import type { TaskRecord } from "./types";
import { taskTypeLabel } from "./taskTypes";

export { describeTaskDue, formatDate, formatDateTime, parseDate };
export type { TaskDueState };

/**
 * The row's display name.
 *
 * The fallback names the *type*, not "task" — this list holds calls,
 * notes, meetings and automation-written emails, and a subject-less email row
 * reading "Untitled task" would be a small lie in every one of those rows.
 */
export const taskTitle = (task: Pick<TaskRecord, "subject" | "type">): string =>
  (task.subject ?? "").trim() ||
  `Untitled ${taskTypeLabel(task.type).toLowerCase()}`;

export const isOpen = (task: Pick<TaskRecord, "completed_at">): boolean =>
  !task.completed_at;

/** Urgency chip state for a task row — reuses the deal card's own rules. */
export const dueStateFor = (task: TaskRecord, now: number): TaskDueState =>
  describeTaskDue(task.due_at, isOpen(task), now);

/* ------------------------------------------------------------ day boundaries */

/**
 * Boundaries are computed from the **viewer's** calendar day and sent as UTC
 * instants, which is what the stored (UTC) values compare against.
 *
 * They depend only on today's date, never on the current time — that is what
 * lets `list.tsx` recognise which due-range preset a URL's filters came from by
 * recomputing the same bounds and comparing.
 */
const atStartOfDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);

const atEndOfDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);

const shiftDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export const startOfToday = (now: Date = new Date()): string =>
  atStartOfDay(now).toISOString();

export const endOfToday = (now: Date = new Date()): string =>
  atEndOfDay(now).toISOString();

export const endOfDaysAhead = (days: number, now: Date = new Date()): string =>
  atEndOfDay(shiftDays(now, days)).toISOString();

export const startOfMonth = (now: Date = new Date()): string =>
  new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

export const endOfMonth = (now: Date = new Date()): string =>
  new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0,
    23,
    59,
    59,
    999,
  ).toISOString();
