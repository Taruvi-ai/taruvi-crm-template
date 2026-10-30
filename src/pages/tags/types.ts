/**
 * Tags — the app's tag vocabulary.
 *
 * Columns:
 * `tags(id, name, description, color, is_active, created_at, updated_at)`
 * with `unique(name)`.
 */
export type Tag = {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  is_active: boolean | null;
  created_at: string;
  updated_at: string;
};

/**
 * Form shape. Deliberately narrower than `Tag` — `id` and `created_at` are
 * never sent by the form (both are DB-supplied).
 */
export type TagFormValues = {
  name: string;
  /**
   * `null` is part of the type on purpose: `description` and `color` are
   * nullable columns, and Refine's form adapter writes the raw record straight
   * into form state on edit — so these really can be `null` at runtime.
   */
  description: string | null;
  /** Hex string, or `""` / `null` for "no colour". Stored as `null` when empty. */
  color: string | null;
  is_active: boolean;
};

/** The payload actually written to the datatable. */
export type TagWriteValues = {
  name: string;
  description: string | null;
  color: string | null;
  is_active: boolean;
};

/**
 * Nullable columns come back from the API as `null`, and Refine's form adapter
 * writes the raw record straight into the form state — so a form value can be
 * `null` even though `TagFormValues` types it as a string. Normalise here, once,
 * rather than in every caller.
 */
export const toWriteValues = (values: TagFormValues): TagWriteValues => {
  const name = (values.name ?? "").trim();
  const description = (values.description ?? "").trim();

  return {
    name,
    description: description ? description : null,
    color: values.color ? values.color : null,
    is_active: Boolean(values.is_active),
  };
};
