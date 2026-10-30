import { useCallback, useEffect, useMemo, useState } from "react";
import { useDelete, useList, useNavigation } from "@refinedev/core";
import { CreateButton } from "@refinedev/mui";
import { useDataGrid } from "@refinedev/mui";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
} from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

import { ListPageShell } from "../../components/ListPageShell";
import { actionsColumnWidth, useResourceAccess } from "../../hooks/useResourceAccess";
import { arrayContainsFilter } from "../../utils/crudFilters";
import { ChannelChips } from "./components/Chips";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { EmptyState } from "./components/EmptyState";
import {
  CHANNEL_OPTIONS,
  LIST_SUBSCRIPTIONS_RESOURCE,
  LISTS_RESOURCE,
  channelLabel,
  filterValue,
  formatDate,
  friendlyErrorMessage,
  listChannels,
  type ListRecord,
} from "./types";

/** Stable hook inputs — see the skill's "keep query inputs stable" rule. */
const NO_PAGINATION = { mode: "off" } as const;
const ACTIVE_COUNT_META = {
  aggregate: ["count(*)"],
  groupBy: ["list_id"],
};
const SEARCH_DEBOUNCE_MS = 400;

/**
 * `count(*)` comes back as `count`; tolerate the other shapes the aggregate
 * endpoint could name it so a rename degrades to "—" rather than a wrong number.
 */
