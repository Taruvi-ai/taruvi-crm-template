import { useEffect, useId, useMemo, useState } from "react";
import { useCreate, useList, useNotification, useUpdate } from "@refinedev/core";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

import { withUpdatedAt } from "../../../utils/withUpdatedAt";
import {
  CONTACTS_RESOURCE,
  LIST_SUBSCRIPTIONS_RESOURCE,
  channelsSentence,
  contactDisplayName,
  errorText,
  friendlyErrorMessage,
  type ContactRecord,
  type ListSubscriptionRecord,
  type MarketingChannel,
} from "../types";

const OPTIONS_PAGINATION = { currentPage: 1, pageSize: 10 } as const;
const NO_PAGINATION = { mode: "off" } as const;
const CONTACT_SORTERS = [{ field: "last_name", order: "asc" as const }];
const SEARCH_DEBOUNCE_MS = 300;
const DEFAULT_SOURCE = "Manual add";

const isUniqueViolation = (error: unknown) => {
  const text = errorText(error).toLowerCase();
  return (
    text.includes("already exists") ||
    text.includes("duplicate") ||
    text.includes("unique") ||
    text.includes("23505")
  );
};

export type AddContactsDialogProps = {
  open: boolean;
  listId: string;
  listName: string;
  /** Every channel the list collects consent for — a list may carry both. */
  channels: MarketingChannel[];
  onClose: () => void;
};

/**
 * Subscribes contacts to a list.
 *
 * `list_subscriptions(list_id, contact_id)` is unique, so
 * adding somebody who is already on the list must **update** their row rather
 * than error — that is exactly how a re-subscribe happens. Existing membership
 * is fetched as contacts are picked, so the dialog can both say "already a
 * member" up front and route the write to `update` instead of `create`.
 */
