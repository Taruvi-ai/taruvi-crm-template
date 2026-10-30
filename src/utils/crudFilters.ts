import type { CrudFilter } from "@refinedev/core";

/**
 * Filter `activities.record_id` (or any column the API reserves) by a single id.
 *
 * **The bug this fixes.** A plain `eq` filter serialises to a flat query param
 * — `?record_id=<uuid>` — and the datatable API reads `record_id` as *"fetch the
 * record with this id"* rather than as a column filter. Every `activities`
 * query on a contact came back `404 No record with id=<contact id>`: three red
 * toasts and a dead activity timeline, for a query that was perfectly valid.
 *
 * `activities.record_id` is a real column (polymorphic, no FK).
 * The collision is with a reserved *parameter name*, not with our data,
 * so renaming the column to dodge it would be the tail wagging the dog.
 *
 * **Why `in` and not a wrapper.** The obvious fix — wrapping the list in an
 * `and` group to force the provider's JSON `?filters=[…]` encoding — does
 * nothing: the provider's `collectFlatLeaves` flattens `and` groups back into
 * flat params and only falls back to JSON when it meets an `or`. Faking an `or`
 * would work but reads as a lie about the query's shape. The `in` operator
 * instead serialises to `record_id__in=<uuid>` — a different, unreserved
 * parameter name — and a one-element `in` is exactly equivalent to `eq`.
 * The deals board already filtered this column with `in` and was the one
 * activities query that never 404'd, which is what pointed at the cause.
 */
export const recordIdFilter = (recordId: string): CrudFilter => ({
  field: "record_id",
  operator: "in",
  value: [recordId],
});

/**
 * Match rows whose PostgreSQL array column contains `value`.
 *
 * `aelement` is the provider's pass-through name for `= ANY(column)` — it is in
 * `@taruvi/refine-providers`' operator map but not in Refine's own `CrudOperator`
 * union, which only knows the portable operators. The cast is the whole point of
 * this helper: it keeps the one unavoidable lie about the type in a single
 * documented place instead of at every call site.
 *
 * `undefined` clears the filter, matching how Refine's `setFilters` drops a
 * filter whose value is `undefined`.
 */
export const arrayContainsFilter = (
  field: string,
  value: string | undefined,
): CrudFilter =>
  ({
    field,
    operator: "aelement",
    value: value || undefined,
  }) as unknown as CrudFilter;