const readAggregateCount = (row: Record<string, unknown>): number | undefined => {
  const raw =
    row?.count ?? row?.count_all ?? row?.["count(*)"] ?? row?.count_id;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export const ListsList = () => {
  // Row actions are hand-rolled `GridActionsCellItem`s, which ask Cerbos
  // nothing on their own - see `useResourceAccess`.
  const { canEdit, canDelete } = useResourceAccess();
  const rowActionCount = 1 + (canEdit ? 1 : 0) + (canDelete ? 1 : 0);
  const { show, edit } = useNavigation();

  const {
    dataGridProps,
    filters,
    setFilters,
    setCurrentPage,
    tableQuery,
  } = useDataGrid<ListRecord>({
    resource: LISTS_RESOURCE,
    sorters: { initial: [{ field: "created_at", order: "desc" }] },
    pagination: { pageSize: 10 },
  });

  const searchFilterValue = filterValue(filters, "search") ?? "";
  const channelFilterValue = filterValue(filters, "channels") ?? "";

  const [searchInput, setSearchInput] = useState(searchFilterValue);

  // Debounced server-side search — pushed into Refine's `filters[]`, never
  // re-applied to fetched rows.
  useEffect(() => {
    if (searchInput === searchFilterValue) return;

    const timer = window.setTimeout(() => {
      setCurrentPage(1);
      setFilters(
        [
          {
            field: "search",
            operator: "eq",
            value: searchInput.trim() || undefined,
          },
        ],
        "merge",
      );
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [searchInput, searchFilterValue, setFilters, setCurrentPage]);

  const handleChannelChange = useCallback(
    (next: string) => {
      setCurrentPage(1);
      setFilters([arrayContainsFilter("channels", next)], "merge");
    },
    [setCurrentPage, setFilters],
  );

  const clearSearch = useCallback(() => setSearchInput(""), []);

  /** "Clear all" resets filters and keeps search (§4.1 item 4). */
  const clearAllFilters = useCallback(() => {
    setCurrentPage(1);
    setFilters([arrayContainsFilter("channels", undefined)], "merge");
  }, [setCurrentPage, setFilters]);

  const rows = useMemo(
    () => (tableQuery.data?.data ?? []) as ListRecord[],
    [tableQuery.data],
  );
  const total = tableQuery.data?.total ?? 0;

  const listIds = useMemo(() => rows.map((row) => row.id), [rows]);

  const activeCountFilters = useMemo(
    () => [
      { field: "status", operator: "eq" as const, value: "subscribed" },
      { field: "list_id", operator: "in" as const, value: listIds },
    ],
    [listIds],
  );

  /**
   * Active contacts per list — one grouped aggregate for the whole page, not a
   * request per row. `status = 'subscribed'` is what "active" means for a
   * consent channel.
   */
  const { result: activeCountResult, query: activeCountQuery } = useList({
    resource: LIST_SUBSCRIPTIONS_RESOURCE,
    filters: activeCountFilters,
    pagination: NO_PAGINATION,
    meta: ACTIVE_COUNT_META,
    queryOptions: { enabled: listIds.length > 0 },
  });

  const activeCountByList = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of (activeCountResult?.data ?? []) as Record<
      string,
      unknown
    >[]) {
      const listId = row?.list_id;
      const count = readAggregateCount(row);
      if (typeof listId === "string" && count !== undefined) {
        map.set(listId, count);
      }
    }
    return map;
  }, [activeCountResult?.data]);

  const countsPending = activeCountQuery.isFetching && listIds.length > 0;
  const countsFailed = activeCountQuery.isError;

  const [pendingDelete, setPendingDelete] = useState<ListRecord | null>(null);
  const { mutate: deleteList, mutation: deleteMutation } = useDelete();

  const confirmDelete = () => {
    if (!pendingDelete) return;

    deleteList(
      {
        resource: LISTS_RESOURCE,
        id: pendingDelete.id,
        successNotification: {
          message: `List “${pendingDelete.name}” deleted.`,
          type: "success",
        },
        errorNotification: (error) => ({
          message: friendlyErrorMessage(
            error,
            `Couldn't delete “${pendingDelete.name}”. Try again.`,
          ),
          type: "error",
        }),
      },
      { onSuccess: () => setPendingDelete(null) },
    );
  };

  const columns = useMemo<GridColDef<ListRecord>[]>(
    () => [
      {
        field: "name",
        headerName: "List name",
        flex: 1.4,
        minWidth: 200,
        renderCell: ({ row }) => (
          <Tooltip title={row.name}>
            <Box
              component="span"
              sx={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontWeight: 600,
              }}
            >
              {row.name}
            </Box>
          </Tooltip>
        ),
      },
      {
        field: "description",
        headerName: "Description",
        flex: 1.6,
        minWidth: 200,
        sortable: false,
        renderCell: ({ row }) =>
          row.description ? (
            <Tooltip title={row.description}>
              <Box
                component="span"
                sx={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {row.description}
              </Box>
            </Tooltip>
          ) : (
            <span>—</span>
          ),
      },
      {
        field: "channels",
        headerName: "Marketing channels",
        width: 200,
        // A list can collect consent for more than one channel, so the cell
        // shows every one of them rather than a single chip.
        sortable: false,
        renderCell: ({ row }) => <ChannelChips values={listChannels(row)} />,
      },
      {
        field: "active_contacts",
        headerName: "Active contacts",
        width: 160,
        sortable: false,
        renderCell: ({ row }) => {
          if (countsFailed) {
            return (
              <Tooltip title="Subscriber counts couldn't be loaded">
                <span>—</span>
              </Tooltip>
            );
          }
          if (countsPending && !activeCountByList.has(row.id)) {
            return <Skeleton variant="text" width={32} />;
          }
          return <span>{(activeCountByList.get(row.id) ?? 0).toLocaleString()}</span>;
        },
      },
      {
        field: "created_at",
        headerName: "Created",
        width: 150,
        renderCell: ({ row }) => <span>{formatDate(row.created_at)}</span>,
      },
      {
        field: "actions",
        type: "actions",
        headerName: "Actions",
        // Shrinks as actions are gated away - see `useResourceAccess`.
        width: actionsColumnWidth(rowActionCount),
        align: "right",
        headerAlign: "right",
        getActions: ({ row }) => [
          <GridActionsCellItem
            key="members"
            icon={<GroupsRoundedIcon />}
            label={`View subscribers of ${row.name}`}
            onClick={() => show(LISTS_RESOURCE, row.id)}
          />,
          ...(canEdit
            ? [
                <GridActionsCellItem
                  key="edit"
                  icon={<EditRoundedIcon />}
                  label={`Edit ${row.name}`}
                  onClick={() => edit(LISTS_RESOURCE, row.id)}
                />,
              ]
            : []),
          ...(canDelete
            ? [
                <GridActionsCellItem
                  key="delete"
                  icon={<DeleteRoundedIcon />}
                  label={`Delete ${row.name}`}
                  onClick={() => setPendingDelete(row)}
                />,
              ]
            : []),
        ],
      },
    ],
    [
      activeCountByList,
      canEdit,
      canDelete,
      rowActionCount,
      countsFailed,
      countsPending,
      edit,
      show,
    ],
  );

  const hasSearch = searchFilterValue.length > 0;
  const hasChannelFilter = channelFilterValue.length > 0;

  /**
   * Memoised: `slots` takes a component *type*, so a fresh function identity
   * every render would unmount and remount the empty state — losing focus from
   * its CTA mid-interaction.
   */
  const noRowsOverlay = useCallback(() => {
    if (tableQuery.isError) {
      return (
        <EmptyState
          variant="error"
          heading="Unable to load lists"
          body="The lists couldn't be fetched. Check your connection and try again."
          action={
            <Button variant="contained" onClick={() => tableQuery.refetch()}>
              Try again
            </Button>
          }
        />
      );
    }

    if (hasSearch) {
      return (
        <EmptyState
          variant="no-results"
          heading="No lists match your search"
          body={`Nothing matched “${searchFilterValue}”. Try a shorter or different term.`}
          action={
            <Button variant="outlined" onClick={clearSearch}>
              Clear search
            </Button>
          }
        />
      );
    }

    if (hasChannelFilter) {
      return (
        <EmptyState
          variant="no-matches"
          heading="No lists on this channel"
          body={`No ${channelLabel(channelFilterValue)} lists exist yet. Clear the filter to see every list.`}
          action={
            <Button variant="outlined" onClick={clearAllFilters}>
              Clear all filters
            </Button>
          }
        />
      );
    }

    return (
      <EmptyState
        variant="empty"
        heading="No lists yet"
        body="Lists are the subscription channels contacts consent to — an email newsletter, an SMS alert channel. Create one to start collecting subscribers."
        action={<CreateButton variant="contained">Create list</CreateButton>}
      />
    );
  }, [
    channelFilterValue,
    clearAllFilters,
    clearSearch,
    hasChannelFilter,
    hasSearch,
    searchFilterValue,
    tableQuery,
  ]);

  return (
    <>
      <ListPageShell
        title="Lists"
        createLabel="New list"
        toolbar={
          <>
            <TextField
              size="small"
              label="Search lists"
              placeholder="Search lists by name or description…"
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
                        aria-label="Clear search"
                        size="small"
                        onClick={clearSearch}
                      >
                        <CloseRoundedIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                },
              }}
            />
          </>
        }
        // Filters right-aligned, matching the reference lists.
        toolbarEnd={
          <>
            <TextField
              select
              size="small"
              label="Marketing channel"
              value={channelFilterValue}
              onChange={(event) => handleChannelChange(event.target.value)}
              sx={{ width: { xs: "100%", sm: 220 } }}
            >
              <MenuItem value="">All channels</MenuItem>
              {CHANNEL_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>

            <Box sx={{ flexGrow: 1 }} />

            <Typography
              variant="body2"
              color="text.secondary"
              aria-live="polite"
            >
              {tableQuery.isLoading
                ? "Loading lists…"
                : `${total.toLocaleString()} ${total === 1 ? "list" : "lists"}`}
            </Typography>
          </>
        }
        activeFilters={
          hasChannelFilter ? (
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" rowGap={1}>
              <Chip
                variant="outlined"
                color="primary"
                label={`Marketing channel: ${channelLabel(channelFilterValue)}`}
                onDelete={() => handleChannelChange("")}
                deleteIcon={
                  <CloseRoundedIcon aria-label="Remove Marketing channel filter" />
                }
              />
              <Button size="small" variant="text" onClick={clearAllFilters}>
                Clear all
              </Button>
            </Stack>
          ) : null
        }
      >
        <DataGrid
          {...dataGridProps}
          columns={columns}
          autoHeight
          disableColumnFilter
          disableRowSelectionOnClick
          pageSizeOptions={[10, 20, 50, 100]}
          aria-label="Lists"
          slots={{ noRowsOverlay }}
          slotProps={{
            loadingOverlay: { variant: "skeleton", noRowsVariant: "skeleton" },
          }}
        />
      </ListPageShell>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this list?"
        body={
          <>
            Are you sure you want to delete{" "}
            <strong>“{pendingDelete?.name}”</strong>? Every contact's
            subscription record for this list is deleted with it, and their
            consent history for this channel is lost. This action cannot be
            undone.
          </>
        }
        confirmLabel="Delete list"
        confirmIcon={<DeleteRoundedIcon />}
        isSubmitting={deleteMutation.isPending}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
};
