import { useMemo } from "react";
import { useList } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import {
  DEALS_RESOURCE,
  LOOKUP_PAGE_SIZE,
  PIPELINES_RESOURCE,
  PIPELINE_STAGES_RESOURCE,
  POSITION_SORTERS,
} from "../constants";
import type { AggregateRow, Pipeline, PipelineStage } from "../types";
import { toNumber } from "../utils";

const NO_KEY = "__none__";

/**
 * Shared empty results. `?? []` would hand a *new* array to consumers on every
 * render while a query is loading, which is enough to defeat `React.memo` on the
 * form rows that receive these lists.
 */
const NO_PIPELINES: Pipeline[] = [];
const NO_STAGES: PipelineStage[] = [];

/** All pipelines, ordered by `position ASC`. */
export const usePipelines = () => {
  const { result, query } = useList<Pipeline>({
    resource: PIPELINES_RESOURCE,
    sorters: POSITION_SORTERS,
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
  });

  return {
    pipelines: result?.data ?? NO_PIPELINES,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    refetch: query.refetch,
  };
};

/**
 * Deal count per pipeline for the switcher, computed in the database with
 * `aggregate` + `groupBy` — never by pulling deals into the browser to count
 * them. The `null` bucket is the deals with no pipeline at all.
 */
export const usePipelineDealCounts = () => {
  const { result, query } = useList<AggregateRow>({
    resource: DEALS_RESOURCE,
    meta: {
      aggregate: ["count(*)"],
      groupBy: ["pipeline_id"],
    },
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    errorNotification: false,
    queryOptions: { retry: false },
  });

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    (result?.data ?? []).forEach((row) => {
      const id = row.pipeline_id ? String(row.pipeline_id) : NO_KEY;
      map.set(id, toNumber(row.count) ?? 0);
    });
    return map;
  }, [result]);

  return {
    countFor: (pipelineId: string | null): number | null =>
      query.isError ? null : (counts.get(pipelineId ?? NO_KEY) ?? 0),
    isLoading: query.isLoading,
    isError: query.isError,
  };
};

/** Stages of one pipeline, ordered by `position ASC` (integer). */
export const usePipelineStages = (pipelineId: string | null) => {
  const filters = useMemo<CrudFilter[]>(
    () =>
      pipelineId
        ? [{ field: "pipeline_id", operator: "eq", value: pipelineId }]
        : [],
    [pipelineId],
  );

  const { result, query } = useList<PipelineStage>({
    resource: PIPELINE_STAGES_RESOURCE,
    filters,
    sorters: POSITION_SORTERS,
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    queryOptions: { enabled: Boolean(pipelineId) },
  });

  return {
    stages: pipelineId ? (result?.data ?? NO_STAGES) : NO_STAGES,
    isLoading: Boolean(pipelineId) && query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};

/** Every stage — a name lookup for the list view, not a filter. */
export const useAllStages = () => {
  const { result } = useList<PipelineStage>({
    resource: PIPELINE_STAGES_RESOURCE,
    sorters: POSITION_SORTERS,
    pagination: { currentPage: 1, pageSize: 500 },
  });

  return useMemo(() => {
    const map = new Map<string, PipelineStage>();
    (result?.data ?? []).forEach((stage) => map.set(stage.id, stage));
    return map;
  }, [result]);
};

/**
 * Summed `deals.amount` per stage for the column headers.
 *
 * Aggregation runs server-side under the same filters as the board. If the
 * backend refuses the combination (full-text search and aggregation can't
 * always be mixed), the hook reports `isError` and the header falls back to the
 * count alone — showing a wrong total would be worse than showing none.
 */
export const useStageAmountTotals = (
  pipelineId: string | null,
  extraFilters: CrudFilter[],
) => {
  const filters = useMemo<CrudFilter[]>(
    () => [
      pipelineId
        ? { field: "pipeline_id", operator: "eq", value: pipelineId }
        : { field: "pipeline_id", operator: "null", value: true },
      ...extraFilters,
    ],
    [pipelineId, extraFilters],
  );

  const { result, query } = useList<AggregateRow>({
    resource: DEALS_RESOURCE,
    filters,
    meta: {
      aggregate: ["sum(amount) as total_amount"],
      groupBy: ["stage_id"],
    },
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    errorNotification: false,
    queryOptions: { retry: false },
  });

  const totals = useMemo(() => {
    const map = new Map<string, number>();
    (result?.data ?? []).forEach((row) => {
      const id = row.stage_id ? String(row.stage_id) : NO_KEY;
      map.set(id, toNumber(row.total_amount ?? row.sum_amount) ?? 0);
    });
    return map;
  }, [result]);

  return {
    amountFor: (stageId: string | null): number | null => {
      if (query.isError) return null;
      return totals.get(stageId ?? NO_KEY) ?? 0;
    },
    isError: query.isError,
  };
};
