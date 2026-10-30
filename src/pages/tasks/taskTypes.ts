/**
 * The task type vocabulary, for the Tasks module.
 *
 * **This file declares nothing.** The vocabulary is canonical in
 * `src/utils/taskTypes.ts` because the shared record panel
 * (`src/components/record-tasks/`) needs the same words, colours and rules, and
 * a shared component must not import from a page. Two lists of one concept —
 * two labels for `sms`, two colours for `call` — is exactly the confusion
 * the activities/tasks merge set out to remove, so there is one list and both surfaces re-export
 * it.
 *
 * Add a type, a label or a per-type rule in `src/utils/taskTypes.ts`; both
 * surfaces pick it up with no edit here.
 */

export * from "../../utils/taskTypes";
