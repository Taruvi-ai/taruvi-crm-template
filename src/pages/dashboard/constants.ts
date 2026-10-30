import type { CrudSort } from "@refinedev/core";

/** Refine resource names — logical, unprefixed. */
export const CONTACTS_RESOURCE = "contacts";
export const ACCOUNTS_RESOURCE = "accounts";
export const DEALS_RESOURCE = "deals";
export const PIPELINES_RESOURCE = "pipelines";
export const PIPELINE_STAGES_RESOURCE = "pipeline_stages";
export const ACTIVITIES_RESOURCE = "activities";

/** Config tables are small and bounded; one page covers them. */
export const LOOKUP_PAGE_SIZE = 200;

/** How many rows the two feed panels show. */
export const FEED_PAGE_SIZE = 6;

export const POSITION_SORTERS: CrudSort[] = [{ field: "position", order: "asc" }];

export const NEWEST_FIRST: CrudSort[] = [{ field: "created_at", order: "desc" }];

/**
 * Bucket key for rows an aggregate returns with a NULL group value — deals with
 * no stage, or no pipeline. `Map` can hold `null` as a key, but the aggregate
 * returns it as the string `"null"` in some shapes, so normalise to a sentinel.
 */
export const NO_KEY = "__none__";

/** Routes — must match the `resources` entries registered in `src/App.tsx`. */
export const CONTACTS_PATH = "/contacts";
export const ACCOUNTS_PATH = "/accounts";
export const DEALS_PATH = "/deals";
export const CONTACT_CREATE_PATH = "/contacts/create";
export const dealsBoardPath = (pipelineId: string): string =>
  `/deals?pipeline=${encodeURIComponent(pipelineId)}`;
