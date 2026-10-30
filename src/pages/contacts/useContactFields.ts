/**
 * Loads the contact field layout from the database.
 *
 * The contact record is rendered entirely from `field_definitions` (module =
 * `contact`) bucketed into `field_groups`, both ordered by `position ASC`.
 * Nothing about the field list is hardcoded: the definitions are seeded once
 * and admins rename, hide, require and reorder them afterwards.
 */

import { useMemo } from "react";
import { useList } from "@refinedev/core";
import type {
  FieldDefinition,
  FieldGroup,
  ResolvedFieldGroup,
} from "./types";

/** One page big enough for every definition the app can realistically hold. */
const ALL_ROWS = { currentPage: 1, pageSize: 500 } as const;

const GROUP_SORTERS = [{ field: "position", order: "asc" as const }];
const FIELD_SORTERS = [
  { field: "position", order: "asc" as const },
  { field: "label", order: "asc" as const },
];

export type UseContactFieldsResult = {
  /** Every group in `position` order — flat and repeatable alike, for layout. */
  groups: ResolvedFieldGroup[];
  /** Every enabled, non-hidden field, flattened in render order. */
  fields: FieldDefinition[];
  /**
   * Only the groups whose values live on the `contacts` row itself — a real
   * column or a `custom_fields` key.
   */
  flatGroups: ResolvedFieldGroup[];
  /**
   * Groups with `is_repeatable = true`: their values live in
   * `field_group_entries` / `field_group_entry_values`, one instance per row.
   */
  repeatableGroups: ResolvedFieldGroup[];
  /**
   * The flatten of `flatGroups` — **the only field list a create/edit form may
   * validate or write from.**
   *
   * Using `fields` there is the sharpest bug in this feature: an `is_required`
   * field inside a repeatable group would make contact creation permanently
   * unsatisfiable (the form renders no control for it), and
   * `buildValuesPayload` would write entry fields straight back into
   * `contacts.custom_fields`, resurrecting the flat storage repeatable groups
   * exist to retire.
   */
  flatFields: FieldDefinition[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
};

export const useContactFields = (): UseContactFieldsResult => {
  const groupFilters = useMemo(
    () => [{ field: "module", operator: "eq" as const, value: "contact" }],
    [],
  );

  const definitionFilters = useMemo(
    () => [
      { field: "module", operator: "eq" as const, value: "contact" },
      { field: "is_enabled", operator: "eq" as const, value: true },
    ],
    [],
  );

  const groupsQuery = useList<FieldGroup>({
    resource: "field_groups",
    filters: groupFilters,
    sorters: GROUP_SORTERS,
    pagination: ALL_ROWS,
  });

  const definitionsQuery = useList<FieldDefinition>({
    resource: "field_definitions",
    filters: definitionFilters,
    sorters: FIELD_SORTERS,
    pagination: ALL_ROWS,
  });

  const groups = groupsQuery.result?.data;
  const definitions = definitionsQuery.result?.data;

  const resolved = useMemo<ResolvedFieldGroup[]>(() => {
    if (!definitions) return [];

    const byGroup = new Map<string, FieldDefinition[]>();
    const ungrouped: FieldDefinition[] = [];

    for (const definition of definitions) {
      // `hidden` is a storage-only field type — never rendered on the record.
      if (definition.field_type === "hidden") continue;

      const groupId =
        typeof definition.group_id === "string"
          ? definition.group_id
          : (definition.group_id as { id?: string } | null)?.id ?? null;

      if (!groupId) {
        ungrouped.push(definition);
        continue;
      }
      const bucket = byGroup.get(groupId);
      if (bucket) bucket.push(definition);
      else byGroup.set(groupId, [definition]);
    }

    const ordered: ResolvedFieldGroup[] = (groups ?? [])
      .map((group) => ({ group, fields: byGroup.get(group.id) ?? [] }))
      .filter((entry) => entry.fields.length > 0);

    // Fields created without a group still have to be reachable.
    if (ungrouped.length > 0) {
      ordered.push({ group: null, fields: ungrouped });
    }

    return ordered;
  }, [groups, definitions]);

  const allFields = useMemo(
    () => resolved.flatMap((entry) => entry.fields),
    [resolved],
  );

  const flatGroups = useMemo(
    () => resolved.filter((entry) => !entry.group?.is_repeatable),
    [resolved],
  );

  const repeatableGroups = useMemo(
    () => resolved.filter((entry) => Boolean(entry.group?.is_repeatable)),
    [resolved],
  );

  const flatFields = useMemo(
    () => flatGroups.flatMap((entry) => entry.fields),
    [flatGroups],
  );

  return {
    groups: resolved,
    fields: allFields,
    flatGroups,
    repeatableGroups,
    flatFields,
    isLoading: groupsQuery.query.isLoading || definitionsQuery.query.isLoading,
    isError: groupsQuery.query.isError || definitionsQuery.query.isError,
    refetch: () => {
      void groupsQuery.query.refetch();
      void definitionsQuery.query.refetch();
    },
  };
};
