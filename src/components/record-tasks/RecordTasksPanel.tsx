/**
 * The record Tasks panel — **one** panel per record, shared by contacts,
 * accounts and deals.
 *
 * ## What it replaced, and why
 *
 * Activities and Tasks were the same rows all along: a contact page carried a
 * *Recent activity* timeline, a *Tasks* panel and a *Notes* panel, all three
 * reading `activities` and differing only in which `type` values they let
 * through. Accounts and deals carried a fourth and fifth copy of the timeline.
 * They are collapsed into a single **Task** concept
 * with a type, so this component is the record's history *and* its task list.
 *
 * Superseded, and deleted with this change:
 *   `pages/contacts/TasksNotesPanels.tsx` (Tasks and Notes),
 *   `pages/contacts/ActivityTimeline.tsx`,
 *   `pages/accounts/ActivityTimeline.tsx`,
 *   `pages/deals/components/DealActivityTimeline.tsx`.
 *
 * ## The rule that is easiest to break
 *
 * The composer offers four types; the panel renders **six**. `email` and `sms`
 * are written by other systems through the API, and
 * dropping them from the picker must never
 * drop them from the list or the filter — a hidden row is a lost record.
 *
 * ## Naming
 *
 * Everything a user reads says *Task*. The table, the Refine resource and every
 * identifier stay `activities`: renaming them is a destructive migration for no
 * functional gain.
 */

