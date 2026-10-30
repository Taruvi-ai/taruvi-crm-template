/**
 * Stamps `updated_at` onto an update payload.
 *
 * The tables have no auto-update trigger (trigger DDL is blocked by the SQL
 * analyzer), so `updated_at` only moves if the app sets it.
 */
export const withUpdatedAt = <T extends Record<string, unknown>>(values: T) => ({
  ...values,
  updated_at: new Date().toISOString(),
});
