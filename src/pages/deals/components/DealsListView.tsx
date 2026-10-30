import { useMemo, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router";
import { useDelete } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import { useDataGrid } from "@refinedev/mui";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
} from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import { useDealStatuses } from "../../../hooks/useLookup";
import { actionsColumnWidth, useResourceAccess } from "../../../hooks/useResourceAccess";
import {
  DEALS_RESOURCE,
  DEAL_CREATE_PATH,
  DEAL_SORTERS,
  EM_DASH,
  dealEditPath,
  dealOutcomeChipColor,
  dealShowPath,
} from "../constants";
import { useContactLookup } from "../hooks/useLookups";
import type { Deal } from "../types";
import { formatDate, formatMoney, uniqueIds } from "../utils";
import { ConfirmDialog } from "./ConfirmDialog";
import { EmptyState } from "./EmptyState";

export type DealsListViewProps = {
  /** Owner / status / search / pipeline filters from the board toolbar. */
  boardFilters: CrudFilter[];
  hasFilters: boolean;
  search: string;
  onClearSearch: () => void;
  onClearFilters: () => void;
  pipelineNameOf: (id: string | null | undefined) => string;
  stageNameOf: (id: string | null | undefined) => string;
  ownerNameOf: (id: string | null | undefined) => string;
};

/**
 * The list alternative to the board — same server-side filters, rows instead of
 * cards, with sorting and pagination handled by `useDataGrid`.
 *
 * `syncWithLocation` is off here because the board's own URL params already own
 * the filter state; letting the grid write a second copy would fight it.
 */