import { useCallback, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import CardHeader from "@mui/material/CardHeader";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";

import { useTeamMemberDirectory } from "../../hooks/useTeamMembers";
import { RecordTasksEmptyState } from "./EmptyState";
import { TaskComposer } from "./TaskComposer";
import { TaskRow } from "./TaskRow";
import { ownerCaption } from "./format";
import {
  PAGE_STEP,
  useRecordTaskWrites,
  useRecordTasks,
} from "./useRecordTasks";
import {
  RECORD_TYPE_NOUN,
  STATUS_LABEL,
  TASK_TYPES,
  TYPE_LABEL,
  isCompletableType,
  isSystemType,
  type RecordTask,
  type TaskRecordType,
  type TaskStatusFilter,
  type TaskType,
} from "./types";

export type RecordTasksPanelProps = {
  recordType: TaskRecordType;
  recordId: string;
  /**
   * `card` wraps the panel in a `Card` with its own heading — the shape the
   * contact and account record rails want. `plain` renders it bare, for a tab
   * panel that already supplies the surface.
   */
  variant?: "card" | "plain";
  title?: string;
};

const STATUS_OPTIONS: TaskStatusFilter[] = ["all", "open", "completed"];

export const RecordTasksPanel = ({
  recordType,
  recordId,
  variant = "card",
  title = "Tasks",
}: RecordTasksPanelProps) => {
  const [type, setType] = useState<TaskType | "">("");
  const [status, setStatus] = useState<TaskStatusFilter>("all");
  const [pageSize, setPageSize] = useState(PAGE_STEP);

  // `owner_id` is a team member id (§E.1), so names come from that directory.
  const { labelFor } = useTeamMemberDirectory();

  const {
    rows,
    total,
    openCount,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useRecordTasks({ recordType, recordId, type, status, pageSize });

  const { createTask, setCompleted, isCreating, isUpdating } =
    useRecordTaskWrites(refetch);

  /**
   * One clock reading for the whole list, taken per render pass rather than per
   * row — `describeTaskDue`-style helpers must never call `new Date()` inline
   * inside a memo or a hook argument.
   */
  const now = Date.now();

  const noun = RECORD_TYPE_NOUN[recordType];

  /**
   * Open / Completed only means something for `task`, `call` and `meeting`.
   * When a non-completable type is picked the control is disabled and its value
   * is not sent — see `useRecordTasks`.
   */
  const statusApplies = type === "" || isCompletableType(type);
  const filtered = Boolean(type) || (status !== "all" && statusApplies);

  const clearFilters = useCallback(() => {
    setType("");
    setStatus("all");
    setPageSize(PAGE_STEP);
  }, []);

  const heading = useMemo(() => {
    if (openCount === null) return title;
    return `${title} (${openCount} open)`;
  }, [title, openCount]);

  const toolbar = (
    <Stack
      direction="row"
      spacing={1.5}
      sx={{ flexWrap: "wrap", rowGap: 1.5, mb: filtered ? 1.5 : 2 }}
    >
      <TextField
        select
        size="small"
        label="Type"
        value={type}
        onChange={(event) => {
          const next = event.target.value as TaskType | "";
          setType(next);
          // Notes and automated rows have no open/completed state, so a status
          // left over from a previous selection is dropped rather than lying
          // dormant and reapplying itself when the user goes back to All types.
          if (next !== "" && !isCompletableType(next)) setStatus("all");
          setPageSize(PAGE_STEP);
        }}
        sx={{ minWidth: 160 }}
        slotProps={{ inputLabel: { shrink: true } }}
      >
        <MenuItem value="">All types</MenuItem>
        {TASK_TYPES.map((option) => (
          <MenuItem key={option} value={option}>
            {isSystemType(option)
              ? `${TYPE_LABEL[option]} (automated)`
              : TYPE_LABEL[option]}
          </MenuItem>
        ))}
      </TextField>

      <TextField
        select
        size="small"
        label="Status"
        value={statusApplies ? status : "all"}
        disabled={!statusApplies}
        helperText={
          statusApplies
            ? undefined
            : `${TYPE_LABEL[type as TaskType]}s are logged, not scheduled.`
        }
        onChange={(event) => {
          setStatus(event.target.value as TaskStatusFilter);
          setPageSize(PAGE_STEP);
        }}
        sx={{ minWidth: 160 }}
        slotProps={{ inputLabel: { shrink: true } }}
      >
        {STATUS_OPTIONS.map((option) => (
          <MenuItem key={option} value={option}>
            {STATUS_LABEL[option]}
          </MenuItem>
        ))}
      </TextField>
    </Stack>
  );

  const chips = filtered ? (
    <Stack
      direction="row"
      spacing={1}
      sx={{ flexWrap: "wrap", rowGap: 1, mb: 2 }}
    >
      {type ? (
        <Chip
          size="small"
          label={`Type: ${TYPE_LABEL[type]}`}
          onDelete={() => {
            setType("");
            setPageSize(PAGE_STEP);
          }}
          deleteIcon={<CloseRoundedIcon aria-label="Remove type filter" />}
        />
      ) : null}
      {status !== "all" && statusApplies ? (
        <Chip
          size="small"
          label={`Status: ${STATUS_LABEL[status]}`}
          onDelete={() => {
            setStatus("all");
            setPageSize(PAGE_STEP);
          }}
          deleteIcon={<CloseRoundedIcon aria-label="Remove status filter" />}
        />
      ) : null}
      <Button size="small" variant="text" onClick={clearFilters}>
        Clear all filters
      </Button>
    </Stack>
  ) : null;

  const list = (() => {
    if (isLoading) {
      return (
        <Box aria-busy="true">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} variant="rounded" height={52} sx={{ mb: 1 }} />
          ))}
        </Box>
      );
    }

    if (isError) {
      return (
        <RecordTasksEmptyState
          variant="error"
          heading="Unable to load tasks"
          body={`The task history for this ${noun} couldn't be fetched.`}
          action={
            <Button variant="contained" onClick={refetch}>
              Try again
            </Button>
          }
        />
      );
    }

    if (rows.length === 0) {
      return filtered ? (
        <RecordTasksEmptyState
          variant="no-matches"
          heading="No matching tasks"
          body={`Nothing on this ${noun} matches the filters you've set.`}
          action={
            <Button variant="outlined" onClick={clearFilters}>
              Clear all filters
            </Button>
          }
        />
      ) : (
        <RecordTasksEmptyState
          variant="no-data"
          heading="No tasks yet"
          body={`Tasks, calls, notes and meetings logged against this ${noun} appear here — add the first one below.`}
        />
      );
    }

    return (
      <>
        <Stack
          component="ul"
          spacing={0.5}
          sx={{ listStyle: "none", m: 0, p: 0 }}
        >
          {rows.map((task: RecordTask) => (
            <TaskRow
              key={task.id}
              task={task}
              ownerName={ownerCaption(task.owner_id, labelFor)}
              now={now}
              disabled={isUpdating}
              onToggle={setCompleted}
            />
          ))}
        </Stack>

        {total > rows.length ? (
          <Button
            size="small"
            variant="text"
            sx={{ mt: 1.5 }}
            disabled={isFetching}
            onClick={() => setPageSize((size) => size + PAGE_STEP)}
          >
            {`Show more (${total - rows.length} remaining)`}
          </Button>
        ) : null}
      </>
    );
  })();

  const body = (
    <>
      {toolbar}
      {chips}
      {list}
      <Divider sx={{ my: 2 }} />
      <TaskComposer
        recordType={recordType}
        recordId={recordId}
        isSubmitting={isCreating}
        onSubmit={createTask}
      />
    </>
  );

  if (variant === "plain") {
    return (
      <Box>
        <Typography variant="subtitle2" component="h2" sx={{ mb: 1.5 }}>
          {heading}
        </Typography>
        {body}
      </Box>
    );
  }

  return (
    <Card>
      <CardHeader title={heading} slotProps={{ title: { component: "h2" } }} />
      <CardContent>{body}</CardContent>
    </Card>
  );
};
