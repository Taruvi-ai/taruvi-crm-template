import { useMemo, useState, type MouseEvent } from "react";
import { useList } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { alpha } from "@mui/material/styles";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import {
  ACTIVITIES_RESOURCE,
  COLUMN_PAGE_SIZE,
  DEALS_RESOURCE,
  DEAL_SORTERS,
  DEFAULT_STAGE_COLOR,
  DUE_AT_SORTERS,
  LOOKUP_PAGE_SIZE,
} from "../constants";
import { useContactLookup } from "../hooks/useLookups";
import type { Activity, Deal, PipelineStage } from "../types";
import { describeTaskDue, formatMoney, readableOn, safeHex, uniqueIds } from "../utils";
import { DealCard } from "./DealCard";

export const UNSTAGED_DROPPABLE_ID = "__unstaged__";

export type StageColumnProps = {
  /** `null` renders the "No stage" bucket — `deals.stage_id` is nullable. */
  stage: PipelineStage | null;
  pipelineId: string | null;
  /** Owner / status / search filters from the board toolbar. */
  boardFilters: CrudFilter[];
  stages: PipelineStage[];
  amountTotal: number | null;
  ownerNameOf: (id: string | null | undefined) => string;
  movingDealId: string | null;
  onMoveDeal: (deal: Deal, stageId: string) => void;
  onDeleteDeal: (deal: Deal) => void;
  onEditStage?: (stage: PipelineStage) => void;
  onDeleteStage?: (stage: PipelineStage, dealCount: number) => void;
  onMoveStage?: (stage: PipelineStage, direction: -1 | 1) => void;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
  /** The "No stage" / "No pipeline" buckets disappear when they hold nothing. */
  hideWhenEmpty?: boolean;
};

/**
 * One kanban column: its own server-side page of deals, its own count, and the
 * stage's colour as the header band.
 *
 * Each column owns its query rather than the board slicing one big fetch, so a
 * 599-deal pipeline paginates per column instead of loading everything into the
 * browser.
 */
