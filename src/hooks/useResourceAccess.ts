import { useCan, useResourceParams } from "@refinedev/core";

/**
 * What the signed-in role may do to a resource, for gating hand-rolled controls.
 *
 * ## Why this exists
 *
 * Refine's own `<CreateButton>` / `<EditButton>` / `<DeleteButton>` ask Cerbos
 * themselves, so anything built from those is already gated. Every list page in
 * this app builds its row actions from `GridActionsCellItem` with a plain
 * `onClick` instead — which is the right component for a DataGrid actions column
 * but asks nothing. The result was a role with only `read` on `tags` still
 * seeing pencil and bin icons on every row. This hook is what those columns call.
 *
 * ## One check per resource, not one per row
 *
 * Deliberate. The policies are a plain role matrix (`admin` / `user`) with no
 * record conditions, so a per-row check would evaluate the *same* rule to the
 * same answer for every row. Asking once per resource is identical in outcome
 * and one request instead of N. If a policy ever gains a record condition
 * (e.g. ownership), this would need to send the row's attributes per check.
 *
 * ## Loading
 *
 * Controls stay visible until Cerbos explicitly says `false`, matching what
 * Refine's own buttons do. Defaulting to hidden would flash an empty actions
 * column on every page load for the roles that *do* have access, and this is UI
 * shaping rather than a security boundary — the API is what must refuse a write.
 */
export type ResourceAccess = {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canShow: boolean;
  isLoading: boolean;
};

/**
 * Width for an actions column holding `count` icon buttons.
 *
 * The column has to shrink when actions are gated away, or a read-only role
 * gets a wide empty gutter at the end of every row. The floor keeps the
 * "Actions" header from truncating. At zero, drop the column instead.
 */
export const actionsColumnWidth = (count: number): number =>
  Math.max(78, 20 + count * 45);

export const useResourceAccess = (resourceName?: string): ResourceAccess => {
  // No argument = the resource that owns the current route. Pass a name for a
  // panel showing some other resource's rows, e.g. list memberships on a
  // list's show page.
  const { resource } = useResourceParams({ resource: resourceName });

  const params = resource ? { resource } : undefined;
  const name = resource?.name;
  const queryOptions = { enabled: Boolean(name) };

  const create = useCan({ resource: name, action: "create", params, queryOptions });
  const edit = useCan({ resource: name, action: "edit", params, queryOptions });
  const remove = useCan({ resource: name, action: "delete", params, queryOptions });
  const show = useCan({ resource: name, action: "show", params, queryOptions });

  return {
    canCreate: create.data?.can !== false,
    canEdit: edit.data?.can !== false,
    canDelete: remove.data?.can !== false,
    canShow: show.data?.can !== false,
    isLoading:
      create.isLoading || edit.isLoading || remove.isLoading || show.isLoading,
  };
};
