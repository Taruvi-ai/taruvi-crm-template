/**
 * The task list's filter model.
 *
 * Every control on the toolbar is **one server-side filter**, pushed into
 * Refine's `filters[]` and read back out of it — never mirrored in React state.
 * That is what keeps the chip row, the grid and the URL (`syncWithLocation`)
 * telling the same story after a back-navigation.
 *
 * ## How a preset survives the round trip
 *
 * Refine stores the filter *values*, not the name of the preset that produced
 * them, so "Due today" has to be recognised on the way back in. Every preset
 * bound here is a function of **today's date alone** — start/end of day, of the
 * next seven days, of the month — never of the current *time*, so recomputing
 * them at render and comparing by equality identifies the preset exactly. A
 * range that matches none of them (a URL kept open past midnight) falls back to
 * `custom`, which still renders an honest chip rather than a wrong label.
 */

import type { CrudFilter } from "@refinedev/core";

import {
  COMPLETABLE_TASK_TYPES,
  TASK_TYPES,
  isTaskType,
  taskTypeIsCompletable,
  type TaskType,
} from "./taskTypes";
import {
  endOfDaysAhead,
  endOfMonth,
  endOfToday,
  startOfMonth,
  startOfToday,
} from "./utils";

/** Open / Completed / Overdue. */
export type StatusFilter = "open" | "completed" | "overdue" | "all";

export type DueFilter = "any" | "today" | "next7" | "month" | "none" | "custom";

export type TaskView = {
  /** `owner_id` — a team member id; the signed-in user's is what "My tasks" means. */
  owner: string | null;
  status: StatusFilter;
  due: DueFilter;
  /**
   * `activities.type`. **Empty means every type**, never "none" — since the
   * this module is the merged Task/Activity list, and a type the user has not
   * asked about must never be excluded by default. Emails and texts written by
   * automations live in this same column and disappearing them would lose them.
   */
  types: TaskType[];
};

export const DEFAULT_VIEW: Omit<TaskView, "owner"> = {
  // The default view is **my open tasks, due date ascending**.
  status: "open",
  due: "any",
  // Every type — the picker is narrowed, the list is not.
  types: [],
};

export const STATUS_LABEL: Record<StatusFilter, string> = {
  open: "Open",
  completed: "Completed",
  overdue: "Overdue",
  all: "Any status",
};

export const DUE_LABEL: Record<DueFilter, string> = {
  any: "Any due date",
  today: "Due today",
  next7: "Due in the next 7 days",
  month: "Due this month",
  none: "No due date",
  custom: "Custom due range",
};

/** The fields this page owns. Anything else in `filters[]` is permanent. */
const OWNED_FIELDS = new Set(["owner_id", "completed_at", "due_at", "type"]);

export const hasOwnedFilter = (filters: CrudFilter[]): boolean =>
  filters.some((filter) => "field" in filter && OWNED_FIELDS.has(filter.field));

const rangeOf = (due: DueFilter): { from: string; to: string } | null => {
  switch (due) {
    case "today":
      return { from: startOfToday(), to: endOfToday() };
    case "next7":
      return { from: startOfToday(), to: endOfDaysAhead(7) };
    case "month":
      return { from: startOfMonth(), to: endOfMonth() };
    default:
      return null;
  }
};

/**
 * The filters a view sends to the server.
 *
 * `overdue` is "open **and** past due", which is two leaves on two different
 * columns — there is no single stored status to ask for, because there is no
 * `status` enum on `activities` by design.
 */
