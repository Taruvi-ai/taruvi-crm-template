import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useDelete,
  useUpdate,
  type CrudFilter,
  type LogicalFilter,
} from "@refinedev/core";
import { List, useDataGrid } from "@refinedev/mui";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
  type GridRenderCellParams,
} from "@mui/x-data-grid";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import PersonOffRoundedIcon from "@mui/icons-material/PersonOffRounded";
import HowToRegRoundedIcon from "@mui/icons-material/HowToRegRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

import { actionsColumnWidth, useResourceAccess } from "../../hooks/useResourceAccess";
import {
  TEAM_MEMBERS_RESOURCE,
  teamMemberLabel,
  type TeamMember,
} from "../../hooks/useTeamMembers";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { DeleteTeamMemberDialog } from "./DeleteTeamMemberDialog";
import { TeamEmptyState, TeamGridSkeleton, type TeamEmptyVariant } from "./TeamEmptyState";
import { TeamMemberDialog } from "./TeamMemberDialog";

const SEARCH_DEBOUNCE_MS = 400;
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

type StatusMode = "all" | "active" | "inactive";

const isFieldFilter = (filter: CrudFilter): filter is LogicalFilter => "field" in filter;

const findFilterValue = (filters: CrudFilter[], field: string): unknown =>
  filters.find((filter) => isFieldFilter(filter) && filter.field === field)?.value;

/** Replaces (or removes) one field filter, leaving the rest untouched. */
const replaceFilter = (
  previous: CrudFilter[],
  field: string,
  next?: CrudFilter,
): CrudFilter[] => [
  ...previous.filter((filter) => !isFieldFilter(filter) || filter.field !== field),
  ...(next ? [next] : []),
];

const Ellipsis = ({ value }: { value?: string | null }) =>
  value ? (
    <Tooltip title={value}>
      <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {value}
      </Box>
    </Tooltip>
  ) : (
    <Box component="span" sx={{ color: "text.secondary" }}>
      —
    </Box>
  );

type DialogState = { open: boolean; member: TeamMember | null };

/**
 * Admin → Team (`/settings/team`, `docs/spec.md` §G.2).
 *
 * Team members are the people records are owned by and tasks are assigned to —
 * the app's own table, not the platform user list. Create/edit happen in a
 * dialog over the list rather than separate routes, matching Manage Fields.
 */
