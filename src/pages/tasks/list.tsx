/**
 * Tasks — the module list.
 *
 * A task is an `activities` row. The Refine resource is `tasks`, aliased onto
 * that table with `meta.tableName: "activities"`.
 *
 * ## What the activities/tasks merge changed here, and the trap it removes
 *
 * This list used to pin `type='task'` as a **permanent** filter, so the module
 * could never show a note or a call. Activities and Tasks are one concept now,
 * so that fence is gone: the list holds all six types and the type is a
 * *filter* the user drives.
 *
 * The tempting mistake was to keep the fence and merely widen it to the four
 * pickable types. That would have hidden `email` and `sms` rows — rows nobody
 * can create by hand and, with a fence up, nobody could see either. A hidden
 * row is a lost record. There is no permanent filter.
 *
 * The default view is **my open tasks, due date ascending**. It is applied once,
 * after identity resolves, and only when the URL carries no filters of its own —
 * so a shared link or a back-navigation wins over the default rather than being
 * overwritten by it.
 *
 * Everything the toolbar does is a server-side filter (see `filters.ts`).
 * Nothing here filters or sorts fetched rows in React.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { useDelete, useGetIdentity, useGo, useUpdate } from "@refinedev/core";
import { useDataGrid } from "@refinedev/mui";
import { DataGrid, GridActionsCellItem, type GridColDef } from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import PersonOffRoundedIcon from "@mui/icons-material/PersonOffRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

import { ListPageShell } from "../../components";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import {
  actionsColumnWidth,
  useResourceAccess,
} from "../../hooks/useResourceAccess";
import { TaskDueBadge } from "../deals/components/TaskDueBadge";
import { useDebouncedValue } from "../accounts/useDebouncedValue";
import { OwnerAutocomplete } from "../accounts/OwnerAutocomplete";
import {
  useCurrentTeamMemberId,
  useTeamMemberDirectory,
} from "../../hooks/useTeamMembers";
import { TaskTypeChip } from "./TaskTypeChip";
import { TaskTypeFilter } from "./TaskTypeFilter";
import {
  LoadFailedState,
  NoDataState,
  NoMatchingItemsState,
  NoSearchResultsState,
  StateView,
  TasksGridLoadingOverlay,
} from "./StateViews";
import {
  DEFAULT_VIEW,
  DUE_LABEL,
  STATUS_LABEL,
  buildFilters,
  hasOwnedFilter,
  readView,
  type DueFilter,
  type StatusFilter,
  type TaskView,
} from "./filters";
import { useRelatedRecords } from "./useRelatedRecords";
import {
  EM_DASH,
  RELATED_TYPE_LABEL,
  RELATED_TYPE_ROUTE,
  TASKS_RESOURCE,
  TASK_TYPE_LABEL,
  type RevealedCreate,
  taskTypeIsCompletable,
  taskTypeIsScheduled,
  taskTypeLabel,
  type TaskRecord,
} from "./types";
import { describeTaskDue, formatDate, taskTitle } from "./utils";

const STATUS_OPTIONS: StatusFilter[] = ["open", "completed", "overdue", "all"];

const DUE_OPTIONS: DueFilter[] = ["any", "today", "next7", "month", "none"];

export const TaskList = () => {
  const go = useGo();
  // "Me" is the team member whose email matches the login (§G.2) — `owner_id`
  // stores a team member id, never the platform user id.
  const currentUserId = useCurrentTeamMemberId();
  const { isLoading: identityLoading } = useGetIdentity();

  // Row actions are hand-rolled `GridActionsCellItem`s, which ask Cerbos
  // nothing on their own — see `useResourceAccess`.
  const { canCreate, canEdit, canDelete } = useResourceAccess();

  const { labelFor: ownerLabelFor, isLoading: directoryLoading } =
    useTeamMemberDirectory();

  /*
   * Identity and the team directory have both loaded and still no team member
   * matches the login email. "My tasks" then has no id to filter on, and it
   * must never quietly widen to everyone's tasks — so it is held here as a
   * local flag and rendered as its own empty state instead of a query.
   */
  const meUnresolvable = !identityLoading && !directoryLoading && !currentUserId;
  const [mineUnlinked, setMineUnlinked] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 400);

  const [pendingDelete, setPendingDelete] = useState<TaskRecord | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  const initialSorters = useMemo(
    () => [{ field: "due_at", order: "asc" as const }],
    [],
  );

  // Full-text search on `activities` covers `subject` (A) and `body` (B), so
  // matching happens in Postgres rather than in React.
  const meta = useMemo(() => {
    const term = search.trim();
    return term === "" ? undefined : { search: term };
  }, [search]);

  const { dataGridProps, filters, setFilters, setCurrentPage, tableQuery } =
    useDataGrid<TaskRecord>({
      resource: TASKS_RESOURCE,
      filters: { defaultBehavior: "replace" },
      sorters: { initial: initialSorters },
      pagination: { pageSize: 10 },
      meta,
      syncWithLocation: true,
    });

  const view = useMemo(() => readView(filters), [filters]);

  const applyView = useCallback(
    (next: TaskView, keepMine = false) => {
      if (!keepMine) setMineUnlinked(false);
      setFilters(buildFilters(next), "replace");
      // Narrowing the result set while parked on page 3 shows an empty grid
      // that reads as "no results". Refine doesn't reset the page for us.
      setCurrentPage(1);
    },
    [setFilters, setCurrentPage],
  );

  /*
   * The default view, applied once. It waits for identity because "my tasks"
   * has no meaning until the signed-in user's team member id is known, and it
   * stands down entirely if the URL already carries filters — a shared link
   * outranks a default. A login with no team member still lands on "My tasks",
   * as the "not set up yet" state rather than everyone's tasks.
   */
  const defaultApplied = useRef(false);
  useEffect(() => {
    if (defaultApplied.current) return;
    if (hasOwnedFilter(filters)) {
      defaultApplied.current = true;
      return;
    }
    if (currentUserId) {
      defaultApplied.current = true;
      applyView({ ...DEFAULT_VIEW, owner: currentUserId });
      return;
    }
    if (!meUnresolvable) return;
    defaultApplied.current = true;
    applyView({ ...DEFAULT_VIEW, owner: null }, true);
    setMineUnlinked(true);
  }, [applyView, currentUserId, filters, meUnresolvable]);

  /*
   * Never create something the user then can't find.
   *
   * The default view is "my open tasks", and the merge made it easy to create a row
   * that view excludes: a logged call is completed the moment it is saved, a
   * note has no assignee at all, and a type filter may be narrowed to
   * something else. Each of those would show a success toast and then an
   * unchanged list — the same "where did it go?" as a hidden row, arrived at
   * from the other direction.
   *
   * So the drawer reports what it wrote in the navigation state, and the view
   * widens by exactly enough to include it. Every widening is visible in the
   * chip row and undoable there; nothing is silently reset. Keyed on
   * `location.key` so it runs once per create, not on every filter change.
   */
  const location = useLocation();
  const revealedFor = useRef<string | null>(null);
  useEffect(() => {
    const created = (
      location.state as { taskCreated?: RevealedCreate } | null
    )?.taskCreated;
    if (!created) return;
    if (revealedFor.current === location.key) return;
    revealedFor.current = location.key;

    const next: TaskView = { ...view, types: [...view.types] };
    let changed = false;

    if (
      created.completed &&
      (next.status === "open" || next.status === "overdue")
    ) {
      next.status = "all";
      changed = true;
    }
    if (
      created.type &&
      next.types.length > 0 &&
      !next.types.includes(created.type)
    ) {
      next.types.push(created.type);
      changed = true;
    }
    if (created.unassigned && (next.owner || mineUnlinked)) {
      next.owner = null;
      changed = true;
    }

    // Otherwise a "My tasks" without a team member stays as it was.
    if (changed) applyView(next, !(created.unassigned && mineUnlinked));
  }, [applyView, location.key, location.state, mineUnlinked, view]);

  // Reset to page 1 when the search term changes, for the same reason.
  const lastSearch = useRef(search);
  useEffect(() => {
    if (lastSearch.current === search) return;
    lastSearch.current = search;
    setCurrentPage(1);
  }, [search, setCurrentPage]);

  const rows = useMemo(
    () => (dataGridProps.rows ?? []) as TaskRecord[],
    [dataGridProps.rows],
  );
  const { labelFor: relatedLabelFor } = useRelatedRecords(rows);

  const total = tableQuery.data?.total ?? 0;
  const hasSearch = search.trim() !== "";
  const hasFilters =
    mineUnlinked ||
    view.owner !== null ||
    view.status !== "all" ||
    view.due !== "any" ||
    view.types.length > 0;

  /* --------------------------------------------------------------- mutations */

  const { mutateAsync: updateTask } = useUpdate<TaskRecord>();
  const { mutate: deleteTask, mutation: deleteState } = useDelete();

  /** The inline complete toggle. */
  const toggleComplete = useCallback(
    async (task: TaskRecord, complete: boolean) => {
      const id = String(task.id);
      setBusyRowId(id);
      try {
        await updateTask({
          resource: TASKS_RESOURCE,
          id,
          // No auto-update trigger on `activities` — `updated_at` is the app's.
          values: withUpdatedAt({
            completed_at: complete ? new Date().toISOString() : null,
          }),
          successNotification: () => ({
            message: complete ? "Task completed" : "Task reopened",
            type: "success",
          }),
          errorNotification: () => ({
            message: "Couldn't update the task",
            description: "The change didn't save. Try again.",
            type: "error",
          }),
        });
      } catch {
        // The update hook has already told the user; nothing to add.
      } finally {
        setBusyRowId(null);
        void tableQuery.refetch();
      }
    },
    [tableQuery, updateTask],
  );

  const confirmDelete = useCallback(async () => {
    const task = pendingDelete;
    if (!task) return;
    const id = String(task.id);

    deleteTask(
      {
        resource: TASKS_RESOURCE,
        id,
        successNotification: () => ({
          message: "Task deleted",
          type: "success",
        }),
        errorNotification: () => ({
          message: "Couldn't delete the task",
          description: "The task is still here. Try again.",
          type: "error",
        }),
      },
      {
        onSettled: () => {
          setPendingDelete(null);
          void tableQuery.refetch();
        },
      },
    );
  }, [deleteTask, pendingDelete, tableQuery]);

  /* ----------------------------------------------------------------- columns */

  const rowActionCount = (canEdit ? 1 : 0) + (canDelete ? 1 : 0);

  const columns = useMemo<GridColDef<TaskRecord>[]>(
    () => [
      {
        field: "subject",
        headerName: "Task",
        flex: 1.6,
        minWidth: 220,
        renderCell: ({ row }) => {
          const title = taskTitle(row);
          return (
            <Tooltip title={row.body ? `${title} — ${row.body}` : title}>
              <Link
                href={`/tasks/edit/${row.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  go({ to: `/tasks/edit/${row.id}` });
                }}
                underline="hover"
                sx={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  textDecoration: row.completed_at ? "line-through" : undefined,
                  color: row.completed_at ? "text.secondary" : undefined,
                }}
              >
                {title}
              </Link>
            </Tooltip>
          );
        },
      },
      {
        field: "type",
        headerName: "Type",
        width: 118,
        renderCell: ({ row }) => <TaskTypeChip type={row.type} />,
      },
      {
        field: "owner_id",
        headerName: "Assignee",
        flex: 1,
        minWidth: 150,
        sortable: false,
        renderCell: ({ row }) => {
          // A note is neither scheduled nor assigned. "Unassigned"
          // would imply somebody ought to be — an em-dash says the column
          // simply doesn't apply.
          if (!taskTypeIsScheduled(row.type)) {
            return (
              <Tooltip title="Notes aren't assigned to anyone.">
                <Box component="span" sx={{ color: "text.secondary" }}>
                  {EM_DASH}
                </Box>
              </Tooltip>
            );
          }
          // Every task written before this module existed has a null owner —
          // that is "Unassigned", not a missing value and never an error.
          if (!row.owner_id) {
            return (
              <Typography variant="body2" color="text.secondary">
                Unassigned
              </Typography>
            );
          }
          const label = ownerLabelFor(row.owner_id);
          if (!label) return directoryLoading ? "…" : EM_DASH;
          return (
            <Tooltip title={label}>
              <Box
                component="span"
                sx={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {label}
              </Box>
            </Tooltip>
          );
        },
      },
      {
        field: "due_at",
        headerName: "Due",
        width: 175,
        renderCell: ({ row }) => {
          if (!taskTypeIsScheduled(row.type)) {
            return (
              <Tooltip title="Notes aren't scheduled, so they have no due date.">
                <Box component="span" sx={{ color: "text.secondary" }}>
                  {EM_DASH}
                </Box>
              </Tooltip>
            );
          }
          if (!row.due_at && !row.completed_at) {
            return (
              <Typography variant="body2" color="text.secondary">
                No due date
              </Typography>
            );
          }
          if (row.completed_at) {
            return (
              <Typography variant="body2" color="text.secondary">
                {row.due_at ? formatDate(row.due_at) : EM_DASH}
              </Typography>
            );
          }
          // `Date.now()` lives in the renderer, not in a memo dependency: it is
          // display only, so it can be read fresh without moving a query input.
          return (
            <TaskDueBadge
              state={describeTaskDue(row.due_at, true, Date.now())}
            />
          );
        },
      },
      {
        field: "record_id",
        headerName: "Related to",
        flex: 1,
        minWidth: 170,
        sortable: false,
        renderCell: ({ row }) => {
          if (!row.record_type || !row.record_id) {
            return (
              <Typography variant="body2" color="text.secondary">
                Standalone
              </Typography>
            );
          }
          const label = relatedLabelFor(row.record_type, row.record_id);
          const typeLabel = RELATED_TYPE_LABEL[row.record_type];
          const href = `${RELATED_TYPE_ROUTE[row.record_type]}/${row.record_id}`;
          return (
            <Tooltip title={`${typeLabel}: ${label ?? "Loading…"}`}>
              <Link
                href={href}
                onClick={(event) => {
                  event.preventDefault();
                  go({ to: href });
                }}
                underline="hover"
                sx={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {typeLabel} · {label ?? "…"}
              </Link>
            </Tooltip>
          );
        },
      },
      {
        field: "completed_at",
        headerName: "Done",
        width: 90,
        renderCell: ({ row }) => {
          /*
           * Only three types can be open or completed. A note is a record of
           * something rather than an outstanding action, and an email or text
           * is logged *after* it went out — a checkbox on
           * any of them would be a control with nothing behind it.
           */
          if (!taskTypeIsCompletable(row.type)) {
            return (
              <Tooltip
                title={`A ${taskTypeLabel(row.type).toLowerCase()} is a record of something that happened — there is nothing to complete.`}
              >
                <Box component="span" sx={{ color: "text.secondary" }}>
                  {EM_DASH}
                </Box>
              </Tooltip>
            );
          }
          return (
            <Checkbox
              checked={Boolean(row.completed_at)}
              disabled={busyRowId === String(row.id) || !canEdit}
              onChange={(event) =>
                void toggleComplete(row, event.target.checked)
              }
              slotProps={{
                input: {
                  "aria-label": `Mark ${taskTitle(row)} as ${
                    row.completed_at ? "not complete" : "complete"
                  }`,
                },
              }}
            />
          );
        },
      },
      // A read-only role has no row actions, so the column is dropped rather
      // than left as an empty gutter.
      ...(rowActionCount === 0
        ? []
        : [
            {
              field: "actions",
              type: "actions",
              headerName: "Actions",
              width: actionsColumnWidth(rowActionCount),
              align: "right",
              headerAlign: "right",
              getActions: ({ row }) => [
                ...(canEdit
                  ? [
                      <GridActionsCellItem
                        key="edit"
                        icon={<EditRoundedIcon />}
                        label={`Edit ${taskTitle(row)}`}
                        onClick={() => go({ to: `/tasks/edit/${row.id}` })}
                      />,
                    ]
                  : []),
                ...(canDelete
                  ? [
                      <GridActionsCellItem
                        key="delete"
                        icon={<DeleteRoundedIcon />}
                        label={`Delete ${taskTitle(row)}`}
                        onClick={() => setPendingDelete(row)}
                      />,
                    ]
                  : []),
              ],
            } satisfies GridColDef<TaskRecord>,
          ]),
    ],
    [
      busyRowId,
      canDelete,
      canEdit,
      directoryLoading,
      go,
      ownerLabelFor,
      relatedLabelFor,
      rowActionCount,
      toggleComplete,
    ],
  );

  /* ----------------------------------------------------------- empty states */

  const clearAllFilters = useCallback(
    () => applyView({ owner: null, status: "all", due: "any", types: [] }),
    [applyView],
  );

  const emptyOverlay = useCallback(() => {
    if (tableQuery.isError) {
      return (
        <LoadFailedState
          what="tasks"
          action={
            <Button variant="contained" onClick={() => void tableQuery.refetch()}>
              Try again
            </Button>
          }
        />
      );
    }
    if (hasSearch) {
      return (
        <NoSearchResultsState
          term={search.trim()}
          action={
            <Button variant="outlined" onClick={() => setSearchInput("")}>
              Clear search
            </Button>
          }
        />
      );
    }
    if (hasFilters) {
      return (
        <NoMatchingItemsState
          action={
            <Button variant="outlined" onClick={clearAllFilters}>
              Clear all filters
            </Button>
          }
        />
      );
    }
    return (
      <NoDataState
        resource="tasks"
        hint="A task is anything worth remembering about a contact, an account or a deal — a call you made, a note, a meeting, or a follow-up you still owe. Create the first one to get started."
      />
    );
  }, [clearAllFilters, hasFilters, hasSearch, search, tableQuery]);

  const gridSlots = useMemo(
    () => ({
      noRowsOverlay: emptyOverlay,
      loadingOverlay: TasksGridLoadingOverlay,
    }),
    [emptyOverlay],
  );

  /* --------------------------------------------------------------- toolbar */

  const isMine =
    mineUnlinked || (Boolean(currentUserId) && view.owner === currentUserId);

  /** "task" / "call" / "email" — the word the delete dialog asks about. */
  const pendingTypeNoun = pendingDelete
    ? taskTypeLabel(pendingDelete.type).toLowerCase()
    : "task";

  const toolbar = (
    <>
      <TextField
        size="small"
        label="Search tasks"
        placeholder="Search tasks by title or description…"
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
                  onClick={() => setSearchInput("")}
                >
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null,
          },
        }}
      />

      <ToggleButtonGroup
        size="small"
        exclusive
        value={isMine ? "mine" : "all"}
        aria-label="Whose tasks to show"
        onChange={(_event, next) => {
          if (!next) return;
          if (next === "mine" && !currentUserId) {
            // No team member for this login — show the "not set up" state,
            // never everyone's tasks.
            applyView({ ...view, owner: null }, true);
            setMineUnlinked(true);
            return;
          }
          applyView({
            ...view,
            owner: next === "mine" ? (currentUserId ?? null) : null,
          });
        }}
      >
        <ToggleButton value="mine" disabled={!currentUserId && !meUnresolvable}>
          My tasks
        </ToggleButton>
        <ToggleButton value="all">All</ToggleButton>
      </ToggleButtonGroup>
    </>
  );

  const toolbarEnd = (
    <>
      <TaskTypeFilter
        value={view.types}
        onChange={(types) => applyView({ ...view, types })}
      />

      <TextField
        select
        size="small"
        label="Status"
        value={view.status}
        onChange={(event) =>
          applyView({ ...view, status: event.target.value as StatusFilter })
        }
        sx={{ width: { xs: "100%", sm: 150 } }}
        slotProps={{ inputLabel: { shrink: true } }}
      >
        {STATUS_OPTIONS.map((option) => (
          <MenuItem key={option} value={option}>
            {STATUS_LABEL[option]}
          </MenuItem>
        ))}
      </TextField>

      <TextField
        select
        size="small"
        label="Due"
        value={view.due === "custom" ? "custom" : view.due}
        onChange={(event) =>
          applyView({ ...view, due: event.target.value as DueFilter })
        }
        sx={{ width: { xs: "100%", sm: 190 } }}
        slotProps={{ inputLabel: { shrink: true } }}
      >
        {DUE_OPTIONS.map((option) => (
          <MenuItem
            key={option}
            value={option}
            // "No due date" and "Overdue" describe opposite rows; offering the
            // pair would guarantee an empty grid.
            disabled={option === "none" && view.status === "overdue"}
          >
            {DUE_LABEL[option]}
          </MenuItem>
        ))}
        {view.due === "custom" ? (
          <MenuItem value="custom">{DUE_LABEL.custom}</MenuItem>
        ) : null}
      </TextField>

      <Box sx={{ width: { xs: "100%", sm: 220 } }}>
        <OwnerAutocomplete
          size="small"
          label="Assignee"
          value={view.owner}
          onChange={(ownerId) => applyView({ ...view, owner: ownerId })}
        />
      </Box>

      <Typography variant="body2" color="text.secondary" aria-live="polite">
        {mineUnlinked
          ? "0 tasks"
          : tableQuery.isLoading
            ? "Loading…"
            : `${total} ${total === 1 ? "task" : "tasks"}`}
      </Typography>
    </>
  );

  const activeFilters = hasFilters ? (
    <Stack
      direction="row"
      spacing={1}
      alignItems="center"
      sx={{ flexWrap: "wrap", rowGap: 1 }}
    >
      {view.owner || mineUnlinked ? (
        <Chip
          variant="outlined"
          color="primary"
          label={
            isMine
              ? "My tasks"
              : `Assignee: ${ownerLabelFor(view.owner) || "Selected team member"}`
          }
          onDelete={() => applyView({ ...view, owner: null })}
          deleteIcon={<CloseRoundedIcon aria-label="Remove assignee filter" />}
        />
      ) : null}

      {view.types.map((type) => (
        <Chip
          key={type}
          variant="outlined"
          color="primary"
          label={`Type: ${TASK_TYPE_LABEL[type]}`}
          onDelete={() =>
            applyView({
              ...view,
              types: view.types.filter((kept) => kept !== type),
            })
          }
          deleteIcon={
            <CloseRoundedIcon
              aria-label={`Remove ${TASK_TYPE_LABEL[type]} type filter`}
            />
          }
        />
      ))}

      {view.status !== "all" ? (
        <Chip
          variant="outlined"
          color="primary"
          label={`Status: ${STATUS_LABEL[view.status]}`}
          onDelete={() => applyView({ ...view, status: "all" })}
          deleteIcon={<CloseRoundedIcon aria-label="Remove status filter" />}
        />
      ) : null}

      {view.due !== "any" ? (
        <Chip
          variant="outlined"
          color="primary"
          label={DUE_LABEL[view.due]}
          onDelete={() => applyView({ ...view, due: "any" })}
          deleteIcon={<CloseRoundedIcon aria-label="Remove due date filter" />}
        />
      ) : null}

      <Button size="small" variant="text" onClick={clearAllFilters}>
        Clear all
      </Button>
    </Stack>
  ) : null;

  return (
    <>
      <ListPageShell
        title="Tasks"
        createLabel={canCreate ? "New task" : undefined}
        toolbar={toolbar}
        toolbarEnd={toolbarEnd}
        activeFilters={activeFilters}
      >
        {mineUnlinked ? (
          <StateView
            icon={PersonOffRoundedIcon}
            heading="No tasks to show"
            body="You're not set up as a team member yet — ask an admin to add you under Admin → Team with your login email."
            action={
              <Button variant="outlined" onClick={() => applyView(view)}>
                Show all tasks
              </Button>
            }
          />
        ) : (
          <DataGrid
            {...dataGridProps}
            columns={columns}
            autoHeight
            disableColumnFilter
            disableRowSelectionOnClick
            pageSizeOptions={[10, 20, 50, 100]}
            getRowId={(row) => row.id}
            slots={gridSlots}
            aria-label="Tasks"
          />
        )}
      </ListPageShell>

      <ConfirmDialog
        open={pendingDelete !== null}
        // The list holds six types now, so a fixed "Delete task?" would ask
        // the wrong question over a logged call or an email.
        title={`Delete this ${pendingTypeNoun}?`}
        body={
          <>
            Are you sure you want to delete{" "}
            <strong>{pendingDelete ? taskTitle(pendingDelete) : ""}</strong>?{" "}
            This action cannot be undone.
          </>
        }
        confirmLabel={`Delete ${pendingTypeNoun}`}
        confirmIcon={<DeleteRoundedIcon />}
        isSubmitting={deleteState.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />

      {/*
        `/tasks/create` and `/tasks/edit/:id` render the drawer here, which is
        what keeps this list mounted (and its filters intact) while the drawer
        is open. See the route registration note in the module README comment.
      */}
      <Outlet />
    </>
  );
};
