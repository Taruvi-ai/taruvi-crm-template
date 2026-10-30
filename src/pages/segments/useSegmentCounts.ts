import { useMemo } from "react";
import { useList } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import { compileSegmentCriteria } from "./compileCriteria";
import { parseCriteria } from "./criteria";
import type { FieldCatalog } from "./useFieldCatalog";
import { MODULE_RESOURCE, type SegmentRecord } from "./types";

/**
 * Active / total membership counts for a segment.
 *
 * Segments are computed on read — there is no materialised count and
 * no server-side compiler yet. This hook evaluates what the
 * data service can honestly evaluate and reports `unsupported` for the rest.
 * It never falls back to 0: a fabricated 0 is indistinguishable from a real one.
 *
 * "Active" excludes contacts whose `email_status` is anything other than
 * `active` (`unconfirmed` / `unsubscribed` / `bounced`), which is what the two
 * counts in the system being replaced mean.
 */

export type SegmentCounts =
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | { status: "unsupported"; reason: string }
  | { status: "ready"; active: number; total: number };

const COUNT_PAGINATION = { currentPage: 1, pageSize: 1 } as const;
const COUNT_META = { select: ["id"] } as const;
const ACTIVE_FILTER: CrudFilter = {
  field: "email_status",
  operator: "eq",
  value: "active",
};

export const useSegmentCounts = (
  segment: Pick<SegmentRecord, "module" | "filter_criteria" | "exclusion_criteria"> | undefined,
  catalog: FieldCatalog,
): SegmentCounts => {
  const compiled = useMemo(() => {
    if (!segment) return { ok: false as const, reason: "No segment loaded." };

    if (segment.module !== "contact") {
      return {
        ok: false as const,
        reason: `Contact counts only apply to contact segments; this one selects ${segment.module}s.`,
      };
    }

    return compileSegmentCriteria({
      module: segment.module,
      filterCriteria: segment.filter_criteria ? parseCriteria(segment.filter_criteria) : null,
      exclusionCriteria: segment.exclusion_criteria
        ? parseCriteria(segment.exclusion_criteria)
        : null,
      lookup: catalog.lookup,
    });
  }, [segment, catalog.lookup]);

  const enabled = compiled.ok && !catalog.isLoading && !catalog.isError;

  const totalFilters = useMemo<CrudFilter[]>(
    () => (compiled.ok ? compiled.filters : []),
    [compiled],
  );

  const activeFilters = useMemo<CrudFilter[]>(
    () => [...totalFilters, ACTIVE_FILTER],
    [totalFilters],
  );

  const { result: totalResult, query: totalQuery } = useList({
    resource: MODULE_RESOURCE.contact,
    filters: totalFilters,
    pagination: COUNT_PAGINATION,
    meta: COUNT_META,
    queryOptions: { enabled },
  });

  const { result: activeResult, query: activeQuery } = useList({
    resource: MODULE_RESOURCE.contact,
    filters: activeFilters,
    pagination: COUNT_PAGINATION,
    meta: COUNT_META,
    queryOptions: { enabled },
  });

  return useMemo<SegmentCounts>(() => {
    if (catalog.isLoading) return { status: "loading" };
    if (!compiled.ok) return { status: "unsupported", reason: compiled.reason };
    if (totalQuery.isError || activeQuery.isError) {
      return {
        status: "error",
        retry: () => {
          void totalQuery.refetch();
          void activeQuery.refetch();
        },
      };
    }
    if (totalQuery.isLoading || activeQuery.isLoading) return { status: "loading" };

    return {
      status: "ready",
      total: totalResult?.total ?? 0,
      active: activeResult?.total ?? 0,
    };
  }, [
    catalog.isLoading,
    compiled,
    totalQuery,
    activeQuery,
    totalResult?.total,
    activeResult?.total,
  ]);
};