export const DealsListView = ({
  boardFilters,
  hasFilters,
  search,
  onClearSearch,
  onClearFilters,
  pipelineNameOf,
  stageNameOf,
  ownerNameOf,
}: DealsListViewProps) => {
  const navigate = useNavigate();
  // Row actions are hand-rolled `GridActionsCellItem`s, which ask Cerbos
  // nothing on their own - see `useResourceAccess`.
  const { canEdit, canDelete } = useResourceAccess("deals");
  const rowActionCount = (canEdit ? 1 : 0) + (canDelete ? 1 : 0);
  const [pendingDelete, setPendingDelete] = useState<Deal | null>(null);
  const { mutate: deleteDeal, mutation: deleteMutation } = useDelete();

  const permanentFilters = useMemo<CrudFilter[]>(
    () => [...boardFilters],
    [boardFilters],
  );

  const { dataGridProps, result, tableQuery } = useDataGrid<Deal>({
    resource: DEALS_RESOURCE,
    filters: { permanent: permanentFilters },
    sorters: { initial: DEAL_SORTERS },
    pagination: { pageSize: 10 },
    syncWithLocation: false,
  });

  const rows = result?.data ?? [];
  const contactIds = uniqueIds(rows.map((deal) => deal.primary_contact_id));
  const { nameOf: contactNameOf } = useContactLookup(contactIds);
  const statuses = useDealStatuses();

  const columns = useMemo<GridColDef<Deal>[]>(
    () => [
      {
        field: "title",
        headerName: "Deal",
        flex: 1.4,
        minWidth: 200,
        renderCell: ({ row }) => (
          <Tooltip title={row.title ?? ""}>
            <Box
              component="span"
              sx={{ overflow: "hidden", textOverflow: "ellipsis" }}
            >
              <Link component={RouterLink} to={dealShowPath(row.id)}>
                {row.title || "Untitled deal"}
              </Link>
            </Box>
          </Tooltip>
        ),
      },
      {
        field: "amount",
        headerName: "Amount",
        width: 130,
        renderCell: ({ row }) => formatMoney(row.amount),
      },
      {
        // The name is user data; the colour comes from the outcome. Not
        // sortable — ordering by a uuid FK would look random.
        field: "status_id",
        headerName: "Status",
        width: 140,
        sortable: false,
        renderCell: ({ row }) => (
          <Chip
            size="small"
            label={statuses.labelFor(row.status_id) || "No status"}
            color={dealOutcomeChipColor(statuses.outcomeOf(row.status_id))}
          />
        ),
      },
      {
        field: "pipeline_id",
        headerName: "Pipeline",
        width: 170,
        sortable: false,
        renderCell: ({ row }) => (
          <Typography variant="body2" noWrap>
            {pipelineNameOf(row.pipeline_id)}
          </Typography>
        ),
      },
      {
        field: "stage_id",
        headerName: "Stage",
        width: 180,
        sortable: false,
        renderCell: ({ row }) => (
          <Typography variant="body2" noWrap>
            {stageNameOf(row.stage_id)}
          </Typography>
        ),
      },
      {
        field: "primary_contact_id",
        headerName: "Primary contact",
        width: 180,
        sortable: false,
        renderCell: ({ row }) => (
          <Typography variant="body2" noWrap>
            {contactNameOf(row.primary_contact_id)}
          </Typography>
        ),
      },
      {
        field: "owner_id",
        headerName: "Owner",
        width: 160,
        sortable: false,
        renderCell: ({ row }) => (
          <Typography variant="body2" noWrap>
            {ownerNameOf(row.owner_id)}
          </Typography>
        ),
      },
      {
        field: "updated_at",
        headerName: "Last updated",
        width: 150,
        renderCell: ({ row }) => formatDate(row.updated_at) || EM_DASH,
      },
      // No column at all for a role with neither action, rather than an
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
              getActions: ({ row }: { row: Deal }) => [
                ...(canEdit
                  ? [
                      <GridActionsCellItem
                        key="edit"
                        icon={<EditRoundedIcon />}
                        label={`Edit ${row.title}`}
                        onClick={() => navigate(dealEditPath(row.id))}
                      />,
                    ]
                  : []),
                ...(canDelete
                  ? [
                      <GridActionsCellItem
                        key="delete"
                        icon={<DeleteRoundedIcon />}
                        label={`Delete ${row.title}`}
                        onClick={() => setPendingDelete(row)}
                      />,
                    ]
                  : []),
              ],
            },
          ]),
    ],
    [
      canEdit,
      canDelete,
      rowActionCount,
      contactNameOf,
      navigate,
      ownerNameOf,
      pipelineNameOf,
      stageNameOf,
      statuses,
    ],
  );

  const NoRows = () => {
    if (tableQuery.isError) {
      return (
        <EmptyState
          variant="error"
          heading="Unable to load deals"
          body="Something went wrong fetching this list."
          action={
            <Button variant="contained" onClick={() => tableQuery.refetch()}>
              Try again
            </Button>
          }
        />
      );
    }
    if (search) {
      return (
        <EmptyState
          variant="search"
          heading="No deals match your search"
          body={`Nothing matched "${search}". Try a different deal title.`}
          action={
            <Button variant="outlined" onClick={onClearSearch}>
              Clear search
            </Button>
          }
        />
      );
    }
    if (hasFilters) {
      return (
        <EmptyState
          variant="filtered"
          heading="No deals match these filters"
          body="No deal in this pipeline matches the owner and status you picked."
          action={
            <Button variant="outlined" onClick={onClearFilters}>
              Clear all filters
            </Button>
          }
        />
      );
    }
    return (
      <EmptyState
        variant="empty"
        heading="No deals yet"
        body="A deal is a sales opportunity in progress. Create the first one to start tracking it."
        action={
          <Button
            variant="contained"
            component={RouterLink}
            to={DEAL_CREATE_PATH}
            startIcon={<AddRoundedIcon />}
          >
            New deal
          </Button>
        }
      />
    );
  };

  return (
    <>
      <DataGrid
        {...dataGridProps}
        columns={columns}
        autoHeight
        disableColumnFilter
        disableRowSelectionOnClick
        pageSizeOptions={[10, 20, 50, 100]}
        slots={{ noRowsOverlay: NoRows }}
        aria-label="Deals"
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete ? `Delete "${pendingDelete.title}"?` : "Delete this deal?"}
        confirmLabel="Delete deal"
        isPending={deleteMutation.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          deleteDeal(
            {
              resource: DEALS_RESOURCE,
              id: pendingDelete.id,
              successNotification: () => ({
                message: `"${pendingDelete.title}" deleted`,
                type: "success",
              }),
            },
            { onSuccess: () => setPendingDelete(null) },
          );
        }}
      >
        {pendingDelete ? (
          <>
            Are you sure you want to delete{" "}
            <strong>"{pendingDelete.title}"</strong>? Its linked contacts and
            task history go with it. This action cannot be undone.
          </>
        ) : null}
      </ConfirmDialog>
    </>
  );
};