export const StageColumn = ({
  stage,
  pipelineId,
  boardFilters,
  stages,
  amountTotal,
  ownerNameOf,
  movingDealId,
  onMoveDeal,
  onDeleteDeal,
  onEditStage,
  onDeleteStage,
  onMoveStage,
  canMoveLeft = false,
  canMoveRight = false,
  hideWhenEmpty = false,
}: StageColumnProps) => {
  const [pageSize, setPageSize] = useState(COLUMN_PAGE_SIZE);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const stageId = stage?.id ?? null;
  const droppableId = stageId ?? UNSTAGED_DROPPABLE_ID;

  const { setNodeRef, isOver } = useDroppable({
    id: droppableId,
    data: { type: "column", stageId },
  });

  const dealFilters = useMemo<CrudFilter[]>(
    () => [
      pipelineId
        ? { field: "pipeline_id", operator: "eq", value: pipelineId }
        : { field: "pipeline_id", operator: "null", value: true },
      stageId
        ? { field: "stage_id", operator: "eq", value: stageId }
        : { field: "stage_id", operator: "null", value: true },
      ...boardFilters,
    ],
    [pipelineId, stageId, boardFilters],
  );

  const { result, query } = useList<Deal>({
    resource: DEALS_RESOURCE,
    filters: dealFilters,
    sorters: DEAL_SORTERS,
    pagination: { currentPage: 1, pageSize },
  });

  const deals = result?.data ?? [];
  const total = result?.total ?? 0;

  const contactIds = uniqueIds(deals.map((deal) => deal.primary_contact_id));
  const { nameOf: contactNameOf } = useContactLookup(contactIds);

  const dealIdKey = deals.map((deal) => deal.id).join(",");
  const taskFilters = useMemo<CrudFilter[]>(
    () =>
      dealIdKey
        ? [
            { field: "record_type", operator: "eq", value: "deal" },
            { field: "type", operator: "eq", value: "task" },
            { field: "completed_at", operator: "null", value: true },
            { field: "record_id", operator: "in", value: dealIdKey.split(",") },
          ]
        : [],
    [dealIdKey],
  );

  const { result: taskResult } = useList<Activity>({
    resource: ACTIVITIES_RESOURCE,
    filters: taskFilters,
    sorters: DUE_AT_SORTERS,
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    queryOptions: { enabled: dealIdKey.length > 0 },
  });

  /** Earliest open task per deal — that's the one worth badging. */
  const tasksByDeal = useMemo(() => {
    const map = new Map<string, { due: string | null }>();
    (taskResult?.data ?? []).forEach((activity) => {
      const existing = map.get(activity.record_id);
      if (!existing) {
        map.set(activity.record_id, { due: activity.due_at });
        return;
      }
      if (
        activity.due_at &&
        (!existing.due || activity.due_at < existing.due)
      ) {
        existing.due = activity.due_at;
      }
    });
    return map;
  }, [taskResult]);

  const color = safeHex(stage?.color, DEFAULT_STAGE_COLOR);
  const now = Date.now();
  const heading = stage?.name ?? (pipelineId ? "No stage" : "No pipeline");

  if (hideWhenEmpty && total === 0 && !query.isLoading && !query.isError) {
    return null;
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        width: 300,
        flex: "0 0 auto",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        bgcolor: "background.default",
      }}
    >
      {/*
        * Saturated band + white label, matching the reference board — it is the
        * screen a sales team reads fastest and the tinted version read as a
        * different product. The count/value sits on its own light strip beneath,
        * as it does there. `readableOn` picks the label colour so a pale stage
        * colour doesn't produce an unreadable header.
        */}
      <Box
        sx={{
          px: 1.5,
          py: 1,
          bgcolor: color,
          color: readableOn(color),
          borderRadius: "6px 6px 0 0",
        }}
      >
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <Typography
            component="h2"
            sx={{
              flex: 1,
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              fontSize: 14,
              fontWeight: 600,
              color: "inherit",
            }}
          >
            {heading}
          </Typography>
          {stage && onEditStage ? (
            <IconButton
              size="small"
              aria-label={`Stage actions for ${stage.name}`}
              aria-haspopup="menu"
              aria-expanded={menuAnchor ? true : undefined}
              onClick={(event: MouseEvent<HTMLElement>) =>
                setMenuAnchor(event.currentTarget)
              }
              sx={{ mr: -0.75, color: "inherit" }}
            >
              <SettingsRoundedIcon fontSize="small" />
            </IconButton>
          ) : null}
        </Stack>
      </Box>

      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{
          px: 1.5,
          py: 0.75,
          bgcolor: alpha(color, 0.08),
          borderBottom: "1px solid",
          borderColor: "divider",
        }}
      >
        <Typography variant="caption" component="p" color="text.secondary">
          {`${total} ${total === 1 ? "deal" : "deals"}`}
        </Typography>
        {amountTotal === null ? null : (
          <Typography variant="caption" component="p" color="text.secondary">
            {formatMoney(amountTotal)}
          </Typography>
        )}
      </Stack>

      <Box
        ref={setNodeRef}
        sx={{
          p: 1.25,
          display: "flex",
          flexDirection: "column",
          gap: 1.25,
          minHeight: 140,
          transition: "background-color 120ms ease-in-out",
          bgcolor: isOver ? alpha(color, 0.08) : "transparent",
          outline: isOver ? `2px dashed ${color}` : "none",
          outlineOffset: -4,
        }}
        aria-busy={query.isLoading || undefined}
      >
        {query.isLoading ? (
          <>
            <Skeleton variant="rounded" height={104} />
            <Skeleton variant="rounded" height={104} />
          </>
        ) : null}

        {query.isError ? (
          <Box role="alert" sx={{ py: 2, textAlign: "center" }}>
            <Typography variant="body2" color="error" sx={{ mb: 1 }}>
              Couldn't load this stage's deals.
            </Typography>
            <Button size="small" variant="outlined" onClick={() => query.refetch()}>
              Try again
            </Button>
          </Box>
        ) : null}

        {!query.isLoading && !query.isError && deals.length === 0 ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ py: 2, textAlign: "center" }}
          >
            No deals here
          </Typography>
        ) : null}

        <SortableContext
          items={deals.map((deal) => deal.id)}
          strategy={verticalListSortingStrategy}
        >
          {deals.map((deal) => {
            const task = tasksByDeal.get(deal.id);
            return (
              <DealCard
                key={deal.id}
                deal={deal}
                contactLabel={contactNameOf(deal.primary_contact_id)}
                ownerLabel={ownerNameOf(deal.owner_id)}
                task={describeTaskDue(task?.due ?? null, Boolean(task), now)}
                stages={stages}
                currentStageId={stageId}
                isMoving={movingDealId === deal.id}
                onMoveToStage={onMoveDeal}
                onDelete={onDeleteDeal}
              />
            );
          })}
        </SortableContext>

        {deals.length < total ? (
          <Button
            size="small"
            variant="text"
            onClick={() => setPageSize((size) => size + COLUMN_PAGE_SIZE)}
            disabled={query.isFetching}
          >
            {`Load more (${total - deals.length} left)`}
          </Button>
        ) : null}
      </Box>

      {stage ? (
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
          slotProps={{ list: { dense: true } }}
        >
          <MenuItem
            onClick={() => {
              setMenuAnchor(null);
              onEditStage?.(stage);
            }}
          >
            <ListItemIcon>
              <EditRoundedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Edit this stage</ListItemText>
          </MenuItem>
          <MenuItem
            disabled={!canMoveLeft}
            onClick={() => {
              setMenuAnchor(null);
              onMoveStage?.(stage, -1);
            }}
          >
            <ListItemIcon>
              <ArrowBackRoundedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Move stage left</ListItemText>
          </MenuItem>
          <MenuItem
            disabled={!canMoveRight}
            onClick={() => {
              setMenuAnchor(null);
              onMoveStage?.(stage, 1);
            }}
          >
            <ListItemIcon>
              <ArrowForwardRoundedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Move stage right</ListItemText>
          </MenuItem>
          <MenuItem
            onClick={() => {
              setMenuAnchor(null);
              onDeleteStage?.(stage, total);
            }}
          >
            <ListItemIcon>
              <DeleteRoundedIcon fontSize="small" color="error" />
            </ListItemIcon>
            <ListItemText sx={{ color: "error.main" }}>
              Delete this stage
            </ListItemText>
          </MenuItem>
        </Menu>
      ) : null}
    </Paper>
  );
};
