import { useMemo, useState } from "react";
import { useDelete, useList, useNavigation, useShow } from "@refinedev/core";
import { Show } from "@refinedev/mui";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import PersonAddAlt1RoundedIcon from "@mui/icons-material/PersonAddAlt1Rounded";

import { AddContactsDialog } from "./components/AddContactsDialog";
import { ChannelChips } from "./components/Chips";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { EmptyState } from "./components/EmptyState";
import { ListsBreadcrumb } from "./components/ListsBreadcrumb";
import { MembersPanel } from "./components/MembersPanel";
import {
  EM_DASH,
  LIST_SUBSCRIPTIONS_RESOURCE,
  LISTS_RESOURCE,
  SUBSCRIPTION_STATUS_OPTIONS,
  channelsSentence,
  formatDate,
  friendlyErrorMessage,
  listChannels,
  type ListRecord,
} from "./types";

const NO_PAGINATION = { mode: "off" } as const;
const STATUS_COUNT_META = {
  aggregate: ["count(*)"],
  groupBy: ["status"],
};

const readAggregateCount = (row: Record<string, unknown>): number => {
  const raw = row?.count ?? row?.count_all ?? row?.["count(*)"] ?? row?.count_id;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const ListsShow = () => {
  const { list, edit } = useNavigation();

  const { result: record, query } = useShow<ListRecord>({
    resource: LISTS_RESOURCE,
  });

  const listId = record?.id;

  const countFilters = useMemo(
    () => [{ field: "list_id", operator: "eq" as const, value: listId ?? "" }],
    [listId],
  );

  /** One grouped aggregate gives the tab count and every per-status total. */
  const { result: countsResult, query: countsQuery } = useList({
    resource: LIST_SUBSCRIPTIONS_RESOURCE,
    filters: countFilters,
    pagination: NO_PAGINATION,
    meta: STATUS_COUNT_META,
    queryOptions: { enabled: Boolean(listId) },
  });

  const countsByStatus = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of (countsResult?.data ?? []) as Record<string, unknown>[]) {
      const status = row?.status;
      if (typeof status === "string") {
        map.set(status, readAggregateCount(row));
      }
    }
    return map;
  }, [countsResult?.data]);

  const totalMembers = useMemo(
    () => Array.from(countsByStatus.values()).reduce((sum, n) => sum + n, 0),
    [countsByStatus],
  );
  const subscribedCount = countsByStatus.get("subscribed") ?? 0;
  const countsReady = !countsQuery.isLoading && !countsQuery.isError;

  const [tab, setTab] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const { mutate: deleteList, mutation: deleteMutation } = useDelete();

  const confirmDelete = () => {
    if (!record) return;

    deleteList(
      {
        resource: LISTS_RESOURCE,
        id: record.id,
        successNotification: {
          message: `List “${record.name}” deleted.`,
          type: "success",
        },
        errorNotification: (error) => ({
          message: friendlyErrorMessage(
            error,
            `Couldn't delete “${record.name}”. Try again.`,
          ),
          type: "error",
        }),
      },
      {
        onSuccess: () => {
          setDeleteOpen(false);
          list(LISTS_RESOURCE);
        },
      },
    );
  };

  const loading = query.isLoading;

  const title = (
    <Box>
      <ListsBreadcrumb current={loading ? "Loading…" : (record?.name ?? "List")} />
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" rowGap={1}>
        <Typography variant="h2" component="h1">
          {loading ? <Skeleton variant="text" width={280} /> : record?.name}
        </Typography>
        {record ? (
          <ChannelChips values={listChannels(record)} size="medium" />
        ) : null}
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {loading || !record ? (
          <Skeleton variant="text" width={340} />
        ) : (
          <>
            {channelsSentence(listChannels(record))}{" "}
            {listChannels(record).length === 1 ? "channel" : "channels"} ·{" "}
            {countsReady
              ? `${subscribedCount.toLocaleString()} active of ${totalMembers.toLocaleString()} on the list`
              : "Counting subscribers…"}{" "}
            · Created {formatDate(record.created_at)}
          </>
        )}
      </Typography>
    </Box>
  );

  const headerButtons = record ? (
    <Stack direction="row" spacing={1} flexWrap="wrap" rowGap={1}>
      <Button
        variant="contained"
        startIcon={<PersonAddAlt1RoundedIcon />}
        onClick={() => setAddOpen(true)}
      >
        Add contacts
      </Button>
      <Button
        variant="outlined"
        startIcon={<EditRoundedIcon />}
        onClick={() => edit(LISTS_RESOURCE, record.id)}
      >
        Edit
      </Button>
      <Button
        variant="outlined"
        color="error"
        startIcon={<DeleteRoundedIcon />}
        onClick={() => setDeleteOpen(true)}
      >
        Delete
      </Button>
    </Stack>
  ) : null;

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Show
        title={title}
        breadcrumb={null}
        headerButtons={headerButtons}
        isLoading={false}
        canDelete={false}
        canEdit={false}
      >
        {query.isError ? (
          <EmptyState
            variant="error"
            heading="Unable to load this list"
            body="The list couldn't be fetched. It may have been deleted, or the connection failed."
            action={
              <Button variant="contained" onClick={() => query.refetch()}>
                Try again
              </Button>
            }
          />
        ) : loading || !record ? (
          <Box aria-busy="true" sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Skeleton variant="rounded" height={48} />
            <Skeleton variant="rounded" height={240} />
          </Box>
        ) : (
          <>
            <Tabs
              value={tab}
              onChange={(_event, value) => setTab(value)}
              aria-label="List sections"
              sx={{ mb: 2 }}
            >
              <Tab
                id="list-tab-members"
                aria-controls="list-panel-members"
                label={
                  countsReady
                    ? `Subscribers (${totalMembers.toLocaleString()})`
                    : "Subscribers"
                }
              />
              <Tab
                id="list-tab-details"
                aria-controls="list-panel-details"
                label="Details"
              />
            </Tabs>

            <Box
              role="tabpanel"
              id="list-panel-members"
              aria-labelledby="list-tab-members"
              hidden={tab !== 0}
            >
              {tab === 0 ? (
                <MembersPanel
                  listId={record.id}
                  listName={record.name}
                  onAddContacts={() => setAddOpen(true)}
                />
              ) : null}
            </Box>

            <Box
              role="tabpanel"
              id="list-panel-details"
              aria-labelledby="list-tab-details"
              hidden={tab !== 1}
            >
              {tab === 1 ? (
                <Stack spacing={2} sx={{ maxWidth: 640 }}>
                  <Box>
                    <Typography variant="body2" color="text.secondary">
                      Description
                    </Typography>
                    <Typography variant="body1">
                      {record.description || EM_DASH}
                    </Typography>
                  </Box>

                  <Divider />

                  <Box>
                    <Typography variant="body2" color="text.secondary">
                      Marketing channels
                    </Typography>
                    <Box sx={{ mt: 0.5 }}>
                      <ChannelChips values={listChannels(record)} />
                    </Box>
                  </Box>

                  <Divider />

                  <Box>
                    <Typography variant="body2" color="text.secondary">
                      Consent breakdown
                    </Typography>
                    {countsQuery.isError ? (
                      <Typography variant="body1">
                        Counts couldn't be loaded.
                      </Typography>
                    ) : countsQuery.isLoading ? (
                      <Skeleton variant="text" width={220} />
                    ) : (
                      <Stack
                        direction="row"
                        spacing={3}
                        flexWrap="wrap"
                        rowGap={1}
                        sx={{ mt: 0.5 }}
                      >
                        {SUBSCRIPTION_STATUS_OPTIONS.map((option) => (
                          <Box key={option.value}>
                            <Typography
                              variant="body2"
                              color="text.secondary"
                              id={`count-${option.value}`}
                            >
                              {option.label}
                            </Typography>
                            <Typography
                              variant="h4"
                              component="p"
                              aria-labelledby={`count-${option.value}`}
                              sx={{ fontFamily: "Quicksand", fontWeight: 700 }}
                            >
                              {(countsByStatus.get(option.value) ?? 0).toLocaleString()}
                            </Typography>
                          </Box>
                        ))}
                      </Stack>
                    )}
                  </Box>

                  <Divider />

                  <Box>
                    <Typography variant="body2" color="text.secondary">
                      Created
                    </Typography>
                    <Typography variant="body1">
                      {formatDate(record.created_at)}
                    </Typography>
                  </Box>

                  <Box>
                    <Typography variant="body2" color="text.secondary">
                      Last updated
                    </Typography>
                    <Typography variant="body1">
                      {formatDate(record.updated_at)}
                    </Typography>
                  </Box>
                </Stack>
              ) : null}
            </Box>
          </>
        )}
      </Show>

      {record ? (
        <AddContactsDialog
          open={addOpen}
          listId={record.id}
          listName={record.name}
          channels={listChannels(record)}
          onClose={() => setAddOpen(false)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this list?"
        body={
          <>
            Are you sure you want to delete <strong>“{record?.name}”</strong>?
            {countsReady
              ? ` All ${totalMembers.toLocaleString()} subscription ${totalMembers === 1 ? "record" : "records"} on this list are deleted with it,`
              : " Every subscription record on this list is deleted with it,"}{" "}
            and the consent history for this channel is lost. This action cannot
            be undone.
          </>
        }
        confirmLabel="Delete list"
        confirmIcon={<DeleteRoundedIcon />}
        isSubmitting={deleteMutation.isPending}
        onConfirm={confirmDelete}
        onClose={() => setDeleteOpen(false)}
      />
    </Box>
  );
};
