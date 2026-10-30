import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDelete, useGo } from "@refinedev/core";
import { useDataGrid } from "@refinedev/mui";
import { DataGrid, GridActionsCellItem, type GridColDef } from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";

import { ListPageShell } from "../../components";
import { actionsColumnWidth, useResourceAccess } from "../../hooks/useResourceAccess";
import { DeleteAccountDialog } from "./DeleteAccountDialog";
import { OwnerAutocomplete } from "./OwnerAutocomplete";
import {
  GridLoadingOverlay,
  LoadFailedState,
  NoDataState,
  NoMatchingItemsState,
  NoSearchResultsState,
} from "./StateViews";
import { formatDate, toExternalHref, type AccountRecord } from "./fields";
import { useAccountCounts } from "./useAccountCounts";
import { useDebouncedValue } from "./useDebouncedValue";
import { useAccountRelationLabels } from "./useAccountRelationLabels";

/**
 * Accounts list — the columns:
 * Account Name, Contacts, Open Deals, Account Owner, Website, Date Created —
 * plus Industry and Account type, whose labels come from the user-managed pick
 * lists (docs/spec.md §E.2).
 *
 * Both counts are derived from child tables and are fetched as **two grouped
 * aggregates for the whole page**, never one query per row — see
 * `useAccountCounts`.
 */
