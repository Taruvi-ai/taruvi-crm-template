import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useDelete,
  useNavigation,
  type CrudFilter,
  type LogicalFilter,
} from "@refinedev/core";
import { useDataGrid } from "@refinedev/mui";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
  type GridRenderCellParams,
} from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

import { ListPageShell } from "../../components";
import { actionsColumnWidth, useResourceAccess } from "../../hooks/useResourceAccess";
import {
  NO_MATCH_ID,
  TAGS_PAGE_SIZE_OPTIONS,
  TAGS_RESOURCE,
  TAG_USAGE_MODE_LABELS,
  type TagUsageMode,
} from "./constants";
import { DeleteTagDialog } from "./DeleteTagDialog";
import { TagsEmptyState, type TagsEmptyVariant } from "./TagsEmptyState";
import { TagsGridSkeleton } from "./TagsGridSkeleton";
import { useTagUsageCounts } from "./useTagUsageCounts";
import type { Tag } from "./types";

const SEARCH_DEBOUNCE_MS = 400;

const isFieldFilter = (filter: CrudFilter): filter is LogicalFilter =>
  "field" in filter;

const findFilterValue = (filters: CrudFilter[], field: string): unknown =>
  filters.find((filter) => isFieldFilter(filter) && filter.field === field)
    ?.value;

/** Replaces (or removes) a single field filter, leaving the rest untouched. */
const replaceFilter = (
  previous: CrudFilter[],
  field: string,
  next?: CrudFilter,
): CrudFilter[] => [
  ...previous.filter((filter) => !isFieldFilter(filter) || filter.field !== field),
  ...(next ? [next] : []),
];

