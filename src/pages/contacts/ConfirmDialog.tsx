/**
 * Moved to `src/components/ConfirmDialog.tsx` so the shared repeatable-group
 * section (`src/components/field-entries/`) can use it without a
 * `src/components → src/pages` import, which would be backwards.
 *
 * Re-exported here so every existing `./ConfirmDialog` import in this module
 * keeps working unchanged — the same trick `fieldValues.ts` already uses.
 */
export { ConfirmDialog } from "../../components/ConfirmDialog";
export type { ConfirmDialogProps } from "../../components/ConfirmDialog";