export const AddContactsDialog = ({
  open,
  listId,
  listName,
  channels,
  onClose,
}: AddContactsDialogProps) => {
  const { open: notify } = useNotification();
  const titleId = useId();

  const [selected, setSelected] = useState<ContactRecord[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState(DEFAULT_SOURCE);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) return;
    setSelected([]);
    setInputValue("");
    setSearch("");
    setSource(DEFAULT_SOURCE);
  }, [open]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(inputValue), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [inputValue]);

  const contactFilters = useMemo(() => {
    const trimmed = search.trim();
    return trimmed
      ? [{ field: "search", operator: "eq" as const, value: trimmed }]
      : [];
  }, [search]);

  const { result: contactsResult, query: contactsQuery } = useList<ContactRecord>({
    resource: CONTACTS_RESOURCE,
    filters: contactFilters,
    sorters: CONTACT_SORTERS,
    pagination: OPTIONS_PAGINATION,
    queryOptions: { enabled: open },
  });

  const selectedIds = useMemo(() => selected.map((c) => c.id), [selected]);

  const existingFilters = useMemo(
    () => [
      { field: "list_id", operator: "eq" as const, value: listId },
      { field: "contact_id", operator: "in" as const, value: selectedIds },
    ],
    [listId, selectedIds],
  );

  const { result: existingResult } = useList<ListSubscriptionRecord>({
    resource: LIST_SUBSCRIPTIONS_RESOURCE,
    filters: existingFilters,
    pagination: NO_PAGINATION,
    queryOptions: { enabled: open && selectedIds.length > 0 },
  });

  const existingByContact = useMemo(() => {
    const map = new Map<string, ListSubscriptionRecord>();
    for (const row of existingResult?.data ?? []) {
      map.set(row.contact_id, row);
    }
    return map;
  }, [existingResult?.data]);

  const { mutateAsync: createSubscription } = useCreate();
  const { mutateAsync: updateSubscription } = useUpdate();

  const options = useMemo(
    () => (contactsResult?.data ?? []) as ContactRecord[],
    [contactsResult?.data],
  );

  const handleSubmit = async () => {
    if (selected.length === 0) return;

    setIsSubmitting(true);

    const now = new Date().toISOString();
    const trimmedSource = source.trim() || DEFAULT_SOURCE;
    const subscribed: string[] = [];
    const resubscribed: string[] = [];
    const failures: string[] = [];

    for (const contact of selected) {
      const name = contactDisplayName(contact);
      const existing = existingByContact.get(contact.id);

      try {
        if (existing) {
          await updateSubscription({
            resource: LIST_SUBSCRIPTIONS_RESOURCE,
            id: existing.id,
            values: withUpdatedAt({
              status: "subscribed",
              source: trimmedSource,
              subscribed_at: existing.subscribed_at ?? now,
            }),
            successNotification: false,
            errorNotification: false,
          });
          resubscribed.push(name);
        } else {
          await createSubscription({
            resource: LIST_SUBSCRIPTIONS_RESOURCE,
            values: {
              list_id: listId,
              contact_id: contact.id,
              status: "subscribed",
              source: trimmedSource,
              subscribed_at: now,
            },
            successNotification: false,
            errorNotification: false,
          });
          subscribed.push(name);
        }
      } catch (error) {
        // Somebody else added this contact between the lookup and the write.
        if (!existing && isUniqueViolation(error)) {
          failures.push(`${name} — already on this list; reopen to re-subscribe`);
          continue;
        }
        failures.push(
          `${name} — ${friendlyErrorMessage(error, "couldn't be saved")}`,
        );
      }
    }

    setIsSubmitting(false);

    const okCount = subscribed.length + resubscribed.length;

    if (failures.length === 0) {
      notify?.({
        type: "success",
        message: `${okCount} ${okCount === 1 ? "contact" : "contacts"} subscribed to “${listName}”.`,
        description:
          resubscribed.length > 0
            ? `${subscribed.length} added, ${resubscribed.length} re-subscribed.`
            : undefined,
        key: "list-subscriptions-add",
      });
      onClose();
      return;
    }

    notify?.({
      type: "error",
      message:
        okCount > 0
          ? `${okCount} subscribed, ${failures.length} failed.`
          : `Couldn't subscribe ${failures.length} ${failures.length === 1 ? "contact" : "contacts"}.`,
      description: failures.slice(0, 3).join(" · "),
      key: "list-subscriptions-add",
    });

    // Keep the dialog open with the failed picks still selected so the user can
    // retry without re-finding them.
    const failedNames = new Set(failures.map((entry) => entry.split(" — ")[0]));
    setSelected((current) =>
      current.filter((contact) => failedNames.has(contactDisplayName(contact))),
    );
  };

  const alreadyMemberCount = selected.filter((contact) =>
    existingByContact.has(contact.id),
  ).length;

  return (
    <Dialog
      open={open}
      onClose={isSubmitting ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby={titleId}
    >
      <DialogTitle id={titleId}>Add contacts to “{listName}”</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Contacts added here are recorded as <strong>subscribed</strong> on this
          list&rsquo;s {channelsSentence(channels)}{" "}
          {channels.length === 1 ? "channel" : "channels"}. Record where the
          consent came from — it is the evidence behind the opt-in.
        </Typography>

        <Stack spacing={2}>
          <Autocomplete
            multiple
            options={options}
            value={selected}
            onChange={(_event, value) => setSelected(value)}
            inputValue={inputValue}
            onInputChange={(_event, value) => setInputValue(value)}
            getOptionLabel={(option) => contactDisplayName(option)}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            filterOptions={(unfiltered) => unfiltered}
            loading={contactsQuery.isFetching}
            noOptionsText={
              search.trim() ? "No contacts match that search" : "Type to search contacts"
            }
            disabled={isSubmitting}
            renderOption={(props, option) => {
              const { key, ...optionProps } = props as typeof props & {
                key: string;
              };
              const isMember = existingByContact.has(option.id);
              return (
                <Box component="li" key={key} {...optionProps}>
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap>
                      {contactDisplayName(option)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {option.email}
                    </Typography>
                  </Box>
                  {isMember ? (
                    <Chip size="small" variant="tagOrange" label="Already a member" />
                  ) : null}
                </Box>
              );
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Contacts"
                placeholder="Search by name or email…"
                helperText="Search matches name, email and phone. Pick as many as you need."
                slotProps={{
                  input: {
                    ...params.InputProps,
                    endAdornment: (
                      <>
                        {contactsQuery.isFetching ? (
                          <CircularProgress color="inherit" size={16} />
                        ) : null}
                        {params.InputProps.endAdornment}
                      </>
                    ),
                  },
                }}
              />
            )}
          />

          <TextField
            label="Source"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            disabled={isSubmitting}
            helperText="Where this consent came from — e.g. Website form, Demo request, Imported."
            slotProps={{
              inputLabel: { shrink: true },
              // `list_subscriptions.source` is `maxLength: 150`.
              htmlInput: { maxLength: 150 },
            }}
          />

          {alreadyMemberCount > 0 ? (
            <Typography variant="body2" color="text.secondary" role="status">
              {alreadyMemberCount} of the selected{" "}
              {alreadyMemberCount === 1 ? "contact is" : "contacts are"} already
              on this list — {alreadyMemberCount === 1 ? "their" : "their"}{" "}
              membership will be updated to Subscribed rather than duplicated.
            </Typography>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={isSubmitting || selected.length === 0}
          startIcon={
            isSubmitting ? (
              <CircularProgress size={16} color="inherit" />
            ) : undefined
          }
        >
          {isSubmitting
            ? "Adding…"
            : selected.length > 0
              ? `Add ${selected.length} ${selected.length === 1 ? "contact" : "contacts"}`
              : "Add contacts"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
