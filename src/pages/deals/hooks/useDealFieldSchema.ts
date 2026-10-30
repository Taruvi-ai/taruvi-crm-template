import { useMemo } from "react";
import { useList } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import {
  FIELD_DEFINITIONS_RESOURCE,
  FIELD_GROUPS_RESOURCE,
  LOOKUP_PAGE_SIZE,
  POSITION_SORTERS,
} from "../constants";
import type { FieldDefinition, FieldGroup } from "../types";

export type FieldSection = {
  id: string;
  name: string;
  fields: FieldDefinition[];
};

/**
 * The deal record's field layout, read from the database rather than hardcoded:
 * `field_definitions` (module = `deal`) grouped by `field_groups`, both ordered
 * by `position ASC`. 38 rows are seeded, and an admin can
 * rename, hide, require and reorder them — so the page must follow the table.
 *
 * `position` is unique *within a group*, so sections are ordered by the group's
 * own position first.
 */
export const useDealFieldSchema = () => {
  const groupFilters = useMemo<CrudFilter[]>(
    () => [{ field: "module", operator: "eq", value: "deal" }],
    [],
  );

  const definitionFilters = useMemo<CrudFilter[]>(
    () => [
      { field: "module", operator: "eq", value: "deal" },
      { field: "is_enabled", operator: "eq", value: true },
    ],
    [],
  );

  const { result: groupsResult, query: groupsQuery } = useList<FieldGroup>({
    resource: FIELD_GROUPS_RESOURCE,
    filters: groupFilters,
    sorters: POSITION_SORTERS,
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
  });

  const { result: definitionsResult, query: definitionsQuery } =
    useList<FieldDefinition>({
      resource: FIELD_DEFINITIONS_RESOURCE,
      filters: definitionFilters,
      sorters: POSITION_SORTERS,
      pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    });

  /*
   * Keyed on `result.data`, not `result`: Refine hands back a fresh `result`
   * wrapper on every render, so depending on it rebuilt the whole layout on
   * every keystroke of the deal form. The underlying `data` array is the query
   * cache's own reference and only changes when the data does.
   */
  const groupRows = groupsResult?.data;
  const definitionRows = definitionsResult?.data;

  const definitions = useMemo(
    () =>
      (definitionRows ?? []).filter(
        (definition) => definition.field_type !== "hidden",
      ),
    [definitionRows],
  );

  const sections = useMemo<FieldSection[]>(() => {
    const groups = groupRows ?? [];
    const byGroup = new Map<string, FieldDefinition[]>();

    definitions.forEach((definition) => {
      const key = definition.group_id ?? "__ungrouped__";
      const bucket = byGroup.get(key);
      if (bucket) {
        bucket.push(definition);
      } else {
        byGroup.set(key, [definition]);
      }
    });

    const ordered = groups
      .map((group) => ({
        id: group.id,
        name: group.name,
        fields: (byGroup.get(group.id) ?? []).slice().sort(byPosition),
      }))
      .filter((section) => section.fields.length > 0);

    const ungrouped = (byGroup.get("__ungrouped__") ?? []).slice().sort(byPosition);
    if (ungrouped.length > 0) {
      ordered.push({
        id: "__ungrouped__",
        name: "Other Details",
        fields: ungrouped,
      });
    }

    return ordered;
  }, [groupRows, definitions]);

  /** System fields keyed by the real column they point at. */
  const byColumn = useMemo(() => {
    const map = new Map<string, FieldDefinition>();
    definitions.forEach((definition) => {
      if (definition.storage === "column" && definition.column_name) {
        map.set(definition.column_name, definition);
      }
    });
    return map;
  }, [definitions]);

  const labelForColumn = useMemo(
    () =>
      (columnName: string, fallback: string): string =>
        byColumn.get(columnName)?.label ?? fallback,
    [byColumn],
  );

  return {
    sections,
    definitions,
    byColumn,
    labelForColumn,
    isLoading: groupsQuery.isLoading || definitionsQuery.isLoading,
    isError: groupsQuery.isError || definitionsQuery.isError,
    refetch: () => {
      void groupsQuery.refetch();
      void definitionsQuery.refetch();
    },
  };
};

const byPosition = (a: FieldDefinition, b: FieldDefinition): number =>
  (a.position ?? 0) - (b.position ?? 0);
