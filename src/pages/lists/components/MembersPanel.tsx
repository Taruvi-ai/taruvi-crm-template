import { useCallback, useMemo, useState } from "react";
import {
  useDeleteMany,
  useMany,
  useUpdate,
  useUpdateMany,
} from "@refinedev/core";
import { useDataGrid } from "@refinedev/mui";
import {
  DataGrid,
  GridActionsCellItem,
  type GridColDef,
  type GridRowSelectionModel,
} from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import PersonAddAlt1RoundedIcon from "@mui/icons-material/PersonAddAlt1Rounded";
import PersonRemoveRoundedIcon from "@mui/icons-material/PersonRemoveRounded";
import UnsubscribeRoundedIcon from "@mui/icons-material/UnsubscribeRounded";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";

import { withUpdatedAt } from "../../../utils/withUpdatedAt";
import {
  actionsColumnWidth,
  useResourceAccess,
} from "../../../hooks/useResourceAccess";
import { ConfirmDialog } from "./ConfirmDialog";
import { EmptyState } from "./EmptyState";
import { SubscriptionStatusChip } from "./Chips";
import {
  CONTACTS_RESOURCE,
  EM_DASH,
  LIST_SUBSCRIPTIONS_RESOURCE,
  SUBSCRIPTION_STATUS_OPTIONS,
  contactDisplayName,
  filterValue,
  formatDate,
  friendlyErrorMessage,
  subscriptionStatusLabel,
  type ContactRecord,
  type ListSubscriptionRecord,
} from "../types";

export type MembersPanelProps = {
  listId: string;
  listName: string;
  /** Opens the add-contacts dialog owned by the show page. */
  onAddContacts: () => void;
};

/**
 * Membership view for a list — `list_subscriptions` joined to `contacts`.
 *
 * Contacts are resolved with a single `useMany` per page rather than one
 * request per row. Sorting and filtering stay server-side through Refine's
 * `filters[]` / `sorters[]`.
 */