export const AccountList = () => {
  const go = useGo();
  // Row actions are hand-rolled `GridActionsCellItem`s, which ask Cerbos
  // nothing on their own - see `useResourceAccess`.
  const { canEdit, canDelete } = useResourceAccess();
  const rowActionCount = 1 + (canEdit ? 1 : 0) + (canDelete ? 1 : 0);
  const {
    ownerLabelFor: labelFor,
    industryLabelFor,
    accountTypeLabelFor,
    isLoading: directoryLoading,
  } = useAccountRelationLabels();

  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, 400);

  const [pendingDelete, setPendingDelete] = useState<AccountRecord | null>(null);

  const initialSorters = useMemo(
    () => [{ field: "created_at", order: "desc" as const }],
    [],
  );

  // Full-text search is enabled on `accounts` and is passed
  // through `meta.search`, so matching happens in Postgres, not in React.
  const meta = useMemo(() => {
    const term = search.trim();
    return term === "" ? undefined : { search: term };
  }, [search]);

  const { dataGridProps, filters, setFilters, setCurrentPage, tableQuery } =
    useDataGrid<AccountRecord>({
      resource: "accounts",
      filters: { defaultBehavior: "replace" },
      sorters: { initial: initialSorters },
      pagination: { pageSize: 10 },
      meta,
      syncWithLocation: true,
    });

  // Narrowing the result set while parked on page 3 would show an empty grid
  // that looks like "no results". Refine does not reset the page for us.
  const lastSearch = useRef(search);
  useEffect(() => {
    if (lastSearch.current === search) return;
    lastSearch.current = search;
    setCurrentPage(1);
  }, [search, setCurrentPage]);

  const rows = dataGridProps.rows as AccountRecord[];

  const accountIds = useMemo(
    () => rows.map((row) => String(row.id)).filter(Boolean),
    [rows],
  );
  const { contactCounts, openDealCounts, isError: countsFailed } =
    useAccountCounts(accountIds);

  const { mutate: deleteAccount, mutation: deleteMutation } = useDelete();

  const total = tableQuery.data?.total ?? 0;
  const hasSearch = search.trim() !== "";

  // Filter state is read back out of Refine's `filters` (which `syncWithLocation`
  // keeps in the URL) rather than mirrored in React state — otherwise the chip
  // row and the grid disagree after a back-navigation.
  const ownerFilter = useMemo(() => {
    const match = filters.find(
      (filter) =>
        "field" in filter && filter.field === "owner_id" && filter.operator === "eq",
    );
    const value = match && "value" in match ? match.value : null;
    return value ? String(value) : null;
  }, [filters]);

  const hasOwnerFilter = ownerFilter !== null;

  const applyOwnerFilter = useCallback(
    (ownerId: string | null) => {
      setFilters(
        ownerId ? [{ field: "owner_id", operator: "eq", value: ownerId }] : [],
        "replace",
      );
      setCurrentPage(1);
    },
    [setFilters, setCurrentPage],
  );

  // "Clear all" resets the filters and keeps the search term (§4.1 item 4).
  const clearAllFilters = useCallback(
    () => applyOwnerFilter(null),
    [applyOwnerFilter],
  );

  const columns = useMemo<GridColDef<AccountRecord>[]>(() => {
    // A count that couldn't be read renders as an em-dash, never as a
    // confident `0` — a wrong zero here reads as "this account is unused".
    const countCell = (map: Record<string, number>, id: unknown) =>
      countsFailed ? "—" : String(map[String(id)] ?? 0);

    return [
      {
        field: "name",
        headerName: "Account name",
        flex: 1.4,
        minWidth: 200,
        renderCell: ({ row }) => (
          <Tooltip title={row.name ?? ""}>
            <Link
              href={`/accounts/show/${row.id}`}
              onClick={(event) => {
                event.preventDefault();
                go({ to: `/accounts/show/${row.id}` });
              }}
              underline="hover"
              sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {row.name || "Untitled account"}
            </Link>
          </Tooltip>
        ),
      },
      {
        field: "contacts_count",
        headerName: "Contacts",
        width: 110,
        sortable: false,
        filterable: false,
        renderCell: ({ row }) => countCell(contactCounts, row.id),
      },
      {
        field: "open_deals_count",
        headerName: "Open deals",
        width: 120,
        sortable: false,
        filterable: false,
        renderCell: ({ row }) => countCell(openDealCounts, row.id),
      },
      {
        field: "industry_id",
        headerName: "Industry",
        flex: 0.8,
        minWidth: 130,
        sortable: false,
        renderCell: ({ row }) => {
          if (!row.industry_id) return "—";
          const label = industryLabelFor(row.industry_id);
          if (!label) return directoryLoading ? "…" : "—";
          return (
            <Tooltip title={label}>
              <Box
                component="span"
                sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {label}
              </Box>
            </Tooltip>
          );
        },
      },
      {
        field: "account_type_id",
        headerName: "Account type",
        flex: 0.8,
        minWidth: 130,
        sortable: false,
        renderCell: ({ row }) => {
          if (!row.account_type_id) return "—";
          const label = accountTypeLabelFor(row.account_type_id);
          if (!label) return directoryLoading ? "…" : "—";
          return (
            <Tooltip title={label}>
              <Box
                component="span"
                sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {label}
              </Box>
            </Tooltip>
          );
        },
      },
      {
        field: "owner_id",
        headerName: "Account owner",
        flex: 1,
        minWidth: 160,
        sortable: false,
        renderCell: ({ row }) => {
          const label = labelFor(row.owner_id);
          if (!row.owner_id) return "—";
          if (!label) return directoryLoading ? "…" : "—";
          return (
            <Tooltip title={label}>
              <Box
                component="span"
                sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {label}
              </Box>
            </Tooltip>
          );
        },
      },
      {
        field: "website",
        headerName: "Website",
        flex: 1,
        minWidth: 160,
        renderCell: ({ row }) => {
          const href = toExternalHref(row.website);
          if (!href) return "—";
          return (
            <Link
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              underline="hover"
              sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {row.website}
            </Link>
          );
        },
      },
      {
        field: "created_at",
        headerName: "Date created",
        width: 150,
        renderCell: ({ row }) => formatDate(row.created_at) || "—",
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
            label={`View ${row.name}`}
            onClick={() => go({ to: `/accounts/show/${row.id}` })}
          />,
          ...(canEdit
            ? [
                <GridActionsCellItem
                  key="edit"
                  icon={<EditRoundedIcon />}
                  label={`Edit ${row.name}`}
                  onClick={() => go({ to: `/accounts/edit/${row.id}` })}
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
    ];
    // Rebuilding the columns when the aggregates land is what puts the numbers
    // on screen.
  }, [
    contactCounts,
    openDealCounts,
    countsFailed,
    labelFor,
    industryLabelFor,
    accountTypeLabelFor,
    directoryLoading,
    go,
  ]);

  // Which of the four empty states applies is decided by *why* the grid is
  // empty — a search miss must never be answered with "create your first
  // account" (UI_Guidelines §4.5).
  const emptyOverlay = useCallback(() => {
    if (tableQuery.isError) {
      return (
        <LoadFailedState
          what="accounts"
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
    if (hasOwnerFilter) {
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
        resource="accounts"
        hint="Accounts group the contacts and deals for a commercial client. Create the first one to get started."
      />
    );
  }, [tableQuery, hasSearch, hasOwnerFilter, search, clearAllFilters]);

  const gridSlots = useMemo(
    () => ({ noRowsOverlay: emptyOverlay, loadingOverlay: GridLoadingOverlay }),
    [emptyOverlay],
  );

  const toolbar = (
    <>
      <TextField
        size="small"
        label="Search accounts"
        placeholder="Search accounts by name or phone…"
        value={searchInput}
        onChange={(event) => setSearchInput(event.target.value)}
        sx={{ width: { xs: "100%", sm: 320 } }}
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
    </>
  );

  // Filters and the result count sit right, as they do on the reference lists.
  const toolbarEnd = (
    <>
      <Box sx={{ width: { xs: "100%", sm: 260 } }}>
        <OwnerAutocomplete
          size="small"
          label="Account owner"
          value={ownerFilter}
          onChange={applyOwnerFilter}
        />
      </Box>
      <Typography variant="body2" color="text.secondary" aria-live="polite">
        {tableQuery.isLoading ? "Loading…" : `${total} ${total === 1 ? "account" : "accounts"}`}
      </Typography>
    </>
  );

  const activeFilters =
    hasOwnerFilter ? (
      <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap", rowGap: 1 }}>
        <Chip
          variant="outlined"
          color="primary"
          label={`Owner: ${labelFor(ownerFilter) || "Selected team member"}`}
          onDelete={() => applyOwnerFilter(null)}
          deleteIcon={<CloseRoundedIcon aria-label="Remove owner filter" />}
        />
        <Button size="small" variant="text" onClick={clearAllFilters}>
          Clear all
        </Button>
      </Stack>
    ) : null;

  return (
    <>
      <ListPageShell
        title="Accounts"
        createLabel="New account"
        toolbar={toolbar}
        toolbarEnd={toolbarEnd}
        activeFilters={activeFilters}
      >
        <DataGrid
          {...dataGridProps}
          columns={columns}
          autoHeight
          disableColumnFilter
          disableRowSelectionOnClick
          pageSizeOptions={[10, 20, 50, 100]}
          getRowId={(row) => row.id}
          slots={gridSlots}
          aria-label="Accounts"
        />
      </ListPageShell>

      <DeleteAccountDialog
        open={pendingDelete !== null}
        accountName={pendingDelete?.name ?? ""}
        contactCount={pendingDelete ? contactCounts[String(pendingDelete.id)] : undefined}
        dealCount={pendingDelete ? openDealCounts[String(pendingDelete.id)] : undefined}
        isDeleting={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          deleteAccount(
            { resource: "accounts", id: pendingDelete.id },
            { onSettled: () => setPendingDelete(null) },
          );
        }}
      />
    </>
  );
};
