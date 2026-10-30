import { useEffect, useMemo, useState } from "react";
import { useDelete, useInvalidate } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ViewKanbanRoundedIcon from "@mui/icons-material/ViewKanbanRounded";
import ViewListRoundedIcon from "@mui/icons-material/ViewListRounded";
import { ListPageShell } from "../../components/ListPageShell";
import {
  DEALS_RESOURCE,
  DEAL_OUTCOME_OPTIONS,
  EM_DASH,
  NO_MATCH_ID,
  NO_PIPELINE,
  PIPELINES_RESOURCE,
  dealOutcomeLabel,
  isDealOutcome,
} from "./constants";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { DealsListView } from "./components/DealsListView";
import { EmptyState } from "./components/EmptyState";
import { KanbanBoard } from "./components/KanbanBoard";
import { PipelineDialog } from "./components/PipelineDialog";
import { PipelineSwitcher } from "./components/PipelineSwitcher";
import { useDealStatuses } from "../../hooks/useLookup";
import { useResourceAccess } from "../../hooks/useResourceAccess";
import { useBoardParams } from "./hooks/useBoardParams";
import { useDebouncedValue } from "./hooks/useDebouncedValue";
import { useOwnerDirectory } from "./hooks/useOwnerDirectory";
import {
  useAllStages,
  usePipelineDealCounts,
  usePipelineStages,
  usePipelines,
} from "./hooks/usePipelineData";
import type { Pipeline } from "./types";

/**
 * Deals — kanban board (primary) with a list toggle.
 *
 * The board has a pipeline
 * switcher with deal counts, colour-banded stage columns carrying a count and a
 * summed value, drag-and-drop between stages, stage and pipeline management, and
 * filters for Deal Owner and Status plus free-text search.
 *
 * The Status filter is by *outcome* (open / won / lost), not by status name:
 * statuses are a user-managed pick list, so "Won" means every status whose
 * outcome is won ("Won", "Won – paid", …). The URL keeps the outcome
 * (`?status=won`), so links into the board survive statuses being renamed.
 *
 * There is deliberately **no Tags filter** — deal tagging has no table in
 * the schema, so the control would be a lie.
 */