export const TeamMembersPage = () => {
  // The route is not the resource's own list route, so name the resource
  // explicitly rather than letting Refine infer it from the URL.
  const { canCreate, canEdit, canDelete } = useResourceAccess(TEAM_MEMBERS_RESOURCE);
  // Edit covers both the pencil and the activate/deactivate toggle.
  const rowActionCount = (canEdit ? 2 : 0) + (canDelete ? 1 : 0);

  const { dataGridProps, filters, setFilters, setCurrentPage, tableQuery, result } =
    useDataGrid<TeamMember>({
      resource: TEAM_MEMBERS_RESOURCE,
      dataProviderName: "default",
      // One sorter only — the community DataGrid rejects a multi-column
      // sortModel (console error) and drops the second key anyway.
      sorters: { initial: [{ field: "first_name", order: "asc" }] },
      pagination: { pageSize: PAGE_SIZE_OPTIONS[0] },
    });

  // ── Search (server-side `search` over first/last name + email, §E.1) ──────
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
    const timer = setTimeout(() => applySearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, appliedSearch, applySearch]);

  const clearSearch = useCallback(() => {
    setSearchInput("");
    applySearch("");
  }, [applySearch]);

  // ── Status filter ─────────────────────────────────────────────────────────
  const statusValue = findFilterValue(filters, "is_active");
  const statusMode: StatusMode =
    statusValue === true || statusValue === "true"
      ? "active"
      : statusValue === false || statusValue === "false"
        ? "inactive"
        : "all";

  const setStatusMode = useCallback(
    (mode: StatusMode) => {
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

  const clearAllFilters = useCallback(() => setStatusMode("all"), [setStatusMode]);

  const hasSearch = appliedSearch.length > 0;
  const hasFilters = statusMode !== "all";

  // ── Create / edit dialog ──────────────────────────────────────────────────
  const [dialog, setDialog] = useState<DialogState>({ open: false, member: null });
  const openCreate = useCallback(() => setDialog({ open: true, member: null }), []);
  const openEdit = useCallback(
    (member: TeamMember) => setDialog({ open: true, member }),
    [],
  );
  // Keep `member` while the close transition runs so the title doesn't flicker.
  const closeDialog = useCallback(
    () => setDialog((previous) => ({ ...previous, open: false })),
    [],
  );

  // ── Activate / deactivate (reversible, so no confirmation) ───────────────
  const { mutate: updateMember, mutation: updateMutation } = useUpdate<TeamMember>();
  const toggleActive = useCallback(
    (member: TeamMember) => {
      const nextActive = member.is_active === false;
      const name = teamMemberLabel(member);
      updateMember({
        resource: TEAM_MEMBERS_RESOURCE,
        id: member.id,
        values: withUpdatedAt({ is_active: nextActive }),
        successNotification: {
          message: nextActive
            ? `${name} reactivated`
            : `${name} deactivated — they stay on existing records but no longer appear in pickers`,
          type: "success",
        },
        errorNotification: {
          message: `${name} could not be ${nextActive ? "reactivated" : "deactivated"}. Try again.`,
          type: "error",
        },
      });
    },
    [updateMember],
  );

  // ── Delete ────────────────────────────────────────────────────────────────
  const [memberToDelete, setMemberToDelete] = useState<TeamMember | null>(null);
  const { mutate: deleteMember, mutation: deleteMutation } = useDelete();

  const confirmDelete = useCallback(() => {
    if (!memberToDelete) return;
    const name = teamMemberLabel(memberToDelete);
    deleteMember(
      {
        resource: TEAM_MEMBERS_RESOURCE,
        id: memberToDelete.id,
        successNotification: { message: `${name} deleted`, type: "success" },
        errorNotification: {
          message: `${name} could not be deleted. Try again, or deactivate them instead.`,
          type: "error",
        },
      },
      { onSuccess: () => setMemberToDelete(null) },
    );
  }, [deleteMember, memberToDelete]);

  // ── Columns ───────────────────────────────────────────────────────────────
  const pendingId = updateMutation.isPending
    ? String(updateMutation.variables?.id ?? "")
    : "";

  const columns = useMemo<GridColDef<TeamMember>[]>(
    () => [
      {
        field: "first_name",
        headerName: "Name",
        flex: 1.2,
        minWidth: 180,
        renderCell: ({ row }: GridRenderCellParams<TeamMember>) => (
          <Ellipsis value={teamMemberLabel(row)} />
        ),
      },
      {
        field: "email",
        headerName: "Email",
        flex: 1.5,
        minWidth: 220,
        renderCell: ({ row }: GridRenderCellParams<TeamMember>) => <Ellipsis value={row.email} />,
      },
      {
        field: "job_title",
        headerName: "Job title",
        flex: 1,
        minWidth: 150,
        renderCell: ({ row }: GridRenderCellParams<TeamMember>) => (
          <Ellipsis value={row.job_title} />
        ),
      },
      {
        field: "phone",
        headerName: "Phone",
        width: 160,
        sortable: false,
        renderCell: ({ row }: GridRenderCellParams<TeamMember>) => <Ellipsis value={row.phone} />,
      },
      {
        field: "is_active",
        headerName: "Status",
        width: 130,
        renderCell: ({ row }: GridRenderCellParams<TeamMember>) =>
          row.is_active === false ? <Chip label="INACTIVE" /> : <Chip color="success" label="ACTIVE" />,
      },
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
              getActions: ({ row }: { row: TeamMember }) => {
                const name = teamMemberLabel(row);
                const inactive = row.is_active === false;
                return [
                  ...(canEdit
                    ? [
                        <GridActionsCellItem
                          key="edit"
                          icon={<EditRoundedIcon />}
                          label={`Edit ${name}`}
                          onClick={() => openEdit(row)}
                        />,
                        <GridActionsCellItem
                          key="toggle"
                          icon={inactive ? <HowToRegRoundedIcon /> : <PersonOffRoundedIcon />}
                          label={inactive ? `Reactivate ${name}` : `Deactivate ${name}`}
                          disabled={pendingId === String(row.id)}
                          onClick={() => toggleActive(row)}
                        />,
                      ]
                    : []),
                  ...(canDelete
                    ? [
                        <GridActionsCellItem
                          key="delete"
                          icon={<DeleteRoundedIcon />}
                          label={`Delete ${name}`}
                          onClick={() => setMemberToDelete(row)}
                        />,
                      ]
                    : []),
                ];
              },
            },
          ]),
    ],
    [canEdit, canDelete, rowActionCount, openEdit, toggleActive, pendingId],
  );

  // ── Empty states (§4.5) ───────────────────────────────────────────────────
  const emptyVariant: TeamEmptyVariant = tableQuery.isError
    ? "error"
    : hasSearch
      ? "search"
      : hasFilters
        ? "filters"
        : "empty";

  const NoRowsOverlay = useCallback(
    () => (
      <TeamEmptyState
        variant={emptyVariant}
        onCreate={canCreate ? openCreate : undefined}
        onClearSearch={clearSearch}
        onClearFilters={clearAllFilters}
        onRetry={() => tableQuery.refetch()}
      />
    ),
    [emptyVariant, canCreate, openCreate, clearSearch, clearAllFilters, tableQuery],
  );

  const gridSlots = useMemo(
    () => ({ loadingOverlay: TeamGridSkeleton, noRowsOverlay: NoRowsOverlay }),
    [NoRowsOverlay],
  );

  const total = result.total ?? 0;

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <List
        resource={TEAM_MEMBERS_RESOURCE}
        canCreate={false}
        title={
          <Typography variant="h2" component="h1">
            Team
          </Typography>
        }
        headerButtons={
          canCreate ? (
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openCreate}>
              New team member
            </Button>
          ) : null
        }
      >
        <Alert severity="info" sx={{ mb: 2 }}>
          Team members own records and are assigned tasks. Add a member with the same
          email as their login so &lsquo;My tasks&rsquo; works for them.
        </Alert>

        {/* Toolbar — same two-cluster layout as `ListPageShell`. */}
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "stretch", sm: "center" },
            gap: 1.5,
            flexWrap: "wrap",
            mb: 2,
          }}
        >
          <TextField
            size="small"
            label="Search team"
            placeholder="Search by name or email…"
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
                    <IconButton aria-label="Clear search" size="small" onClick={clearSearch}>
                      <CloseRoundedIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
          />
          <TextField
            select
            size="small"
            label="Status"
            value={statusMode}
            onChange={(event) => setStatusMode(event.target.value as StatusMode)}
            sx={{ minWidth: 160, ml: { sm: "auto" } }}
          >
            <MenuItem value="all">All statuses</MenuItem>
            <MenuItem value="active">Active</MenuItem>
            <MenuItem value="inactive">Inactive</MenuItem>
          </TextField>
        </Box>

        {hasFilters ? (
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            sx={{ flexWrap: "wrap", rowGap: 1, mb: 1.5 }}
          >
            <Chip
              variant="outlined"
              color="primary"
              label={`Status: ${statusMode === "active" ? "Active" : "Inactive"}`}
              onDelete={clearAllFilters}
              deleteIcon={<CloseRoundedIcon aria-label="Remove Status filter" />}
            />
            <Button size="small" variant="text" onClick={clearAllFilters}>
              Clear all
            </Button>
          </Stack>
        ) : null}

        <Typography aria-live="polite" variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {tableQuery.isLoading
            ? "Loading team members…"
            : `${total.toLocaleString()} ${total === 1 ? "team member" : "team members"}`}
        </Typography>

        <DataGrid
          {...dataGridProps}
          // Search and status live in the toolbar; the grid's own filter model
          // would otherwise receive the `search` pseudo-field.
          filterModel={undefined}
          columns={columns}
          autoHeight
          disableColumnFilter
          disableColumnMenu
          disableRowSelectionOnClick
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          slots={gridSlots}
        />
      </List>

      <TeamMemberDialog open={dialog.open} member={dialog.member} onClose={closeDialog} />

      <DeleteTeamMemberDialog
        member={memberToDelete}
        isDeleting={deleteMutation.isPending}
        onCancel={() => setMemberToDelete(null)}
        onConfirm={confirmDelete}
      />
    </Box>
  );
};
