import { useMemo, useState } from "react";
import {
  useDelete,
  useInvalidate,
  useNotification,
  useUpdate,
} from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { withUpdatedAt } from "../../../utils/withUpdatedAt";
import { useDealStatuses } from "../../../hooks/useLookup";
import { useResourceAccess } from "../../../hooks/useResourceAccess";
import { DEALS_RESOURCE, PIPELINE_STAGES_RESOURCE } from "../constants";
import { useStageAmountTotals } from "../hooks/usePipelineData";
import type { Deal, PipelineStage } from "../types";
import {
  outcomeForStage,
  statusIdForOutcome,
  type TaskDueState,
} from "../utils";
import { ConfirmDialog } from "./ConfirmDialog";
import { DealCard } from "./DealCard";
import { EmptyState } from "./EmptyState";
import { StageColumn, UNSTAGED_DROPPABLE_ID } from "./StageColumn";
import { StageDialog } from "./StageDialog";

export type KanbanBoardProps = {
  /** `null` shows the deals that belong to no pipeline at all. */
  pipelineId: string | null;
  stages: PipelineStage[];
  stagesLoading: boolean;
  stagesError: boolean;
  refetchStages: () => void;
  boardFilters: CrudFilter[];
  ownerNameOf: (id: string | null | undefined) => string;
};

type DragPayload = {
  deal?: Deal;
  contactLabel?: string;
  ownerLabel?: string;
  task?: TaskDueState;
};

/**
 * The kanban board: one column per `pipeline_stages` row in `position ASC`
 * order, plus a bucket for deals whose `stage_id` is null.
 *
 * Dropping a card patches `deals.stage_id` (and `pipeline_id`, so a deal
 * dragged in from nowhere lands in this pipeline) and stamps `updated_at` —
 * there is no auto-update trigger on these tables.
 */