export const buildFilters = (view: TaskView): CrudFilter[] => {
  const filters: CrudFilter[] = [];

  if (view.owner) {
    filters.push({ field: "owner_id", operator: "eq", value: view.owner });
  }

  if (view.status === "open" || view.status === "overdue") {
    filters.push({ field: "completed_at", operator: "null", value: true });
  } else if (view.status === "completed") {
    filters.push({ field: "completed_at", operator: "nnull", value: true });
  }

  if (view.status === "overdue") {
    // Evaluated when the filter is applied, not on every render — the value is
    // then held in Refine's filter state, so nothing re-queries on a re-render.
    filters.push({
      field: "due_at",
      operator: "lt",
      value: new Date().toISOString(),
    });
  }

  /*
   * Selecting every type is the same query as selecting none, so it is sent as
   * no filter at all — that keeps the URL clean and, more usefully, keeps
   * `hasOwnedFilter` from reading "all types" as a deliberate filter.
   *
   * **Open/overdue narrows to the completable types**. A
   * note, and an automation-written email or text, never receives a
   * `completed_at` — so filtering on `completed_at IS NULL` alone would report
   * every note ever written as outstanding work and inflate the count with
   * rows nothing can ever complete. The record panel already scopes it this
   * way; the list has to agree, or the same rows read as open on one screen
   * and not-applicable on the other.
   *
   * **Only when the user has not chosen types themselves.** The narrowing
   * exists to stop notes flooding the *default* view, not to overrule a
   * deliberate request: someone who explicitly filters to Notes gets notes,
   * and the query stays a faithful reading of the toolbar. Intersecting
   * instead would silently empty that view *and* lose the chip on read-back,
   * since only the narrowed set survives into `filters[]`.
   */
  const injectCompletable =
    (view.status === "open" || view.status === "overdue") &&
    view.types.length === 0;
  const effectiveTypes = injectCompletable ? COMPLETABLE_TASK_TYPES : view.types;

  if (effectiveTypes.length > 0 && effectiveTypes.length < TASK_TYPES.length) {
    filters.push({ field: "type", operator: "in", value: [...effectiveTypes] });
  }

  if (view.due === "none") {
    filters.push({ field: "due_at", operator: "null", value: true });
  } else {
    const range = rangeOf(view.due);
    if (range) {
      filters.push({ field: "due_at", operator: "gte", value: range.from });
      filters.push({ field: "due_at", operator: "lte", value: range.to });
    }
  }

  return filters;
};

const valueOf = (
  filters: CrudFilter[],
  field: string,
  operator: string,
): unknown => {
  const match = filters.find(
    (filter) =>
      "field" in filter && filter.field === field && filter.operator === operator,
  );
  return match && "value" in match ? match.value : undefined;
};

/** The inverse of `buildFilters` — what the toolbar and chip row render from. */
export const readView = (filters: CrudFilter[]): TaskView => {
  const owner = valueOf(filters, "owner_id", "eq");

  const isOpen = valueOf(filters, "completed_at", "null") !== undefined;
  const isCompleted = valueOf(filters, "completed_at", "nnull") !== undefined;
  const pastDue = valueOf(filters, "due_at", "lt") !== undefined;

  const status: StatusFilter = isCompleted
    ? "completed"
    : isOpen && pastDue
      ? "overdue"
      : isOpen
        ? "open"
        : "all";

  const noDue = valueOf(filters, "due_at", "null") !== undefined;
  const from = valueOf(filters, "due_at", "gte");
  const to = valueOf(filters, "due_at", "lte");

  let due: DueFilter = "any";
  if (noDue) {
    due = "none";
  } else if (from !== undefined || to !== undefined) {
    const match = (["today", "next7", "month"] as DueFilter[]).find((preset) => {
      const range = rangeOf(preset);
      return range && range.from === from && range.to === to;
    });
    due = match ?? "custom";
  }

  /*
   * `buildFilters` injects the three completable types whenever status is
   * open/overdue, so reading them straight back would invent a type selection
   * the user never made — three chips they cannot explain, and a view that no
   * longer equals `DEFAULT_VIEW`. A read-back that exactly equals the injected
   * set is therefore "no selection", which is what makes the round trip a true
   * inverse. A user who really did pick those three sees the same chips either
   * way, and the query is identical, so nothing is lost by the collapse.
   */
  const readTypeList = readTypes(filters);
  const statusScopesType = status === "open" || status === "overdue";
  const isInjectedSet =
    statusScopesType &&
    readTypeList.length === COMPLETABLE_TASK_TYPES.length &&
    readTypeList.every((type) => taskTypeIsCompletable(type));

  return {
    owner: owner ? String(owner) : null,
    status,
    due,
    types: isInjectedSet ? [] : readTypeList,
  };
};

/**
 * Types out of `filters[]`.
 *
 * `eq` is honoured as well as `in` because links minted before the activities/tasks merge — when this
 * module pinned `type='task'` as a permanent filter — carry that shape, and a
 * bookmarked list should open showing tasks rather than throwing its filter
 * away. Unknown values are dropped: they would match nothing and render a chip
 * nobody can explain.
 */
const readTypes = (filters: CrudFilter[]): TaskType[] => {
  const raw = valueOf(filters, "type", "in") ?? valueOf(filters, "type", "eq");
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  return list.filter(isTaskType);
};