export const TagList = () => {
  const { edit } = useNavigation();
  // Row actions are hand-rolled `GridActionsCellItem`s, which ask Cerbos
  // nothing on their own — see `useResourceAccess`.
  const { canEdit, canDelete } = useResourceAccess();
  const rowActionCount = (canEdit ? 1 : 0) + (canDelete ? 1 : 0);
  const usage = useTagUsageCounts();

  /**
   * Usage mode is local state rather than a URL-synced Refine filter on
   * purpose: it resolves to an `id in/nin [...]` filter over every used tag id,
   * which would put dozens of UUIDs in the address bar. The *filtering* is
   * still server-side — it goes into `filters.permanent` below, never a
   * `.filter()` over fetched rows.
   */
  const [usageMode, setUsageMode] = useState<TagUsageMode>("all");

  const permanentFilters = useMemo<CrudFilter[]>(() => {
    const filters: CrudFilter[] = [];

    if (usageMode !== "all" && usage.isComplete) {
      filters.push({
        field: "id",
        operator: usageMode === "used" ? "in" : "nin",
        value: usage.usedTagIds.length ? usage.usedTagIds : [NO_MATCH_ID],
      });
    }

    return filters;
  }, [usageMode, usage.isComplete, usage.usedTagIds]);

  const { dataGridProps, filters, setFilters, setCurrentPage, tableQuery, result } =
    useDataGrid<Tag>({
      resource: TAGS_RESOURCE,
      filters: { permanent: permanentFilters },
      sorters: { initial: [{ field: "name", order: "asc" }] },
      pagination: { pageSize: TAGS_PAGE_SIZE_OPTIONS[0] },
    });

  // ── Search ────────────────────────────────────────────────────────────────
  // `?search=` full-text search is enabled on `tags` and reaches
  // the API as a server-side filter, not a client-side scan.
  const appliedSearch = String(findFilterValue(filters, "search") ?? "");
  const [searchInput, setSearchInput] = useState(appliedSearch);

  const applySearch = useCallback(
    (value: string) => {
      setCurrentPage(1);
      setFilters((previous) =>
        replaceFilter(
          previous,
          "search",
          value ? { field: "search", operator: "eq", value } : undefined,
        ),
      );
    },
    [setFilters, setCurrentPage],
  );

  useEffect(() => {
    if (searchInput === appliedSearch) return;
    const timer = setTimeout(() => applySearch(searchInput), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, appliedSearch, applySearch]);

  // ── Status filter ─────────────────────────────────────────────────────────
  const statusFilterValue = findFilterValue(filters, "is_active");
  const statusMode =
    statusFilterValue === true || statusFilterValue === "true"
      ? "active"
      : statusFilterValue === false || statusFilterValue === "false"
        ? "inactive"
        : "all";

  const setStatusMode = useCallback(
    (mode: "all" | "active" | "inactive") => {
      setCurrentPage(1);
      setFilters((previous) =>
        replaceFilter(
          previous,
          "is_active",
          mode === "all"
            ? undefined
            : { field: "is_active", operator: "eq", value: mode === "active" },
        ),
      );
    },
    [setFilters, setCurrentPage],
  );

  const changeUsageMode = useCallback(
    (mode: TagUsageMode) => {
      setCurrentPage(1);
      setUsageMode(mode);
    },
    [setCurrentPage],
  );

  const clearAllFilters = useCallback(() => {
    setStatusMode("all");
    changeUsageMode("all");
  }, [setStatusMode, changeUsageMode]);

  const clearSearch = useCallback(() => {
    setSearchInput("");
    applySearch("");
  }, [applySearch]);

  const hasFilters = statusMode !== "all" || usageMode !== "all";
  const hasSearch = appliedSearch.length > 0;

  // ── Delete ────────────────────────────────────────────────────────────────
  const [tagToDelete, setTagToDelete] = useState<Tag | null>(null);
  const { mutate: deleteTag, mutation: deleteMutation } = useDelete();

  const confirmDelete = useCallback(() => {
    if (!tagToDelete) return;

    deleteTag(
      {
        resource: TAGS_RESOURCE,
        id: tagToDelete.id,
        successNotification: {
          message: `Tag “${tagToDelete.name}” deleted`,
          type: "success",
        },
        errorNotification: {
          message: `“${tagToDelete.name}” could not be deleted. Try again.`,
          type: "error",
        },
      },
      {
        onSuccess: () => {
          setTagToDelete(null);
          // Removing a tag cascades its `contact_tags` rows, so the usage
          // counts are stale until this refetches.
          usage.refetch();
        },
      },
    );
  }, [deleteTag, tagToDelete, usage]);

  // ── Columns ───────────────────────────────────────────────────────────────
  const columns = useMemo<GridColDef<Tag>[]>(
    () => [
      {
        field: "name",
        headerName: "Name",
        flex: 1.1,
        minWidth: 180,
        renderCell: ({ row }: GridRenderCellParams<Tag>) => (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
            <Box
              aria-hidden="true"
              sx={{
                flex: "0 0 auto",
                width: 12,
                height: 12,
                borderRadius: "3px",
                bgcolor: row.color ?? "transparent",
                border: row.color ? "none" : "1px dashed",
                borderColor: "text.secondary",
              }}
            />
            <Tooltip title={row.name}>
              <Box
                component="span"
                sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {row.name}
              </Box>
            </Tooltip>
          </Stack>
        ),
      },
      {
        field: "description",
        headerName: "Description",
        flex: 1.6,
        minWidth: 220,
        sortable: false,
        renderCell: ({ row }: GridRenderCellParams<Tag>) =>
          row.description ? (
            <Tooltip title={row.description}>
              <Box
                component="span"
                sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {row.description}
              </Box>
            </Tooltip>
          ) : (
            <Box component="span" sx={{ color: "text.secondary" }}>
              —
            </Box>
          ),
      },
      {
        field: "usage",
        headerName: "Contacts",
        width: 130,
        sortable: false,
        renderCell: ({ row }: GridRenderCellParams<Tag>) => {
          if (usage.isLoading) {
            return (
              <Box component="span" sx={{ color: "text.secondary" }}>
                …
              </Box>
            );
          }

          if (!usage.isComplete) {
            return (
              <Tooltip title="Contact counts are unavailable right now">
                <Box component="span" sx={{ color: "text.secondary" }}>
                  —
                </Box>
              </Tooltip>
            );
          }

          const count = usage.usageByTagId.get(String(row.id)) ?? 0;

          return (
            <Box
              component="span"
              sx={{ color: count === 0 ? "text.secondary" : "text.primary" }}
            >
              {count === 0 ? "0 — unused" : count.toLocaleString()}
            </Box>
          );
        },
      },
      {
        field: "is_active",
        headerName: "Status",
        width: 130,
        renderCell: ({ row }: GridRenderCellParams<Tag>) =>
          row.is_active === false ? (
            <Chip label="INACTIVE" />
          ) : (
            <Chip color="success" label="ACTIVE" />
          ),
      },
      // A role with neither action gets no column at all, rather than an
      // "Actions" header over an empty gutter.
      ...(rowActionCount === 0
        ? []
        : [
            {
              field: "actions",
              type: "actions" as const,
              headerName: "Actions",
              width: actionsColumnWidth(rowActionCount),
              align: "right" as const,
              headerAlign: "right" as const,
              getActions: ({ row }: { row: Tag }) => [
                ...(canEdit
                  ? [
                      <GridActionsCellItem
                        key="edit"
                        icon={<EditRoundedIcon />}
                        label={`Edit tag ${row.name}`}
                        onClick={() => edit(TAGS_RESOURCE, row.id)}
                      />,
                    ]
                  : []),
                ...(canDelete
                  ? [
                      <GridActionsCellItem
                        key="delete"
                        icon={<DeleteRoundedIcon />}
                        label={`Delete tag ${row.name}`}
                        onClick={() => setTagToDelete(row)}
                      />,
                    ]
                  : []),
              ],
            },
          ]),
    ],
    [
      edit,
      canEdit,
      canDelete,
      rowActionCount,
      usage.isComplete,
      usage.isLoading,
      usage.usageByTagId,
    ],
  );

  // ── Empty-state variant (§4.5) ────────────────────────────────────────────
  const emptyVariant: TagsEmptyVariant = tableQuery.isError
    ? "error"
    : hasSearch
      ? "search"
      : hasFilters
        ? "filters"
        : "empty";

  const total = result.total ?? 0;

  // Memoised so the DataGrid doesn't remount its overlay on every render.
  const NoRowsOverlay = useCallback(
    () => (
      <TagsEmptyState
        variant={emptyVariant}
        onClearSearch={clearSearch}
        onClearFilters={clearAllFilters}
        onRetry={() => tableQuery.refetch()}
      />
    ),
    [emptyVariant, clearSearch, clearAllFilters, tableQuery],
  );

  const gridSlots = useMemo(
    () => ({ loadingOverlay: TagsGridSkeleton, noRowsOverlay: NoRowsOverlay }),
    [NoRowsOverlay],
  );

  const activeFilterChips =
    statusMode !== "all" || usageMode !== "all" ? (
      <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap", rowGap: 1 }}>
        {statusMode !== "all" ? (
          <Chip
            variant="outlined"
            color="primary"
            label={`Status: ${statusMode === "active" ? "Active" : "Inactive"}`}
            onDelete={() => setStatusMode("all")}
            deleteIcon={<CloseRoundedIcon aria-label="Remove Status filter" />}
          />
        ) : null}
        {usageMode !== "all" ? (
          <Chip
            variant="outlined"
            color="primary"
            label={`Usage: ${TAG_USAGE_MODE_LABELS[usageMode]}`}
            onDelete={() => changeUsageMode("all")}
            deleteIcon={<CloseRoundedIcon aria-label="Remove Usage filter" />}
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
        title="Tags"
        createLabel="New tag"
        activeFilters={activeFilterChips}
        toolbar={
          <>
            <TextField
              size="small"
              label="Search tags"
              placeholder="Search tags by name or description…"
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
              label="Status"
              value={statusMode}
              onChange={(event) =>
                setStatusMode(event.target.value as "all" | "active" | "inactive")
              }
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="all">All statuses</MenuItem>
              <MenuItem value="active">Active</MenuItem>
              <MenuItem value="inactive">Inactive</MenuItem>
            </TextField>

            <TextField
              select
              size="small"
              label="Usage"
              value={usageMode}
              disabled={usage.isLoading || !usage.isComplete}
              helperText={
                !usage.isLoading && !usage.isComplete
                  ? "Contact counts unavailable"
                  : undefined
              }
              onChange={(event) => changeUsageMode(event.target.value as TagUsageMode)}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="all">{TAG_USAGE_MODE_LABELS.all}</MenuItem>
              <MenuItem value="used">{TAG_USAGE_MODE_LABELS.used}</MenuItem>
              <MenuItem value="unused">{TAG_USAGE_MODE_LABELS.unused}</MenuItem>
            </TextField>
          </>
        }
      >
        <Typography
          aria-live="polite"
          variant="body2"
          color="text.secondary"
          sx={{ mb: 1.5 }}
        >
          {tableQuery.isLoading
            ? "Loading tags…"
            : `${total.toLocaleString()} ${total === 1 ? "tag" : "tags"}${
                !hasSearch && !hasFilters && usage.isComplete && !usage.isLoading
                  ? ` · ${usage.usageByTagId.size.toLocaleString()} in use`
                  : ""
              }`}
        </Typography>

        <DataGrid
          {...dataGridProps}
          /*
           * The grid's own filter UI is off — this page owns search and filters
           * in the toolbar (one primary search control, UI_Guidelines §4.1), and
           * `useDataGrid` would otherwise hand the grid a `filterModel` item for
           * the `search` field, which is not a column.
           */
          filterModel={undefined}
          columns={columns}
          autoHeight
          disableColumnFilter
          disableColumnMenu
          disableRowSelectionOnClick
          pageSizeOptions={TAGS_PAGE_SIZE_OPTIONS}
          slots={gridSlots}
        />
      </ListPageShell>

      <DeleteTagDialog
        open={Boolean(tagToDelete)}
        tag={tagToDelete}
        usageCount={
          tagToDelete && usage.isComplete && !usage.isLoading
            ? (usage.usageByTagId.get(String(tagToDelete.id)) ?? 0)
            : null
        }
        isDeleting={deleteMutation.isPending}
        onCancel={() => setTagToDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
};