export const KanbanBoard = ({
  pipelineId,
  stages,
  stagesLoading,
  stagesError,
  refetchStages,
  boardFilters,
  ownerNameOf,
}: KanbanBoardProps) => {
  const invalidate = useInvalidate();
  const { open: notify } = useNotification();
  const { amountFor } = useStageAmountTotals(pipelineId, boardFilters);
  const statuses = useDealStatuses();

  /**
   * Stages are the shape of the board, not the work on it — configuration,
   * gated apart from `deals`. A user drags cards between
   * stages all day and never adds, renames, reorders or deletes one. Read from
   * Cerbos so the UI can't offer something the API will refuse.
   */
  const stageAccess = useResourceAccess("pipeline_stages");

  const { mutate: updateDeal } = useUpdate();
  const { mutate: updateStage } = useUpdate();
  const { mutate: deleteRecord, mutation: deleteMutation } = useDelete();

  const [activeDrag, setActiveDrag] = useState<DragPayload | null>(null);
  const [movingDealId, setMovingDealId] = useState<string | null>(null);
  const [stageDialog, setStageDialog] = useState<{
    open: boolean;
    stage: PipelineStage | null;
  }>({ open: false, stage: null });
  const [pendingDealDelete, setPendingDealDelete] = useState<Deal | null>(null);
  const [pendingStageDelete, setPendingStageDelete] = useState<{
    stage: PipelineStage;
    dealCount: number;
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const stageNameOf = useMemo(() => {
    const names = new Map(stages.map((stage) => [stage.id, stage.name]));
    return (id: string | null) => (id ? (names.get(id) ?? "another stage") : "No stage");
  }, [stages]);

  const nextPosition = useMemo(
    () =>
      stages.reduce(
        (highest, stage) => Math.max(highest, (stage.position ?? 0) + 1),
        0,
      ),
    [stages],
  );

  const moveDeal = (deal: Deal, stageId: string | null) => {
    if ((deal.stage_id ?? null) === stageId) return;
    setMovingDealId(deal.id);

    // Landing in a stage marked won/lost settles the deal. Without this the
    // board and the reports disagree: the card sits under "Bound" while every
    // total still counts it as open pipeline. Status names are user data, so
    // this goes through the outcome: a status already carrying the stage's
    // outcome stays, otherwise the first active status with that outcome.
    const targetStage = stageId
      ? (stages.find((stage) => stage.id === stageId) ?? null)
      : null;
    const statusId = statusIdForOutcome(
      deal.status_id,
      outcomeForStage(targetStage),
      statuses,
    );
    const statusChanged = statusId !== (deal.status_id ?? null);

    updateDeal(
      {
        resource: DEALS_RESOURCE,
        id: deal.id,
        values: withUpdatedAt({
          stage_id: stageId,
          pipeline_id: stageId ? pipelineId : deal.pipeline_id,
          status_id: statusId,
        }),
        successNotification: () => ({
          // Say it out loud — a status change nobody asked for must not be
          // silent, or a mis-drop quietly marks a live deal won.
          message: statusChanged
            ? `"${deal.title}" moved to ${stageNameOf(stageId)} and marked "${statuses.labelFor(statusId) || "no status"}"`
            : `"${deal.title}" moved to ${stageNameOf(stageId)}`,
          type: "success",
        }),
      },
      { onSettled: () => setMovingDealId(null) },
    );
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDrag((event.active.data.current ?? null) as DragPayload | null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDrag(null);
    const { active, over } = event;
    if (!over) return;

    const deal = (active.data.current as DragPayload | undefined)?.deal;
    if (!deal) return;

    const overData = over.data.current as
      | { type?: string; stageId?: string | null }
      | undefined;

    let targetStageId: string | null = null;
    if (over.id === UNSTAGED_DROPPABLE_ID) {
      targetStageId = null;
    } else if (overData?.stageId !== undefined) {
      targetStageId = overData.stageId;
    } else {
      targetStageId = String(over.id);
    }

    moveDeal(deal, targetStageId);
  };

  const moveStage = (stage: PipelineStage, direction: -1 | 1) => {
    const index = stages.findIndex((candidate) => candidate.id === stage.id);
    const neighbour = stages[index + direction];
    if (index < 0 || !neighbour) return;

    const stagePosition = stage.position ?? index;
    const neighbourPosition = neighbour.position ?? index + direction;
    // Seeded positions can collide or be null; fall back to array order so the
    // two rows never end up with the same position.
    const [nextStagePosition, nextNeighbourPosition] =
      stagePosition === neighbourPosition
        ? [index + direction, index]
        : [neighbourPosition, stagePosition];

    updateStage({
      resource: PIPELINE_STAGES_RESOURCE,
      id: stage.id,
      values: withUpdatedAt({ position: nextStagePosition }),
      successNotification: false,
    });
    updateStage(
      {
        resource: PIPELINE_STAGES_RESOURCE,
        id: neighbour.id,
        values: withUpdatedAt({ position: nextNeighbourPosition }),
        successNotification: false,
      },
      {
        onSuccess: () => {
          notify?.({
            type: "success",
            message: `"${stage.name}" moved ${direction === -1 ? "left" : "right"}`,
          });
          refetchStages();
        },
      },
    );
  };

  const confirmDeleteStage = () => {
    if (!pendingStageDelete) return;
    deleteRecord(
      {
        resource: PIPELINE_STAGES_RESOURCE,
        id: pendingStageDelete.stage.id,
        successNotification: () => ({
          message: `"${pendingStageDelete.stage.name}" deleted`,
          type: "success",
        }),
      },
      {
        onSuccess: () => {
          setPendingStageDelete(null);
          refetchStages();
          // Deals in the stage keep existing — `stage_id` is set to null.
          invalidate({ resource: DEALS_RESOURCE, invalidates: ["list"] });
        },
      },
    );
  };

  const confirmDeleteDeal = () => {
    if (!pendingDealDelete) return;
    deleteRecord(
      {
        resource: DEALS_RESOURCE,
        id: pendingDealDelete.id,
        successNotification: () => ({
          message: `"${pendingDealDelete.title}" deleted`,
          type: "success",
        }),
      },
      { onSuccess: () => setPendingDealDelete(null) },
    );
  };

  if (stagesError) {
    return (
      <EmptyState
        variant="error"
        heading="Unable to load this pipeline"
        body="The stages for this pipeline couldn't be fetched."
        action={
          <Button variant="contained" onClick={refetchStages}>
            Try again
          </Button>
        }
      />
    );
  }

  if (stagesLoading) {
    return (
      <Stack direction="row" spacing={2} aria-busy="true">
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} variant="rounded" width={300} height={320} />
        ))}
      </Stack>
    );
  }

  if (pipelineId && stages.length === 0) {
    return (
      <>
        <EmptyState
          variant="empty"
          heading="No stages in this pipeline yet"
          body={
            stageAccess.canCreate
              ? "Stages are the columns of the board. Add the first one to start moving deals through it."
              : "Stages are the columns of the board. This pipeline has none yet — an admin can add them."
          }
          // No CTA where the action is denied (`UI_Guidelines.md` §4.5).
          action={
            stageAccess.canCreate ? (
              <Button
                variant="contained"
                startIcon={<AddRoundedIcon />}
                onClick={() => setStageDialog({ open: true, stage: null })}
              >
                Add a stage
              </Button>
            ) : undefined
          }
        />
        <StageDialog
          open={stageDialog.open}
          stage={stageDialog.stage}
          pipelineId={pipelineId}
          nextPosition={nextPosition}
          onClose={() => setStageDialog({ open: false, stage: null })}
          onSaved={refetchStages}
        />
      </>
    );
  }

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveDrag(null)}
      >
        <Box
          sx={{
            display: "flex",
            gap: 2,
            alignItems: "flex-start",
            overflowX: "auto",
            pb: 1.5,
          }}
        >
          {/* Deals whose stage_id is null still have to be reachable. */}
          <StageColumn
            stage={null}
            pipelineId={pipelineId}
            boardFilters={boardFilters}
            stages={stages}
            amountTotal={amountFor(null)}
            ownerNameOf={ownerNameOf}
            movingDealId={movingDealId}
            onMoveDeal={moveDeal}
            onDeleteDeal={setPendingDealDelete}
            hideWhenEmpty={Boolean(pipelineId)}
          />

          {stages.map((stage, index) => (
            <StageColumn
              key={stage.id}
              stage={stage}
              pipelineId={pipelineId}
              boardFilters={boardFilters}
              stages={stages}
              amountTotal={amountFor(stage.id)}
              ownerNameOf={ownerNameOf}
              movingDealId={movingDealId}
              onMoveDeal={moveDeal}
              onDeleteDeal={setPendingDealDelete}
              // `StageColumn` renders its gear menu only when it is given
              // handlers, so withholding these removes the whole
              // rename/reorder/delete surface rather than disabling it.
              onEditStage={
                stageAccess.canEdit
                  ? (target) => setStageDialog({ open: true, stage: target })
                  : undefined
              }
              onDeleteStage={
                stageAccess.canDelete
                  ? (target, dealCount) =>
                      setPendingStageDelete({ stage: target, dealCount })
                  : undefined
              }
              onMoveStage={stageAccess.canEdit ? moveStage : undefined}
              canMoveLeft={index > 0}
              canMoveRight={index < stages.length - 1}
            />
          ))}

          {pipelineId && stageAccess.canCreate ? (
            <Button
              variant="outlined"
              startIcon={<AddRoundedIcon />}
              onClick={() => setStageDialog({ open: true, stage: null })}
              sx={{ width: 240, flex: "0 0 auto", py: 2, borderStyle: "dashed" }}
            >
              Add a stage
            </Button>
          ) : null}
        </Box>

        <DragOverlay>
          {activeDrag?.deal ? (
            <DealCard
              deal={activeDrag.deal}
              contactLabel={activeDrag.contactLabel ?? ""}
              ownerLabel={activeDrag.ownerLabel ?? ""}
              task={
                activeDrag.task ?? {
                  urgency: "none",
                  label: "No task",
                  description: "No open task",
                }
              }
              stages={stages}
              currentStageId={activeDrag.deal.stage_id ?? null}
              onMoveToStage={() => undefined}
              onDelete={() => undefined}
              sortable={false}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      <StageDialog
        open={stageDialog.open}
        stage={stageDialog.stage}
        pipelineId={pipelineId}
        nextPosition={nextPosition}
        onClose={() => setStageDialog({ open: false, stage: null })}
        onSaved={refetchStages}
      />

      <ConfirmDialog
        open={Boolean(pendingStageDelete)}
        title={
          pendingStageDelete
            ? `Delete "${pendingStageDelete.stage.name}"?`
            : "Delete this stage?"
        }
        confirmLabel="Delete stage"
        isPending={deleteMutation.isPending}
        onCancel={() => setPendingStageDelete(null)}
        onConfirm={confirmDeleteStage}
      >
        {pendingStageDelete ? (
          <>
            Are you sure you want to delete the stage{" "}
            <strong>"{pendingStageDelete.stage.name}"</strong>?{" "}
            {pendingStageDelete.dealCount > 0
              ? `Its ${pendingStageDelete.dealCount} ${
                  pendingStageDelete.dealCount === 1 ? "deal" : "deals"
                } will stay in this pipeline but move to No stage. `
              : ""}
            This action cannot be undone.
          </>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(pendingDealDelete)}
        title={
          pendingDealDelete
            ? `Delete "${pendingDealDelete.title}"?`
            : "Delete this deal?"
        }
        confirmLabel="Delete deal"
        isPending={deleteMutation.isPending}
        onCancel={() => setPendingDealDelete(null)}
        onConfirm={confirmDeleteDeal}
      >
        {pendingDealDelete ? (
          <>
            Are you sure you want to delete{" "}
            <strong>"{pendingDealDelete.title}"</strong>? Its linked contacts and
            task history go with it. This action cannot be undone.
          </>
        ) : null}
      </ConfirmDialog>
    </>
  );
};
