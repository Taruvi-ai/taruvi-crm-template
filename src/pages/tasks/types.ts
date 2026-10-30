/**
 * Tasks module — types and the names the module talks to the backend with.
 *
 * A task is **not** its own table: it is an `activities` row. The
 * Refine resource is `tasks`, aliased onto the physical table through
 * `meta.tableName: "activities"` so the hidden `activities` resource keeps
 * serving the contact/account/deal timelines unchanged.
 *
 * **The activities/tasks merge changed what this module holds.** It used to be permanently filtered to
 * `type='task'`. Activities and Tasks are now one concept, so the module shows
 * every type in the column and the type is a *filter*, not a fence. The
 * vocabulary itself lives in `taskTypes.ts`; it is re-exported here so a
 * consumer needs one import.
 */

import type { TaskType } from "./taskTypes";

/** Refine resource name — aliased to `activities` in `App.tsx`. */
export const TASKS_RESOURCE = "tasks";

export * from "./taskTypes";

export const EM_DASH = "—";

/** `activities.record_type` — now nullable, for standalone tasks. */
export type RelatedRecordType = "contact" | "account" | "deal";

export const RELATED_TYPES: RelatedRecordType[] = ["contact", "account", "deal"];

export const RELATED_TYPE_LABEL: Record<RelatedRecordType, string> = {
  contact: "Contact",
  account: "Account",
  deal: "Deal",
};

/** The Refine resource each `record_type` resolves against. */
export const RELATED_TYPE_RESOURCE: Record<RelatedRecordType, string> = {
  contact: "contacts",
  account: "accounts",
  deal: "deals",
};

/** Where a related record's own screen lives. */
export const RELATED_TYPE_ROUTE: Record<RelatedRecordType, string> = {
  contact: "/contacts/show",
  account: "/accounts/show",
  deal: "/deals/show",
};

/**
 * An `activities` row — a Task of some type.
 *
 * `record_type` / `record_id` are **both null or both set** — the
 * record-link rule rejects a half-linked row with
 * a 400 rather than writing it silently.
 *
 * Every timestamp here is naive UTC with no zone marker. Never hand one to
 * `new Date()`; use `parseServerDate` from `src/utils/datetime.ts`.
 */
export type TaskRecord = {
  id: string;
  /**
   * `call｜note｜task｜email｜sms｜meeting`, DB default `note`. Every
   * create in this module sends it explicitly — the default is wrong for
   * everything except a note and would mistype the row in silence.
   */
  type: TaskType;
  subject: string | null;
  body: string | null;
  due_at: string | null;
  completed_at: string | null;
  owner_id: string | null;
  record_type: RelatedRecordType | null;
  record_id: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * What the create drawer tells the list it just wrote.
 *
 * The list's default view is "my open tasks", and the merged task types make it easy to create a
 * row that view excludes — a logged call is completed on save, a note has no
 * assignee. The list widens its filters by exactly enough to show the new row
 * rather than leaving the user staring at an unchanged page.
 */
export type RevealedCreate = {
  type: TaskType;
  completed: boolean;
  unassigned: boolean;
};