export const DealList = () => {
  const params = useBoardParams();
  const invalidate = useInvalidate();

  const [searchInput, setSearchInput] = useState(params.search);
  const debouncedSearch = useDebouncedValue(searchInput, 400);

  useEffect(() => {
    if (debouncedSearch !== params.search) {
      params.setSearch(debouncedSearch || null);
    }
    // `params.search` is intentionally not a dependency: this effect pushes the
    // input into the URL, it doesn't pull from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const { pipelines, isLoading: pipelinesLoading, refetch: refetchPipelines } =
    usePipelines();
  const { countFor } = usePipelineDealCounts();
  const owners = useOwnerDirectory();
  const statuses = useDealStatuses();
  const allStages = useAllStages();

  /**
   * Building pipelines is *configuration*, gated separately from working
   * the deals on the board. A user has full CRUD on `deals` and none on
   * `pipelines`, so they drag cards freely but never add, rename or delete a
   * pipeline. Read from Cerbos rather than the role, so the UI can't disagree
   * with what the API will accept.
   */
  const pipelineAccess = useResourceAccess("pipelines");

  const [pipelineDialog, setPipelineDialog] = useState<{
    open: boolean;
    pipeline: Pipeline | null;
  }>({ open: false, pipeline: null });
  const [pendingPipelineDelete, setPendingPipelineDelete] =
    useState<Pipeline | null>(null);
  const { mutate: deletePipeline, mutation: deletePipelineMutation } =
    useDelete();

  const unassignedCount = countFor(null) ?? 0;

  /** URL wins; otherwise the first pipeline, otherwise the unassigned bucket. */
  const pipelineValue =
    params.pipelineParam ??
    pipelines[0]?.id ??
    (unassignedCount > 0 ? NO_PIPELINE : "");

  const isUnassignedView = pipelineValue === NO_PIPELINE;
  const selectedPipelineId = isUnassignedView ? null : pipelineValue || null;
  const selectedPipeline =
    pipelines.find((pipeline) => pipeline.id === selectedPipelineId) ?? null;

  const {
    stages,
    isLoading: stagesLoading,
    isError: stagesError,
    refetch: refetchStages,
  } = usePipelineStages(selectedPipelineId);

  const statusOutcome = isDealOutcome(params.status) ? params.status : null;

  /*
   * The status ids behind the selected outcome, joined into a string so the
   * filter memo below only changes when the set does — `idsForOutcome` builds a
   * fresh array on every call.
   */
  const { idsForOutcome } = statuses;
  const statusIdsKey = statusOutcome ? idsForOutcome(statusOutcome).join(",") : "";

  /** Owner / status / search — pushed into the provider, never applied in React. */
  const boardFilters = useMemo<CrudFilter[]>(() => {
    const filters: CrudFilter[] = [];
    if (params.owner) {
      filters.push({ field: "owner_id", operator: "eq", value: params.owner });
    }
    if (statusOutcome) {
      filters.push({
        field: "status_id",
        operator: "in",
        value: statusIdsKey ? statusIdsKey.split(",") : [NO_MATCH_ID],
      });
    }
    if (debouncedSearch.trim()) {
      filters.push({
        field: "search",
        operator: "eq",
        value: debouncedSearch.trim(),
      });
    }
    return filters;
  }, [params.owner, statusOutcome, statusIdsKey, debouncedSearch]);

  /** The list view isn't split into columns, so it carries the pipeline scope. */
  const listFilters = useMemo<CrudFilter[]>(
    () => [
      ...boardFilters,
      isUnassignedView
        ? { field: "pipeline_id", operator: "null", value: true }
        : selectedPipelineId
          ? {
              field: "pipeline_id",
              operator: "eq",
              value: selectedPipelineId,
            }
          : { field: "pipeline_id", operator: "null", value: true },
    ],
    [boardFilters, isUnassignedView, selectedPipelineId],
  );

  const hasFilters = Boolean(params.owner || statusOutcome);

  const pipelineNameOf = useMemo(() => {
    const names = new Map(pipelines.map((pipeline) => [pipeline.id, pipeline.name]));
    return (id: string | null | undefined) =>
      id ? (names.get(id) ?? "Unknown pipeline") : "No pipeline";
  }, [pipelines]);

  const stageNameOf = useMemo(
    () => (id: string | null | undefined) =>
      id ? (allStages.get(id)?.name ?? "Unknown stage") : "No stage",
    [allStages],
  );

  const searchField = (
    <TextField
      label="Search deals"
      placeholder="Search deals by title…"
      size="small"
      value={searchInput}
      onChange={(event) => setSearchInput(event.target.value)}
      sx={{ width: { xs: "100%", sm: 300 } }}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchRoundedIcon aria-hidden="true" fontSize="small" />
            </InputAdornment>
          ),
          endAdornment: searchInput ? (
            <InputAdornment position="end">
              <IconButton
                size="small"
                aria-label="Clear search"
                onClick={() => {
                  setSearchInput("");
                  params.setSearch(null);
                }}
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ) : null,
        },
      }}
    />
  );

  const ownerFilter = (
    <Autocomplete
      size="small"
      sx={{ width: { xs: "100%", sm: 220 } }}
      options={owners.options}
      loading={owners.isLoading}
      getOptionLabel={(option) => option.label}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      value={owners.options.find((option) => option.id === params.owner) ?? null}
      onChange={(_event, option) => params.setOwner(option?.id ?? null)}
      renderInput={(inputParams) => (
        <TextField {...inputParams} label="Deal owner" placeholder="Any owner" />
      )}
    />
  );

  const statusFilter = (
    <TextField
      select
      size="small"
      label="Status"
      value={statusOutcome ?? ""}
      onChange={(event) => params.setStatus(event.target.value || null)}
      sx={{ width: { xs: "100%", sm: 160 } }}
    >
      <MenuItem value="">Any status</MenuItem>
      {DEAL_OUTCOME_OPTIONS.map((option) => (
        <MenuItem key={option.value} value={option.value}>
          {option.label}
        </MenuItem>
      ))}
    </TextField>
  );

  const viewToggle = (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={params.view}
      onChange={(_event, next) => {
        if (next) params.setView(next);
      }}
      aria-label="Deal view"
    >
      <ToggleButton value="board" aria-label="Board view">
        <ViewKanbanRoundedIcon fontSize="small" sx={{ mr: 0.5 }} />
        Board
      </ToggleButton>
      <ToggleButton value="list" aria-label="List view">
        <ViewListRoundedIcon fontSize="small" sx={{ mr: 0.5 }} />
        List
      </ToggleButton>
    </ToggleButtonGroup>
  );

  const activeFilters = hasFilters ? (
    <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
      {params.owner ? (
        <Chip
          variant="outlined"
          color="primary"
          label={`Owner: ${owners.nameOf(params.owner)}`}
          onDelete={() => params.setOwner(null)}
          deleteIcon={<CloseRoundedIcon aria-label="Remove Owner filter" />}
        />
      ) : null}
      {statusOutcome ? (
        <Chip
          variant="outlined"
          color="primary"
          label={`Status: ${dealOutcomeLabel(statusOutcome)}`}
          onDelete={() => params.setStatus(null)}
          deleteIcon={<CloseRoundedIcon aria-label="Remove Status filter" />}
        />
      ) : null}
      <Button size="small" variant="text" onClick={params.clearFilters}>
        Clear all
      </Button>
    </Stack>
  ) : null;

  const hasAnyPipeline = pipelines.length > 0 || unassignedCount > 0;

  const body = () => {
    if (params.view === "list") {
      return (
        <DealsListView
          boardFilters={listFilters}
          hasFilters={hasFilters}
          search={debouncedSearch.trim()}
          onClearSearch={() => {
            setSearchInput("");
            params.setSearch(null);
          }}
          onClearFilters={params.clearFilters}
          pipelineNameOf={pipelineNameOf}
          stageNameOf={stageNameOf}
          ownerNameOf={owners.nameOf}
        />
      );
    }

    if (!pipelinesLoading && !hasAnyPipeline) {
      return (
        <EmptyState
          variant="empty"
          heading="No pipelines yet"
          body={
            pipelineAccess.canCreate
              ? "A pipeline is a board of stages a deal moves through — e.g. new business, upsell, partnerships. Create your first one to start working deals."
              : "A pipeline is a board of stages a deal moves through. Nobody has set one up yet — an admin can create the first one."
          }
          // No CTA for a role that can't act on it: telling someone to create
          // the first pipeline when the button is denied them is worse than
          // saying nothing (`UI_Guidelines.md` §4.5).
          action={
            pipelineAccess.canCreate ? (
              <Button
                variant="contained"
                startIcon={<AddRoundedIcon />}
                onClick={() => setPipelineDialog({ open: true, pipeline: null })}
              >
                Add a pipeline
              </Button>
            ) : undefined
          }
        />
      );
    }

    return (
      <KanbanBoard
        pipelineId={selectedPipelineId}
        stages={stages}
        stagesLoading={pipelinesLoading || stagesLoading}
        stagesError={stagesError}
        refetchStages={() => {
          void refetchStages();
        }}
        boardFilters={boardFilters}
        ownerNameOf={owners.nameOf}
      />
    );
  };

  return (
    <ListPageShell
      title="Deals"
      createLabel="New deal"
      // Left: what you're looking at. Right: how it's filtered and displayed —
      // the split the reference board uses.
      toolbar={
        <PipelineSwitcher
          canCreate={pipelineAccess.canCreate}
          canModify={pipelineAccess.canEdit && pipelineAccess.canDelete}
          pipelines={pipelines}
          countFor={countFor}
          value={pipelineValue}
          selectedPipeline={selectedPipeline}
          disabled={pipelinesLoading}
          onChange={params.setPipeline}
          onAddPipeline={() => setPipelineDialog({ open: true, pipeline: null })}
          onRenamePipeline={(pipeline) =>
            setPipelineDialog({ open: true, pipeline })
          }
          onDeletePipeline={setPendingPipelineDelete}
        />
      }
      toolbarEnd={
        <>
          {ownerFilter}
          {statusFilter}
          {searchField}
          {/* Furthest right, as theirs is. */}
          {viewToggle}
        </>
      }
      activeFilters={activeFilters}
    >
      <Box>{body()}</Box>

      <PipelineDialog
        open={pipelineDialog.open}
        pipeline={pipelineDialog.pipeline}
        nextPosition={pipelines.reduce(
          (highest, pipeline) => Math.max(highest, (pipeline.position ?? 0) + 1),
          0,
        )}
        onClose={() => setPipelineDialog({ open: false, pipeline: null })}
        onSaved={(createdId) => {
          void refetchPipelines();
          if (createdId) params.setPipeline(createdId);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingPipelineDelete)}
        title={
          pendingPipelineDelete
            ? `Delete "${pendingPipelineDelete.name}"?`
            : "Delete this pipeline?"
        }
        confirmLabel="Delete pipeline"
        isPending={deletePipelineMutation.isPending}
        onCancel={() => setPendingPipelineDelete(null)}
        onConfirm={() => {
          if (!pendingPipelineDelete) return;
          deletePipeline(
            {
              resource: PIPELINES_RESOURCE,
              id: pendingPipelineDelete.id,
              successNotification: () => ({
                message: `"${pendingPipelineDelete.name}" deleted`,
                type: "success",
              }),
            },
            {
              onSuccess: () => {
                setPendingPipelineDelete(null);
                params.setPipeline(null);
                void refetchPipelines();
                invalidate({ resource: DEALS_RESOURCE, invalidates: ["list"] });
              },
            },
          );
        }}
      >
        {pendingPipelineDelete ? (
          <>
            Are you sure you want to delete{" "}
            <strong>"{pendingPipelineDelete.name}"</strong>? Its{" "}
            {stages.length} {stages.length === 1 ? "stage is" : "stages are"}{" "}
            deleted with it, and its{" "}
            {countFor(pendingPipelineDelete.id) ?? EM_DASH} deals stay but lose
            their pipeline and stage. This action cannot be undone.
          </>
        ) : null}
      </ConfirmDialog>
    </ListPageShell>
  );
};

export default DealList;
