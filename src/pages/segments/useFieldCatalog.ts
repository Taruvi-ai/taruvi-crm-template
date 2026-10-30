import { useMemo } from "react";
import { useList } from "@refinedev/core";
import type { CrudFilter, CrudSort } from "@refinedev/core";
import { useLookup, type LookupOption } from "../../hooks/useLookup";
import { useTeamMemberDirectory } from "../../hooks/useTeamMembers";
import { referenceSourceOf, type ReferenceSource } from "./references";
import type {
  ConditionObject,
  FieldDefinition,
  FieldGroup,
  SegmentField,
  SegmentModule,
} from "./types";

/**
 * The condition builder's field picker is driven entirely by
 * `field_definitions` — every field the app has, `storage=column` and
 * `storage=jsonb` alike. Nothing about the field list is hardcoded here, so an
 * admin who renames, hides or adds a field sees that immediately in the
 * builder.
 *
 * The seed is 158 definitions, so this is one small
 * config read shared by every segment page through react-query's cache.
 *
 * Reference fields (deal status, industry, account type, lead source, owner —
 * see `references.ts`) get their choices from the referenced table instead of
 * `options.choices`: the pick lists and the team directory. Conditions store
 * the row id; `valueLabel` turns it back into the name for display.
 */

const POSITION_SORT: CrudSort[] = [{ field: "position", order: "asc" }];
const FIELD_PAGINATION = { currentPage: 1, pageSize: 500 } as const;
const GROUP_PAGINATION = { currentPage: 1, pageSize: 100 } as const;

export type CatalogField = SegmentField & {
  /**
   * The Autocomplete's `groupBy` header. Reads `"Locations (repeats)"` for a
   * repeatable group, so the one place a user picks a field already tells them
   * the field belongs to 0..n instances rather than to the contact — the
   * semantics arrive with the header, before any operator is chosen.
   */
  groupName: string;
  groupPosition: number;
};

/** Fallback noun when a repeatable group was saved without an `item_label`. */
const DEFAULT_INSTANCE_NOUN = "entry";

export type FieldCatalog = {
  fieldsFor: (object: ConditionObject) => CatalogField[];
  lookup: (object: ConditionObject, fieldKey: string) => CatalogField | undefined;
  /**
   * Active choices for a reference field, as `{ id, label }`; `null` for any
   * other field (which keeps using `options.choices`).
   */
  referenceOptionsFor: (definition: CatalogField | undefined) => LookupOption[] | null;
  /**
   * A stored value as a person reads it — the name behind a reference id
   * (inactive rows included), otherwise the value itself.
   */
  valueLabel: (definition: CatalogField | undefined, value: unknown) => string;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
};

export const useFieldCatalog = (): FieldCatalog => {
  const fieldFilters = useMemo<CrudFilter[]>(
    () => [{ field: "is_enabled", operator: "eq", value: true }],
    [],
  );

  const { result: fieldResult, query: fieldQuery } = useList<FieldDefinition>({
    resource: "field_definitions",
    filters: fieldFilters,
    sorters: POSITION_SORT,
    pagination: FIELD_PAGINATION,
  });

  const { result: groupResult, query: groupQuery } = useList<FieldGroup>({
    resource: "field_groups",
    sorters: POSITION_SORT,
    pagination: GROUP_PAGINATION,
  });

  const byModule = useMemo(() => {
    const groups = new Map<string, FieldGroup>();
    for (const group of groupResult?.data ?? []) groups.set(group.id, group);

    const index: Record<ConditionObject, CatalogField[]> = {
      contact: [],
      account: [],
      deal: [],
    };

    for (const definition of fieldResult?.data ?? []) {
      const bucket = index[definition.module as SegmentModule];
      if (!bucket) continue;

      const group = definition.group_id ? groups.get(definition.group_id) : undefined;
      const isRepeatable = group?.is_repeatable === true;
      const groupLabel =
        group?.name ?? (definition.source === "system" ? "Standard fields" : "Other fields");

      bucket.push({
        ...definition,
        isRepeatable,
        groupId: group?.id ?? null,
        instanceNoun: (isRepeatable ? group?.item_label : null) || DEFAULT_INSTANCE_NOUN,
        groupLabel,
        groupName: isRepeatable ? `${groupLabel} (repeats)` : groupLabel,
        // System fields carry no group; float them to the top of the picker.
        groupPosition: group ? group.position + 1 : 0,
      });
    }

    for (const fields of Object.values(index)) {
      fields.sort(
        (a, b) =>
          a.groupPosition - b.groupPosition ||
          a.position - b.position ||
          a.label.localeCompare(b.label),
      );
    }

    return index;
  }, [fieldResult?.data, groupResult?.data]);

  const dealStatuses = useLookup("deal_statuses");
  const industries = useLookup("industries");
  const accountTypes = useLookup("account_types");
  const leadSources = useLookup("lead_sources");
  const teamMembers = useTeamMemberDirectory();

  const references = useMemo(() => {
    const sources: Record<
      ReferenceSource,
      { options: LookupOption[]; labelFor: (id?: string | null) => string }
    > = {
      deal_statuses: dealStatuses,
      industries,
      account_types: accountTypes,
      lead_sources: leadSources,
      team_members: teamMembers,
    };

    return {
      optionsFor: (definition: CatalogField | undefined) => {
        const source = referenceSourceOf(definition);
        return source ? sources[source].options : null;
      },
      labelFor: (definition: CatalogField | undefined, value: unknown) => {
        const raw = value == null ? "" : String(value);
        const source = referenceSourceOf(definition);
        if (!source || raw === "") return raw;
        return sources[source].labelFor(raw) || raw;
      },
    };
  }, [dealStatuses, industries, accountTypes, leadSources, teamMembers]);

  const keyIndex = useMemo(() => {
    const map = new Map<string, CatalogField>();
    for (const [object, fields] of Object.entries(byModule)) {
      for (const field of fields) map.set(`${object}:${field.field_key}`, field);
    }
    return map;
  }, [byModule]);

  return useMemo(
    () => ({
      fieldsFor: (object) => byModule[object] ?? [],
      lookup: (object, fieldKey) => keyIndex.get(`${object}:${fieldKey}`),
      referenceOptionsFor: references.optionsFor,
      valueLabel: references.labelFor,
      isLoading: fieldQuery.isLoading || groupQuery.isLoading,
      isError: fieldQuery.isError || groupQuery.isError,
      refetch: () => {
        void fieldQuery.refetch();
        void groupQuery.refetch();
      },
    }),
    [byModule, keyIndex, references, fieldQuery, groupQuery],
  );
};
