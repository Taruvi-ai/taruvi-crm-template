/**
 * Lists side panel. On a contact, list membership carries a Status and a
 * Source per list.
 *
 * Lists are consent/subscription, not segmentation: changing membership is an
 * `update` to `list_subscriptions.status`, and only removing the row entirely
 * is destructive enough to need a confirmation.
 */

import { useMemo, useState } from "react";
import { useCreate, useDelete, useList, useUpdate } from "@refinedev/core";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { ConfirmDialog } from "./ConfirmDialog";
import { RailPanel } from "./RailPanel";
import { useDebouncedValue } from "./useDebouncedValue";
import {
  LIST_SUBSCRIPTION_STATUSES,
  refId,
  type ContactList,
  type ListSubscription,
  type ListSubscriptionStatus,
} from "./types";

const STATUS_LABELS: Record<ListSubscriptionStatus, string> = {
  subscribed: "Subscribed",
  unsubscribed: "Unsubscribed",
  bounced: "Bounced",
};

const STATUS_COLOR: Record<
  ListSubscriptionStatus,
  "success" | "default" | "error"
> = {
  subscribed: "success",
  unsubscribed: "default",
  bounced: "error",
};

export type ListsPanelProps = {
  contactId: string;
};

export const ListsPanel = ({ contactId }: ListsPanelProps) => {
  const [input, setInput] = useState("");
  const search = useDebouncedValue(input);
  const [pendingRemoval, setPendingRemoval] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const subscriptions = useList<ListSubscription>({
    resource: "list_subscriptions",
    filters: useMemo(
      () => [
        { field: "contact_id", operator: "eq" as const, value: contactId },
      ],
      [contactId],
    ),
    pagination: useMemo(() => ({ currentPage: 1, pageSize: 100 }) as const, []),
    meta: useMemo(() => ({ populate: ["list_id"] }), []),
  });

  const listOptions = useList<ContactList>({
    resource: "lists",
    filters: useMemo(
      () => [
        ...(search.trim()
          ? [{ field: "search", operator: "eq" as const, value: search.trim() }]
          : []),
      ],
      [search],
    ),
    sorters: useMemo(() => [{ field: "name", order: "asc" as const }], []),
    pagination: useMemo(() => ({ currentPage: 1, pageSize: 10 }) as const, []),
  });

  const { mutate: subscribe, mutation: createMutation } = useCreate();
  const { mutate: updateStatus } = useUpdate();
  const { mutate: removeSubscription, mutation: deleteMutation } = useDelete();

  const rows = subscriptions.result?.data ?? [];
  const subscribedListIds = new Set(
    rows.map((row) => refId(row.list_id)).filter(Boolean) as string[],
  );
  const selectable = (listOptions.result?.data ?? []).filter(
    (list) => !subscribedListIds.has(list.id),
  );

  const addToList = (list: ContactList | null) => {
    if (!list) return;
    subscribe(
      {
        resource: "list_subscriptions",
        values: {
          list_id: list.id,
          contact_id: contactId,
          status: "subscribed",
          source: "Added from contact record",
          subscribed_at: new Date().toISOString(),
        },
        successNotification: () => ({
          message: `Added to “${list.name}”`,
          type: "success",
        }),
        errorNotification: () => ({
          message: `Could not add this contact to “${list.name}”. Try again.`,
          type: "error",
        }),
      },
      { onSuccess: () => void subscriptions.query.refetch() },
    );
    setInput("");
  };

  const changeStatus = (
    subscription: ListSubscription,
    status: ListSubscriptionStatus,
    listName: string,
  ) => {
    updateStatus(
      {
        resource: "list_subscriptions",
        id: subscription.id,
        values: withUpdatedAt({ status }),
        successNotification: () => ({
          message: `“${listName}” set to ${STATUS_LABELS[status]}`,
          type: "success",
        }),
        errorNotification: () => ({
          message: `Could not change the status for “${listName}”. Try again.`,
          type: "error",
        }),
      },
      { onSuccess: () => void subscriptions.query.refetch() },
    );
  };

  return (
    <RailPanel title={`Lists (${rows.length})`}>
      {subscriptions.query.isLoading ? (
        <Box aria-busy="true">
          <Skeleton variant="rounded" height={56} />
        </Box>
      ) : (
        <Stack spacing={2}>
          {rows.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              This contact isn’t on any list yet.
            </Typography>
          ) : (
            <Stack spacing={1.5} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
              {rows.map((subscription) => {
                const list =
                  typeof subscription.list_id === "object"
                    ? subscription.list_id
                    : null;
                const name = list?.name ?? "Unknown list";

                return (
                  <Stack
                    key={subscription.id}
                    component="li"
                    direction="row"
                    spacing={1}
                    alignItems="center"
                  >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                        {name}
                      </Typography>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Chip
                          size="small"
                          color={STATUS_COLOR[subscription.status]}
                          label={STATUS_LABELS[subscription.status].toUpperCase()}
                        />
                        <Typography variant="caption" color="text.secondary">
                          {list?.type === "sms" ? "SMS" : "Email"}
                          {subscription.source ? ` · ${subscription.source}` : ""}
                        </Typography>
                      </Stack>
                    </Box>

                    <TextField
                      select
                      size="small"
                      label="Status"
                      value={subscription.status}
                      onChange={(event) =>
                        changeStatus(
                          subscription,
                          event.target.value as ListSubscriptionStatus,
                          name,
                        )
                      }
                      sx={{ minWidth: 148 }}
                      slotProps={{ inputLabel: { shrink: true } }}
                    >
                      {LIST_SUBSCRIPTION_STATUSES.map((status) => (
                        <MenuItem key={status} value={status}>
                          {STATUS_LABELS[status]}
                        </MenuItem>
                      ))}
                    </TextField>

                    <IconButton
                      aria-label={`Remove this contact from ${name}`}
                      onClick={() =>
                        setPendingRemoval({ id: subscription.id, name })
                      }
                    >
                      <DeleteRoundedIcon />
                    </IconButton>
                  </Stack>
                );
              })}
            </Stack>
          )}

          <Autocomplete
            size="small"
            options={selectable}
            value={null}
            loading={listOptions.query.isFetching}
            disabled={createMutation.isPending}
            getOptionLabel={(option) => option.name}
            isOptionEqualToValue={(option, current) => option.id === current.id}
            // Controlled: left uncontrolled, MUI resets the text during render
            // and this setState fires mid-render (React "Cannot update a component" warning).
            inputValue={input}
            onInputChange={(_event, next) => setInput(next)}
            onChange={(_event, next) => addToList(next)}
            filterOptions={(items) => items}
            noOptionsText={
              search ? "No lists match that search" : "No more lists available"
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label="Add to a list"
                placeholder="e.g. Master Contact List"
                slotProps={{ inputLabel: { shrink: true } }}
              />
            )}
          />
        </Stack>
      )}

      <ConfirmDialog
        open={Boolean(pendingRemoval)}
        title="Remove this contact from the list?"
        body={
          <>
            Remove this contact from <strong>“{pendingRemoval?.name}”</strong>?
            Their subscription history for that list is deleted with it. This
            action cannot be undone.
          </>
        }
        confirmLabel="Remove from list"
        submittingLabel="Removing…"
        confirmIcon={<DeleteRoundedIcon />}
        isSubmitting={deleteMutation.isPending}
        onCancel={() => setPendingRemoval(null)}
        onConfirm={() => {
          if (!pendingRemoval) return;
          removeSubscription(
            {
              resource: "list_subscriptions",
              id: pendingRemoval.id,
              successNotification: () => ({
                message: `Removed from “${pendingRemoval.name}”`,
                type: "success",
              }),
              errorNotification: () => ({
                message: `Could not remove this contact from “${pendingRemoval.name}”. Try again.`,
                type: "error",
              }),
            },
            {
              onSuccess: () => {
                setPendingRemoval(null);
                void subscriptions.query.refetch();
              },
            },
          );
        }}
      />
    </RailPanel>
  );
};
