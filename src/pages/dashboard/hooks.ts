import { useMemo } from "react";
import { useList } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import { useDealStatuses } from "../../hooks/useLookup";
import {
  ACCOUNTS_RESOURCE,
  ACTIVITIES_RESOURCE,
  CONTACTS_RESOURCE,
  DEALS_RESOURCE,
  FEED_PAGE_SIZE,
  LOOKUP_PAGE_SIZE,
  NEWEST_FIRST,
  NO_KEY,
  PIPELINES_RESOURCE,
  PIPELINE_STAGES_RESOURCE,
  POSITION_SORTERS,
} from "./constants";
import { toNumber } from "./format";
import type {
  AggregateRow,
  DashboardActivity,
  DashboardContact,
  DealOutcome,
  Pipeline,
  PipelineStage,
  StageRollup,
} from "./types";

/* --------------------------------------------------------------- row counts */

/**
 * A total without the rows. `pageSize: 1` still returns the full `total`, so this
 * costs one row instead of the table.
 */
const useRowCount = (resource: string) => {
  const { result, query } = useList({
    resource,
    pagination: { currentPage: 1, pageSize: 1 },
    errorNotification: false,
  });

  return {
    count: query.isError ? null : (result?.total ?? 0),
    isLoading: query.isLoading,
    isError: query.isError,
  };
};

export const useContactCount = () => useRowCount(CONTACTS_RESOURCE);
export const useAccountCount = () => useRowCount(ACCOUNTS_RESOURCE);

/* ----------------------------------------------------- deals, by outcome */

const readCount = (row: AggregateRow): number =>
  toNumber(row.count ?? row["count(*)"]) ?? 0;

const readSum = (row: AggregateRow): number =>
  toNumber(row.total_amount ?? row.sum_amount ?? row.sum) ?? 0;

/**
 * Deal counts and pipeline value, split by status **outcome** (open / won /
 * lost), aggregated in the database.
 *
 * The database groups by `status_id`; each group is then folded into its
 * status's `outcome` through `useDealStatuses().outcomeOf`. Status names are
 * user data ("Won – paid", "Lost – price") and several statuses may share an
 * outcome, so the fold sums them. A deal with no status, or one whose status
 * row is gone, counts toward `totalCount` but toward no outcome.
 *
 * Two queries rather than one multi-aggregate call: `count(*) + groupBy` and
 * `sum(amount) + groupBy` are each the exact shape the Deals board already runs
 * in production. Combining them into one `aggregate: [count, sum]` is untested
 * against this backend, and if it were refused both numbers would vanish
 * together instead of degrading independently.
 */
export const useDealStatusRollup = () => {
  const counts = useList<AggregateRow>({
    resource: DEALS_RESOURCE,
    meta: { aggregate: ["count(*)"], groupBy: ["status_id"] },
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    errorNotification: false,
    queryOptions: { retry: false },
  });

  const sums = useList<AggregateRow>({
    resource: DEALS_RESOURCE,
    meta: { aggregate: ["sum(amount) as total_amount"], groupBy: ["status_id"] },
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    errorNotification: false,
    queryOptions: { retry: false },
  });

  const statuses = useDealStatuses();
  const { outcomeOf } = statuses;

  const countRows = counts.result?.data;
  const sumRows = sums.result?.data;

  const { byOutcome, totalCount } = useMemo(() => {
    const map = new Map<DealOutcome | typeof NO_KEY, { count: number; amount: number }>();
    const bucketOf = (row: AggregateRow) =>
      outcomeOf(row.status_id ? String(row.status_id) : null) ?? NO_KEY;
    let total = 0;

    (countRows ?? []).forEach((row) => {
      const key = bucketOf(row);
      const existing = map.get(key) ?? { count: 0, amount: 0 };
      const count = readCount(row);
      total += count;
      map.set(key, { ...existing, count: existing.count + count });
    });

    (sumRows ?? []).forEach((row) => {
      const key = bucketOf(row);
      const existing = map.get(key) ?? { count: 0, amount: 0 };
      map.set(key, { ...existing, amount: existing.amount + readSum(row) });
    });

    return { byOutcome: map, totalCount: total };
  }, [countRows, sumRows, outcomeOf]);

  // Without the status list no group can be placed in an outcome, so a failed
  // lookup must read as "unavailable", never as zero.
  const countsFailed = counts.query.isError || statuses.isError;
  const sumsFailed = sums.query.isError || statuses.isError;

  return {
    countFor: (outcome: DealOutcome): number | null =>
      countsFailed ? null : (byOutcome.get(outcome)?.count ?? 0),
    amountFor: (outcome: DealOutcome): number | null =>
      sumsFailed ? null : (byOutcome.get(outcome)?.amount ?? 0),
    /** Deals in any status — drives the "no deals at all" empty state. */
    totalCount: counts.query.isError ? null : totalCount,
    isLoading:
      counts.query.isLoading || sums.query.isLoading || statuses.isLoading,
    countsFailed,
    sumsFailed,
  };
};

