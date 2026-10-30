/**
 * Contacts list: user-configurable columns behind a
 * gear menu, Tag / List / Status filters, free-text search, bulk select and a
 * rows-per-page selector, restyled with the Taruvi design system.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router";
import { getDefaultFilter, useDeleteMany, useUpdateMany } from "@refinedev/core";
import { useDataGrid } from "@refinedev/mui";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
  type GridColumnVisibilityModel,
  type GridRowSelectionModel,
} from "@mui/x-data-grid";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import { ListPageShell, SearchHero } from "../../components";
import { actionsColumnWidth, useResourceAccess } from "../../hooks/useResourceAccess";
import FilterAltRoundedIcon from "@mui/icons-material/FilterAltRounded";
import { ConfirmDialog } from "./ConfirmDialog";
import { ContactColumnsMenu, type ColumnChoice } from "./ContactColumnsMenu";
import { useLookup } from "../../hooks/useLookup";
import { useTeamMemberDirectory } from "../../hooks/useTeamMembers";
import { EmptyState } from "./EmptyState";
import { ReferenceFilterChip, ValueFilterChip } from "./FilterChips";
import { contactDisplayName, formatDate } from "./fieldValues";
import { useDebouncedValue } from "./useDebouncedValue";
import { useReferenceOptions } from "./useReferenceOptions";
import {
  CONTACT_EMAIL_STATUSES,
  type Contact,
  type ContactEmailStatus,
} from "./types";

const COLUMN_STORAGE_KEY = "crm.contacts.columns";

const STATUS_LABEL: Record<ContactEmailStatus, string> = {
  active: "Active",
  unconfirmed: "Unconfirmed",
  unsubscribed: "Unsubscribed",
  bounced: "Bounced",
};

const STATUS_CHIP_COLOR: Record<
  ContactEmailStatus,
  "success" | "warning" | "default" | "error"
> = {
  active: "success",
  unconfirmed: "warning",
  unsubscribed: "default",
  bounced: "error",
};

/** Default column set: Full Name, Email, Date Created, Phone, Account. */
const DEFAULT_VISIBILITY: GridColumnVisibilityModel = {
  last_name: true,
  email: true,
  created_at: true,
  phone: true,
  account_id: true,
  email_status: false,
  owner_id: false,
  lead_source_id: false,
  score: false,
  updated_at: false,
  actions: true,
};

const COLUMN_CHOICES: ColumnChoice[] = [
  { field: "last_name", label: "Full Name", locked: true },
  { field: "email", label: "Email", locked: true },
  { field: "created_at", label: "Date Created" },
  { field: "phone", label: "Phone" },
  { field: "account_id", label: "Account" },
  { field: "email_status", label: "Status" },
  { field: "owner_id", label: "Owner" },
  { field: "lead_source_id", label: "Lead Source" },
  { field: "score", label: "Score" },
  { field: "updated_at", label: "Last Updated" },
];

const readStoredVisibility = (): GridColumnVisibilityModel => {
  if (typeof window === "undefined") return DEFAULT_VISIBILITY;
  try {
    const raw = window.localStorage.getItem(COLUMN_STORAGE_KEY);
    if (!raw) return DEFAULT_VISIBILITY;
    return { ...DEFAULT_VISIBILITY, ...(JSON.parse(raw) as GridColumnVisibilityModel) };
  } catch {
    return DEFAULT_VISIBILITY;
  }
};

const TRUNCATE = { overflow: "hidden", textOverflow: "ellipsis" } as const;

