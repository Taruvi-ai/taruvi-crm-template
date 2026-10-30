import { useMemo } from "react";
import { useList } from "@refinedev/core";
import { CONTACT_TAGS_RESOURCE } from "./constants";

/**
 * How many contacts carry each tag.
 *
 * **One** request for the whole table, not one per row: `contact_tags` is
 * aggregated server-side with `count(*)` grouped by `tag_id`, so the response
 * carries one row per *used* tag. Tags with no row are unused — which is the
 * number the tag list exists to surface (a long-lived CRM accumulates many
 * tags nobody applies any more).
 */

type TagUsageRow = {
  tag_id?: string | null;
  count?: number | string | null;
};

/**
 * Upper bound on the number of *used* tags we will read in one page. A tag
 * vocabulary is admin-managed and small (56 in the live instance), so this is
 * generous — but if an app ever exceeds it the counts would be silently
 * partial, so `isComplete` reports that instead of showing wrong numbers.
 */
export const TAG_USAGE_MAX_GROUPS = 500;

// Module-level so the object identity is stable across renders — an inline
// `meta` would change the query key on every render and refetch forever.
const USAGE_META = {
  aggregate: ["count(*)"],
  groupBy: ["tag_id"],
};

const USAGE_PAGINATION = {
  currentPage: 1,
  pageSize: TAG_USAGE_MAX_GROUPS,
};

export type TagUsageCounts = {
  /** tag id → number of contacts carrying it. Absent id means zero. */
  usageByTagId: Map<string, number>;
  /** Ids of every tag used by at least one contact, for the usage filter. */
  usedTagIds: string[];
  isLoading: boolean;
  isError: boolean;
  /** `false` when the aggregate hit the page cap and the map may be partial. */
  isComplete: boolean;
  refetch: () => void;
};

export const useTagUsageCounts = (): TagUsageCounts => {
  const { result, query } = useList<TagUsageRow>({
    resource: CONTACT_TAGS_RESOURCE,
    pagination: USAGE_PAGINATION,
    meta: USAGE_META,
  });

  const rows = result.data;

  const { usageByTagId, usedTagIds } = useMemo(() => {
    const map = new Map<string, number>();
    const ids: string[] = [];

    for (const row of rows ?? []) {
      const tagId = row?.tag_id;
      if (!tagId) continue;
      const count = Number(row.count ?? 0);
      map.set(String(tagId), Number.isFinite(count) ? count : 0);
      ids.push(String(tagId));
    }

    return { usageByTagId: map, usedTagIds: ids };
  }, [rows]);

  return {
    usageByTagId,
    usedTagIds,
    isLoading: query.isLoading,
    isError: query.isError,
    // A full page back means there may be more groups than we asked for.
    isComplete: !query.isError && (rows?.length ?? 0) < TAG_USAGE_MAX_GROUPS,
    refetch: query.refetch,
  };
};