/* ------------------------------------------------------------- pipelines */

export const usePipelines = () => {
  const { result, query } = useList<Pipeline>({
    resource: PIPELINES_RESOURCE,
    sorters: POSITION_SORTERS,
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
  });

  return {
    pipelines: result?.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

/**
 * Per-stage count and value for one pipeline.
 *
 * The two aggregates are joined onto the stage list client-side so a stage with
 * no deals still renders a row at 0 — a gap in the funnel is information, and
 * dropping empty stages would hide it.
 */
export const useStageRollup = (pipelineId: string | null) => {
  const enabled = Boolean(pipelineId);

  const stageFilters = useMemo<CrudFilter[]>(
    () =>
      pipelineId ? [{ field: "pipeline_id", operator: "eq", value: pipelineId }] : [],
    [pipelineId],
  );

  const stages = useList<PipelineStage>({
    resource: PIPELINE_STAGES_RESOURCE,
    filters: stageFilters,
    sorters: POSITION_SORTERS,
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    queryOptions: { enabled },
  });

  const counts = useList<AggregateRow>({
    resource: DEALS_RESOURCE,
    filters: stageFilters,
    meta: { aggregate: ["count(*)"], groupBy: ["stage_id"] },
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    errorNotification: false,
    queryOptions: { enabled, retry: false },
  });

  const sums = useList<AggregateRow>({
    resource: DEALS_RESOURCE,
    filters: stageFilters,
    meta: { aggregate: ["sum(amount) as total_amount"], groupBy: ["stage_id"] },
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    errorNotification: false,
    queryOptions: { enabled, retry: false },
  });

  const rollups = useMemo<StageRollup[]>(() => {
    const countByStage = new Map<string, number>();
    (counts.result?.data ?? []).forEach((row) => {
      countByStage.set(row.stage_id ? String(row.stage_id) : NO_KEY, readCount(row));
    });

    const amountByStage = new Map<string, number>();
    (sums.result?.data ?? []).forEach((row) => {
      amountByStage.set(row.stage_id ? String(row.stage_id) : NO_KEY, readSum(row));
    });

    return (stages.result?.data ?? []).map((stage) => ({
      stage,
      count: counts.query.isError ? 0 : (countByStage.get(stage.id) ?? 0),
      amount: sums.query.isError ? null : (amountByStage.get(stage.id) ?? 0),
    }));
  }, [stages.result, counts.result, sums.result, counts.query.isError, sums.query.isError]);

  return {
    rollups,
    isLoading: enabled && (stages.query.isLoading || counts.query.isLoading),
    isError: stages.query.isError,
    countsFailed: counts.query.isError,
    refetch: stages.query.refetch,
  };
};

/* ----------------------------------------------------------------- feeds */

export const useRecentContacts = () => {
  const { result, query } = useList<DashboardContact>({
    resource: CONTACTS_RESOURCE,
    sorters: NEWEST_FIRST,
    pagination: { currentPage: 1, pageSize: FEED_PAGE_SIZE },
    errorNotification: false,
  });

  return {
    contacts: result?.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

export const useRecentActivity = () => {
  const { result, query } = useList<DashboardActivity>({
    resource: ACTIVITIES_RESOURCE,
    sorters: NEWEST_FIRST,
    pagination: { currentPage: 1, pageSize: FEED_PAGE_SIZE },
    errorNotification: false,
  });

  return {
    activities: result?.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};