export const ContactList = () => {
  const navigate = useNavigate();
  // Row actions are hand-rolled `GridActionsCellItem`s, which ask Cerbos
  // nothing on their own - see `useResourceAccess`.
  const { canEdit, canDelete } = useResourceAccess();
  const rowActionCount = 1 + (canEdit ? 1 : 0) + (canDelete ? 1 : 0);
  const { labelFor: ownerLabelFor } = useTeamMemberDirectory();
  const { labelFor: leadSourceLabelFor } = useLookup("lead_sources");

  const listMeta = useMemo(() => ({ populate: ["account_id"] }), []);
  const initialSorters = useMemo(
    () => [{ field: "created_at", order: "desc" as const }],
    [],
  );

  const {
    dataGridProps,
    filters,
    setFilters,
    setCurrentPage,
    tableQuery,
    result,
  } = useDataGrid<Contact>({
    resource: "contacts",
    sorters: { initial: initialSorters },
    pagination: { pageSize: 10 },
    meta: listMeta,
  });

  /* ------------------------------------------------------------- search box */

  const [searchInput, setSearchInput] = useState(
    () => (getDefaultFilter("search", filters, "eq") as string) ?? "",
  );
  const debouncedSearch = useDebouncedValue(searchInput);
  const appliedSearch = (getDefaultFilter("search", filters, "eq") as string) ?? "";

  useEffect(() => {
    const next = debouncedSearch.trim();
    if (next === appliedSearch) return;
    setFilters((prev) => {
      const rest = prev.filter((f) => !("field" in f) || f.field !== "search");
      return next ? [...rest, { field: "search", operator: "eq", value: next }] : rest;
    });
    setCurrentPage(1);
  }, [debouncedSearch, appliedSearch, setFilters, setCurrentPage]);

  /* ---------------------------------------------------------------- filters */

  const tagFilterValue = (getDefaultFilter("contact_tags.tag_id", filters, "eq") as string) ?? "";
  const listFilterValue =
    (getDefaultFilter("list_subscriptions.list_id", filters, "eq") as string) ?? "";
  const statusFilterValue =
    (getDefaultFilter("email_status", filters, "eq") as string) ?? "";

  const applyFilter = useCallback(
    (field: string, value: string | null) => {
      setFilters((prev) => {
        const rest = prev.filter((f) => !("field" in f) || f.field !== field);
        return value ? [...rest, { field, operator: "eq", value }] : rest;
      });
      setCurrentPage(1);
    },
    [setFilters, setCurrentPage],
  );

  const tagOptions = useReferenceOptions("tags");
  const listOptions = useReferenceOptions("lists");

  const activeFilterCount =
    (tagFilterValue ? 1 : 0) + (listFilterValue ? 1 : 0) + (statusFilterValue ? 1 : 0);

  const clearAllFilters = useCallback(() => {
    setFilters((prev) =>
      prev.filter(
        (f) =>
          !("field" in f) ||
          !["contact_tags.tag_id", "list_subscriptions.list_id", "email_status"].includes(
            f.field,
          ),
      ),
    );
    setCurrentPage(1);
  }, [setFilters, setCurrentPage]);

  /* ------------------------------------------------------------ column prefs */

  const [visibility, setVisibility] = useState<GridColumnVisibilityModel>(
    readStoredVisibility,
  );

  useEffect(() => {
    window.localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(visibility));
  }, [visibility]);

  /* -------------------------------------------------------------- selection */

  const [selection, setSelection] = useState<GridRowSelectionModel>([]);
  const selectedIds = useMemo(() => selection.map(String), [selection]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Contact | null>(null);
  const [bulkStatusAnchor, setBulkStatusAnchor] = useState<HTMLElement | null>(null);

  const { mutate: deleteMany, mutation: deleteManyMutation } = useDeleteMany();
  const { mutate: updateMany } = useUpdateMany();

  const clearSelection = () => setSelection([]);

  const runBulkDelete = () => {
    deleteMany(
      {
        resource: "contacts",
        ids: selectedIds,
        successNotification: () => ({
          message: `${selectedIds.length} ${
            selectedIds.length === 1 ? "contact" : "contacts"
          } deleted`,
          type: "success",
        }),
        errorNotification: () => ({
          message: "Some contacts could not be deleted. Refresh and try again.",
          type: "error",
        }),
      },
      {
        onSuccess: () => {
          setBulkDeleteOpen(false);
          clearSelection();
        },
      },
    );
  };

  const runBulkStatus = (status: ContactEmailStatus) => {
    updateMany(
      {
        resource: "contacts",
        ids: selectedIds,
        // `updated_at` has no DB trigger — the app sets it.
        values: { email_status: status, updated_at: new Date().toISOString() },
        successNotification: () => ({
          message: `${selectedIds.length} ${
            selectedIds.length === 1 ? "contact" : "contacts"
          } set to ${STATUS_LABEL[status]}`,
          type: "success",
        }),
        errorNotification: () => ({
          message: "Some contacts could not be updated. Refresh and try again.",
          type: "error",
        }),
      },
      { onSuccess: () => clearSelection() },
    );
  };

  const runSingleDelete = () => {
    if (!pendingDelete) return;
    deleteMany(
      {
        resource: "contacts",
        ids: [pendingDelete.id],
        successNotification: () => ({
          message: `${contactDisplayName(pendingDelete)} deleted`,
          type: "success",
        }),
        errorNotification: () => ({
          message: "Could not delete this contact. Try again.",
          type: "error",
        }),
      },
      { onSuccess: () => setPendingDelete(null) },
    );
  };

  /* ---------------------------------------------------------------- columns */

  const columns = useMemo<GridColDef<Contact>[]>(
    () => [
      {
        field: "last_name",
        headerName: "Full Name",
        flex: 1.2,
        minWidth: 180,
        renderCell: ({ row }) => {
          const name = contactDisplayName(row);
          return (
            <Tooltip title={name}>
              <Link
                component={RouterLink}
                to={`/contacts/show/${row.id}`}
                sx={TRUNCATE}
              >
                {name}
              </Link>
            </Tooltip>
          );
        },
      },
      {
        field: "email",
        headerName: "Email",
        flex: 1.2,
        minWidth: 200,
        renderCell: ({ value }) => (
          <Tooltip title={String(value ?? "")}>
            <Box component="span" sx={TRUNCATE}>
              {value || "—"}
            </Box>
          </Tooltip>
        ),
      },
      {
        field: "created_at",
        headerName: "Date Created",
        width: 150,
        valueFormatter: (value) => formatDate(value),
      },
      {
        field: "phone",
        headerName: "Phone",
        width: 150,
        renderCell: ({ value }) => (value ? String(value) : "—"),
      },
      {
        field: "account_id",
        headerName: "Account",
        flex: 1,
        minWidth: 160,
        sortable: false,
        renderCell: ({ value }) => {
          const name =
            value && typeof value === "object" ? (value as { name?: string }).name : null;
          return (
            <Tooltip title={name ?? ""}>
              <Box component="span" sx={TRUNCATE}>
                {name || "—"}
              </Box>
            </Tooltip>
          );
        },
      },
      {
        field: "email_status",
        headerName: "Status",
        width: 150,
        renderCell: ({ value }) => {
          const status = (value as ContactEmailStatus) ?? "active";
          return (
            <Chip
              size="small"
              color={STATUS_CHIP_COLOR[status] ?? "default"}
              label={(STATUS_LABEL[status] ?? status).toUpperCase()}
            />
          );
        },
      },
      {
        field: "owner_id",
        headerName: "Owner",
        width: 170,
        sortable: false,
        renderCell: ({ value }) => {
          const name = ownerLabelFor(value ? String(value) : null);
          return (
            <Tooltip title={name}>
              <Box component="span" sx={TRUNCATE}>
                {name || "—"}
              </Box>
            </Tooltip>
          );
        },
      },
      {
        field: "lead_source_id",
        headerName: "Lead Source",
        width: 160,
        sortable: false,
        renderCell: ({ value }) => {
          const name = leadSourceLabelFor(value ? String(value) : null);
          return (
            <Tooltip title={name}>
              <Box component="span" sx={TRUNCATE}>
                {name || "—"}
              </Box>
            </Tooltip>
          );
        },
      },
      {
        field: "score",
        headerName: "Score",
        width: 100,
        renderCell: ({ value }) =>
          value == null ? "—" : Number(value).toLocaleString("en-US"),
      },
      {
        field: "updated_at",
        headerName: "Last Updated",
        width: 150,
        valueFormatter: (value) => formatDate(value),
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
            key="show"
            icon={<VisibilityRoundedIcon />}
            label={`Open ${contactDisplayName(row)}`}
            onClick={() => navigate(`/contacts/show/${row.id}`)}
          />,
          ...(canEdit
            ? [
                <GridActionsCellItem
                  key="edit"
                  icon={<EditRoundedIcon />}
                  label={`Edit ${contactDisplayName(row)}`}
                  onClick={() => navigate(`/contacts/edit/${row.id}`)}
                />,
              ]
            : []),
          ...(canDelete
            ? [
                <GridActionsCellItem
                  key="delete"
                  icon={<DeleteRoundedIcon />}
                  label={`Delete ${contactDisplayName(row)}`}
                  onClick={() => setPendingDelete(row)}
                />,
              ]
            : []),
        ],
      },
    ],
    [navigate, ownerLabelFor, leadSourceLabelFor],
  );

  /* ----------------------------------------------------------- empty states */

  const total = result?.total ?? 0;
  const hasSearch = appliedSearch !== "";
  const hasFilters = activeFilterCount > 0;

  // Memoised: MUI remounts a slot component whose identity changes, which would
  // re-run the empty state's enter transition on every keystroke.
  const NoRows = useCallback(() => {
    if (hasSearch) {
      return (
        <EmptyState
          variant="no-results"
          heading="No contacts found"
          body={`Nothing matches “${appliedSearch}”. Try a different name, email or phone number.`}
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
        <EmptyState
          variant="no-matches"
          heading="No matching contacts"
          body="No contact matches the filters you've applied."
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
        variant="no-data"
        heading="No contacts yet"
        body="Contacts are the people you do business with. Add the first one to get started."
        action={
          <Button variant="contained" component={RouterLink} to="/contacts/create">
            Create contact
          </Button>
        }
      />
    );
  }, [appliedSearch, clearAllFilters, hasFilters, hasSearch]);

  /* ---------------------------------------------------------------- toolbar */

  /**
   * Search is promoted out of the toolbar into the band above the table, as it
   * is on the reference Contacts screen. The filters stay in the toolbar, right
   * aligned — also as there.
   */
  const hero = (
    <SearchHero
      heading="Find the contacts you need"
      label="Search contacts"
      placeholder="Search contacts by name, email or phone…"
      value={searchInput}
      onChange={setSearchInput}
      action={
        <Button
          size="small"
          variant="text"
          component={RouterLink}
          to="/segments"
          startIcon={<FilterAltRoundedIcon />}
        >
          Browse segments
        </Button>
      }
    />
  );

  const toolbarEnd = (
    <>
      <Autocomplete
        size="small"
        sx={{ width: { xs: "100%", sm: 200 } }}
        options={tagOptions.options}
        loading={tagOptions.isFetching}
        value={tagOptions.options.find((o) => o.id === tagFilterValue) ?? null}
        getOptionLabel={(option) => option.name}
        isOptionEqualToValue={(option, current) => option.id === current.id}
        onInputChange={(_event, next) => tagOptions.setSearch(next)}
        onChange={(_event, next) => applyFilter("contact_tags.tag_id", next?.id ?? null)}
        filterOptions={(items) => items}
        noOptionsText="No tags found"
        renderInput={(params) => (
          <TextField {...params} label="Tag" slotProps={{ inputLabel: { shrink: true } }} />
        )}
      />

      <Autocomplete
        size="small"
        sx={{ width: { xs: "100%", sm: 200 } }}
        options={listOptions.options}
        loading={listOptions.isFetching}
        value={listOptions.options.find((o) => o.id === listFilterValue) ?? null}
        getOptionLabel={(option) => option.name}
        isOptionEqualToValue={(option, current) => option.id === current.id}
        onInputChange={(_event, next) => listOptions.setSearch(next)}
        onChange={(_event, next) =>
          applyFilter("list_subscriptions.list_id", next?.id ?? null)
        }
        filterOptions={(items) => items}
        noOptionsText="No lists found"
        renderInput={(params) => (
          <TextField {...params} label="List" slotProps={{ inputLabel: { shrink: true } }} />
        )}
      />

      <TextField
        select
        size="small"
        label="Status"
        value={statusFilterValue}
        onChange={(event) => applyFilter("email_status", event.target.value || null)}
        sx={{ width: { xs: "100%", sm: 180 } }}
        slotProps={{ inputLabel: { shrink: true } }}
      >
        <MenuItem value="">All statuses</MenuItem>
        {CONTACT_EMAIL_STATUSES.map((status) => (
          <MenuItem key={status} value={status}>
            {STATUS_LABEL[status]}
          </MenuItem>
        ))}
      </TextField>

      <ContactColumnsMenu
        choices={COLUMN_CHOICES}
        visible={visibility as Record<string, boolean>}
        onToggle={(field) =>
          setVisibility((prev) => ({ ...prev, [field]: !prev[field] }))
        }
        onReset={() => setVisibility(DEFAULT_VISIBILITY)}
      />
    </>
  );

  const activeFilters =
    activeFilterCount > 0 ? (
      <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }} alignItems="center">
        {tagFilterValue ? (
          <ReferenceFilterChip
            resource="tags"
            id={tagFilterValue}
            fieldLabel="Tag"
            onDelete={() => applyFilter("contact_tags.tag_id", null)}
          />
        ) : null}
        {listFilterValue ? (
          <ReferenceFilterChip
            resource="lists"
            id={listFilterValue}
            fieldLabel="List"
            onDelete={() => applyFilter("list_subscriptions.list_id", null)}
          />
        ) : null}
        {statusFilterValue ? (
          <ValueFilterChip
            fieldLabel="Status"
            value={STATUS_LABEL[statusFilterValue as ContactEmailStatus] ?? statusFilterValue}
            onDelete={() => applyFilter("email_status", null)}
          />
        ) : null}
        <Button size="small" variant="text" onClick={clearAllFilters}>
          Clear all
        </Button>
      </Stack>
    ) : null;

  /* ------------------------------------------------------------------ render */

  return (
    <ListPageShell
      title="Contacts"
      createLabel="New contact"
      hero={hero}
      toolbar={null}
      toolbarEnd={toolbarEnd}
      activeFilters={activeFilters}
    >
      <Box aria-live="polite" sx={{ mb: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {tableQuery.isLoading
            ? "Loading contacts…"
            : `${total.toLocaleString("en-US")} ${total === 1 ? "contact" : "contacts"}`}
        </Typography>
      </Box>

      {selectedIds.length > 0 ? (
        <Box
          aria-live="polite"
          sx={{
            bgcolor: "primary.main",
            color: "primary.contrastText",
            borderRadius: 1.25,
            px: 2,
            py: 1,
            mb: 2,
            display: "flex",
            alignItems: "center",
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          <Typography sx={{ flex: 1, fontWeight: 600 }}>
            {selectedIds.length} {selectedIds.length === 1 ? "contact" : "contacts"}{" "}
            selected
          </Typography>

          <Button
            variant="outlined"
            aria-haspopup="true"
            aria-expanded={Boolean(bulkStatusAnchor)}
            onClick={(event) => setBulkStatusAnchor(event.currentTarget)}
            sx={{ color: "inherit", borderColor: "rgba(255,255,255,0.7)" }}
          >
            Set status
          </Button>
          <Menu
            anchorEl={bulkStatusAnchor}
            open={Boolean(bulkStatusAnchor)}
            onClose={() => setBulkStatusAnchor(null)}
          >
            {CONTACT_EMAIL_STATUSES.map((status) => (
              <MenuItem
                key={status}
                onClick={() => {
                  setBulkStatusAnchor(null);
                  runBulkStatus(status);
                }}
              >
                {STATUS_LABEL[status]}
              </MenuItem>
            ))}
          </Menu>

          <Button
            variant="outlined"
            startIcon={<DeleteRoundedIcon />}
            onClick={() => setBulkDeleteOpen(true)}
            sx={{ color: "inherit", borderColor: "rgba(255,255,255,0.7)" }}
          >
            Delete
          </Button>

          <IconButton
            aria-label="Clear selection"
            sx={{ color: "inherit" }}
            onClick={clearSelection}
          >
            <CloseRoundedIcon />
          </IconButton>
        </Box>
      ) : null}

      {tableQuery.isError ? (
        <EmptyState
          variant="error"
          heading="Unable to load contacts"
          body="The contact list couldn't be fetched. Check your connection and try again."
          action={
            <Button variant="contained" onClick={() => tableQuery.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <Box aria-busy={tableQuery.isLoading || undefined}>
          <DataGrid
            {...dataGridProps}
            columns={columns}
            autoHeight
            checkboxSelection
            disableColumnFilter
            disableRowSelectionOnClick
            rowSelectionModel={selection}
            onRowSelectionModelChange={setSelection}
            columnVisibilityModel={visibility}
            onColumnVisibilityModelChange={setVisibility}
            pageSizeOptions={[10, 20, 50, 100]}
            slots={{ noRowsOverlay: NoRows }}
            aria-label="Contacts"
          />
        </Box>
      )}

      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Delete ${selectedIds.length} ${
          selectedIds.length === 1 ? "contact" : "contacts"
        }?`}
        body={
          <>
            Deleting {selectedIds.length}{" "}
            {selectedIds.length === 1 ? "contact" : "contacts"} also removes their
            tags, list subscriptions, notes and tasks. This action cannot be undone.
          </>
        }
        confirmLabel={`Delete ${selectedIds.length} ${
          selectedIds.length === 1 ? "contact" : "contacts"
        }`}
        confirmIcon={<DeleteRoundedIcon />}
        isSubmitting={deleteManyMutation.isPending}
        onCancel={() => setBulkDeleteOpen(false)}
        onConfirm={runBulkDelete}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this contact?"
        body={
          <>
            Are you sure you want to delete{" "}
            <strong>“{contactDisplayName(pendingDelete ?? undefined)}”</strong>?
            Their tags, list subscriptions, notes and tasks are deleted with them.
            This action cannot be undone.
          </>
        }
        confirmLabel="Delete contact"
        confirmIcon={<DeleteRoundedIcon />}
        isSubmitting={deleteManyMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={runSingleDelete}
      />
    </ListPageShell>
  );
};
