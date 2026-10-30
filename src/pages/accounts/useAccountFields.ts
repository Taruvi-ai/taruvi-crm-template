import { useMemo } from "react";
import { useList } from "@refinedev/core";

import {
  isRenderableField,
  type FieldDefinition,
  type FieldGroup,
  type FieldGroupWithFields,
} from "./fields";

/**
 * Loads the account field layout.
 *
 * The account form is *defined by data*: `field_groups` (module=`account`) supply
 * the sections, `field_definitions` supply the fields, and both order by
 * `position ASC`. Renaming, hiding, requiring or reordering
 * a field is an admin edit to those rows — it must never require a
 * frontend change, so nothing here enumerates field keys.
 */
export const useAccountFields = () => {
  const filters = useMemo(
    () => [{ field: "module", operator: "eq" as const, value: "account" }],
    [],
  );

  const sorters = useMemo(
    () => [{ field: "position", order: "asc" as const }],
    [],
  );

  const { result: groupResult, query: groupQuery } = useList<FieldGroup>({
    resource: "field_groups",
    filters,
    sorters,
    pagination: { mode: "off" },
  });

  const { result: defResult, query: defQuery } = useList<FieldDefinition>({
    resource: "field_definitions",
    filters,
    sorters,
    pagination: { mode: "off" },
  });

  const groups = useMemo<FieldGroupWithFields[]>(() => {
    const definitions = (defResult?.data ?? []).filter(isRenderableField);
    const byPosition = (a: { position: number }, b: { position: number }) =>
      (a.position ?? 0) - (b.position ?? 0);

    const grouped: FieldGroupWithFields[] = [...(groupResult?.data ?? [])]
      .sort(byPosition)
      .map((group) => ({
        id: group.id,
        name: group.name,
        position: group.position,
        fields: definitions.filter((def) => def.group_id === group.id).sort(byPosition),
      }));

    // Fields can be saved without a group. Surface them rather than dropping them off the page.
    const knownGroupIds = new Set(grouped.map((group) => group.id));
    const ungrouped = definitions
      .filter((def) => !def.group_id || !knownGroupIds.has(def.group_id))
      .sort(byPosition);

    if (ungrouped.length > 0) {
      grouped.push({
        id: null,
        name: "Other Fields",
        position: Number.MAX_SAFE_INTEGER,
        fields: ungrouped,
      });
    }

    return grouped.filter((group) => group.fields.length > 0);
  }, [groupResult?.data, defResult?.data]);

  const fields = useMemo(
    () => groups.flatMap((group) => group.fields),
    [groups],
  );

  return {
    groups,
    fields,
    isLoading: groupQuery.isLoading || defQuery.isLoading,
    isError: groupQuery.isError || defQuery.isError,
    refetch: () => {
      void groupQuery.refetch();
      void defQuery.refetch();
    },
  };
};