export const MembersPanel = ({
  listId,
  listName,
  onAddContacts,
}: MembersPanelProps) => {
  // Gated on the membership rows, not on `lists` — this panel edits
  // `list_subscriptions`, which users may write even though lists are
  // read-only to them.
  const { canEdit, canDelete } = useResourceAccess("list_subscriptions");
  const rowActionCount = (canEdit ? 1 : 0) + (canDelete ? 1 : 0);

  const permanentFilters = useMemo(
    () => [{ field: "list_id", operator: "eq" as const, value: listId }],
    [listId],
  );

  const { dataGridProps, filters, setFilters, setCurrentPage, tableQuery } =
    useDataGrid<ListSubscriptionRecord>({
      resource: LIST_SUBSCRIPTIONS_RESOURCE,
      filters: { permanent: permanentFilters },
      sorters: { initial: [{ field: "subscribed_at", order: "desc" }] },
      pagination: { pageSize: 10 },
    });

  const statusFilterValue = filterValue(filters, "status") ?? "";

  const handleStatusChange = useCallback(
    (next: string) => {
      setCurrentPage(1);
      setFilters(
        [{ field: "status", operator: "eq", value: next || undefined }],
        "merge",
      );
    },
    [setCurrentPage, setFilters],
  );

  const rows = useMemo(
    () => (tableQuery.data?.data ?? []) as ListSubscriptionRecord[],
    [tableQuery.data],
  );
  const total = tableQuery.data?.total ?? 0;

  const contactIds = useMemo(
    () => Array.from(new Set(rows.map((row) => row.contact_id).filter(Boolean))),
    [rows],
  );

  const { result: contactsResult, query: contactsQuery } = useMany<ContactRecord>(
    {
      resource: CONTACTS_RESOURCE,
      ids: contactIds,
      queryOptions: { enabled: contactIds.length > 0 },
    },
  );

  const contactById = useMemo(() => {
    const map = new Map<string, ContactRecord>();
    for (const contact of contactsResult?.data ?? []) {
      map.set(contact.id, contact);
    }
    return map;
  }, [contactsResult?.data]);

  const contactsLoading = contactsQuery.isFetching && contactIds.length > 0;

  const [selection, setSelection] = useState<GridRowSelectionModel>([]);
  const selectedIds = useMemo(() => selection.map(String), [selection]);

  const [pendingRemove, setPendingRemove] =
    useState<ListSubscriptionRecord | null>(null);
  const [bulkRemoveOpen, setBulkRemoveOpen] = useState(false);

  const { mutate: updateSubscription, mutation: updateMutation } = useUpdate();
  const { mutate: updateManySubscriptions, mutation: updateManyMutation } =
    useUpdateMany();
  const { mutate: deleteSubscription, mutation: deleteMutation } = useDeleteMany();

  const setStatus = (
    row: ListSubscriptionRecord,
    status: "subscribed" | "unsubscribed",
  ) => {
    const contactName = contactDisplayName(contactById.get(row.contact_id));

    updateSubscription({
      resource: LIST_SUBSCRIPTIONS_RESOURCE,
      id: row.id,
      // No auto-update trigger exists — `updated_at` only moves if we set it.
      values: withUpdatedAt({
        status,
        subscribed_at:
          status === "subscribed"
            ? (row.subscribed_at ?? new Date().toISOString())
            : row.subscribed_at,
      }),
      successNotification: {
        message:
          status === "subscribed"
            ? `${contactName} re-subscribed to “${listName}”.`
            : `${contactName} unsubscribed from “${listName}”.`,
        type: "success",
      },
      errorNotification: (error) => ({
        message: friendlyErrorMessage(
          error,
          `Couldn't update ${contactName}'s subscription. Try again.`,
        ),
        type: "error",
      }),
    });
  };

  const bulkUnsubscribe = () => {
    updateManySubscriptions(
      {
        resource: LIST_SUBSCRIPTIONS_RESOURCE,
        ids: selectedIds,
        values: withUpdatedAt({ status: "unsubscribed" }),
        successNotification: {
          message: `${selectedIds.length} ${selectedIds.length === 1 ? "contact" : "contacts"} unsubscribed from “${listName}”.`,
          type: "success",
        },
        errorNotification: (error) => ({
          message: friendlyErrorMessage(
            error,
            "Couldn't unsubscribe the selected contacts. Try again.",
          ),
          type: "error",
        }),
      },
      { onSuccess: () => setSelection([]) },
    );
  };

  const removeSubscriptions = (ids: string[], onDone: () => void) => {
    deleteSubscription(
      {
        resource: LIST_SUBSCRIPTIONS_RESOURCE,
        ids,
        successNotification: {
          message: `${ids.length} ${ids.length === 1 ? "contact" : "contacts"} removed from “${listName}”.`,
          type: "success",
        },
        errorNotification: (error) => ({
          message: friendlyErrorMessage(
            error,
            "Couldn't remove the selected contacts. Try again.",
          ),
          type: "error",
        }),
      },
      {
        onSuccess: () => {
          setSelection([]);
          onDone();
        },
      },
    );
  };

  const columns = useMemo<GridColDef<ListSubscriptionRecord>[]>(
    () => [
      {
        field: "contact",
        headerName: "Contact",
        flex: 1.6,
        minWidth: 220,
        sortable: false,
        renderCell: ({ row }) => {
          const contact = contactById.get(row.contact_id);

          if (!contact) {
            return contactsLoading ? (
              <Skeleton variant="text" width={160} />
            ) : (
              <Tooltip title="This contact record could not be loaded">
                <span>{EM_DASH}</span>
              </Tooltip>
            );
          }

          return (
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                {contactDisplayName(contact)}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap component="div">
                {contact.email}
              </Typography>
            </Box>
          );
        },
      },
      {
        field: "status",
        headerName: "Status",
        width: 160,
        renderCell: ({ row }) => <SubscriptionStatusChip value={row.status} />,
      },
      {
        field: "source",
        headerName: "Source",
        flex: 1,
        minWidth: 150,
        renderCell: ({ row }) =>
          row.source ? (
            <Tooltip title={row.source}>
              <Box
                component="span"
                sx={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {row.source}
              </Box>
            </Tooltip>
          ) : (
            <span>{EM_DASH}</span>
          ),
      },
      {
        field: "subscribed_at",
        headerName: "Subscribed",
        width: 150,
        renderCell: ({ row }) => <span>{formatDate(row.subscribed_at)}</span>,
      },
      {
        field: "actions",
        type: "actions",
        headerName: "Actions",
        // Shrinks as actions are gated away - see `useResourceAccess`.
        width: actionsColumnWidth(rowActionCount),
        align: "right",
        headerAlign: "right",
        getActions: ({ row }) => {
          const contactName = contactDisplayName(contactById.get(row.contact_id));

          return [
            // Subscribe / unsubscribe is an *update* to the membership row, and
            // deleting the row is what "remove" means - so they are gated on
            // `list_subscriptions`, not on `lists`. A user has CRUD on
            // memberships even though lists themselves are read-only to them.
            ...(canEdit
              ? [
                  row.status === "subscribed" ? (
                    <GridActionsCellItem
                      key="unsubscribe"
                      icon={<UnsubscribeRoundedIcon />}
                      label={`Unsubscribe ${contactName}`}
                      onClick={() => setStatus(row, "unsubscribed")}
                      disabled={updateMutation.isPending}
                    />
                  ) : (
                    <GridActionsCellItem
                      key="resubscribe"
                      icon={<MarkEmailReadRoundedIcon />}
                      label={`Re-subscribe ${contactName}`}
                      onClick={() => setStatus(row, "subscribed")}
                      disabled={updateMutation.isPending}
                    />
                  ),
                ]
              : []),
            ...(canDelete
              ? [
                  <GridActionsCellItem
                    key="remove"
                    icon={<PersonRemoveRoundedIcon />}
                    label={`Remove ${contactName} from this list`}
                    onClick={() => setPendingRemove(row)}
                  />,
                ]
              : []),
          ];
        },
      },
    ],
    // `setStatus` is recreated every render; the deps below are what actually
    // change its behaviour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      contactById,
      contactsLoading,
      updateMutation.isPending,
      listName,
      canEdit,
      canDelete,
      rowActionCount,
    ],
  );

  const hasStatusFilter = statusFilterValue.length > 0;

  /** Memoised — see the note in `list.tsx`: a fresh identity remounts the overlay. */
  const noRowsOverlay = useCallback(() => {
    if (tableQuery.isError) {
      return (
        <EmptyState
          variant="error"
          heading="Unable to load subscribers"
          body="This list's membership couldn't be fetched. Check your connection and try again."
          action={
            <Button variant="contained" onClick={() => tableQuery.refetch()}>
              Try again
            </Button>
          }
        />
      );
    }

    if (hasStatusFilter) {
      return (
        <EmptyState
          variant="no-matches"
          heading={`No ${subscriptionStatusLabel(statusFilterValue).toLowerCase()} contacts`}
          body="Nobody on this list has that status right now. Clear the filter to see the full membership."
          action={
            <Button variant="outlined" onClick={() => handleStatusChange("")}>
              Clear all filters
            </Button>
          }
        />
      );
    }

    return (
      <EmptyState
        variant="empty"
        heading="No subscribers yet"
        body={`Nobody has been added to “${listName}”. Add contacts to record their consent for this channel.`}
        action={
          <Button
            variant="contained"
            startIcon={<PersonAddAlt1RoundedIcon />}
            onClick={onAddContacts}
          >
            Add contacts
          </Button>
        }
      />
    );
  }, [
    handleStatusChange,
    hasStatusFilter,
    listName,
    onAddContacts,
    statusFilterValue,
    tableQuery,
  ]);

  const bulkBusy = updateManyMutation.isPending || deleteMutation.isPending;

  return (
    <>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        alignItems={{ xs: "stretch", sm: "center" }}
        sx={{ mb: 2, flexWrap: "wrap", rowGap: 1.5 }}
      >
        <TextField
          select
          size="small"
          label="Subscription status"
          value={statusFilterValue}
          onChange={(event) => handleStatusChange(event.target.value)}
          sx={{ width: { xs: "100%", sm: 240 } }}
        >
          <MenuItem value="">All statuses</MenuItem>
          {SUBSCRIPTION_STATUS_OPTIONS.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </TextField>

        <Box sx={{ flexGrow: 1 }} />

        <Typography variant="body2" color="text.secondary" aria-live="polite">
          {tableQuery.isLoading
            ? "Loading subscribers…"
            : `${total.toLocaleString()} ${total === 1 ? "contact" : "contacts"}`}
        </Typography>
      </Stack>

      {hasStatusFilter ? (
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          flexWrap="wrap"
          rowGap={1}
          sx={{ mb: 1.5 }}
        >
          <Chip
            variant="outlined"
            color="primary"
            label={`Status: ${subscriptionStatusLabel(statusFilterValue)}`}
            onDelete={() => handleStatusChange("")}
            deleteIcon={<CloseRoundedIcon aria-label="Remove Status filter" />}
          />
          <Button size="small" variant="text" onClick={() => handleStatusChange("")}>
            Clear all
          </Button>
        </Stack>
      ) : null}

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
            {selectedIds.length}{" "}
            {selectedIds.length === 1 ? "contact" : "contacts"} selected
          </Typography>
          <Button
            variant="outlined"
            size="small"
            disabled={bulkBusy}
            startIcon={<UnsubscribeRoundedIcon />}
            onClick={bulkUnsubscribe}
            sx={{ color: "inherit", borderColor: "rgba(255,255,255,0.7)" }}
          >
            Unsubscribe
          </Button>
          <Button
            variant="outlined"
            size="small"
            disabled={bulkBusy}
            startIcon={<PersonRemoveRoundedIcon />}
            onClick={() => setBulkRemoveOpen(true)}
            sx={{ color: "inherit", borderColor: "rgba(255,255,255,0.7)" }}
          >
            Remove
          </Button>
          <IconButton
            aria-label="Clear selection"
            sx={{ color: "inherit" }}
            onClick={() => setSelection([])}
          >
            <CloseRoundedIcon />
          </IconButton>
        </Box>
      ) : null}

      <DataGrid
        {...dataGridProps}
        columns={columns}
        autoHeight
        checkboxSelection
        disableColumnFilter
        disableRowSelectionOnClick
        rowSelectionModel={selection}
        onRowSelectionModelChange={(model) => setSelection(model)}
        pageSizeOptions={[10, 20, 50, 100]}
        aria-label={`Subscribers of ${listName}`}
        slots={{ noRowsOverlay }}
        slotProps={{
          loadingOverlay: { variant: "skeleton", noRowsVariant: "skeleton" },
        }}
      />

      <ConfirmDialog
        open={pendingRemove !== null}
        title="Remove this contact from the list?"
        body={
          <>
            <strong>
              {contactDisplayName(
                pendingRemove
                  ? contactById.get(pendingRemove.contact_id)
                  : undefined,
              )}
            </strong>{" "}
            will be removed from <strong>“{listName}”</strong>, deleting their
            subscription status, source and opt-in date for this channel. To keep
            the consent record instead, unsubscribe them. This action cannot be
            undone.
          </>
        }
        confirmLabel="Remove contact"
        confirmIcon={<PersonRemoveRoundedIcon />}
        isSubmitting={deleteMutation.isPending}
        onConfirm={() => {
          if (!pendingRemove) return;
          removeSubscriptions([pendingRemove.id], () => setPendingRemove(null));
        }}
        onClose={() => setPendingRemove(null)}
      />

      <ConfirmDialog
        open={bulkRemoveOpen}
        title={`Remove ${selectedIds.length} ${selectedIds.length === 1 ? "contact" : "contacts"} from the list?`}
        body={
          <>
            {selectedIds.length}{" "}
            {selectedIds.length === 1 ? "contact" : "contacts"} will be removed
            from <strong>“{listName}”</strong>, deleting their subscription
            status, source and opt-in date for this channel. To keep the consent
            record instead, unsubscribe them. This action cannot be undone.
          </>
        }
        confirmLabel={`Remove ${selectedIds.length} ${selectedIds.length === 1 ? "contact" : "contacts"}`}
        confirmIcon={<PersonRemoveRoundedIcon />}
        isSubmitting={deleteMutation.isPending}
        onConfirm={() =>
          removeSubscriptions(selectedIds, () => setBulkRemoveOpen(false))
        }
        onClose={() => setBulkRemoveOpen(false)}
      />
    </>
  );
};
