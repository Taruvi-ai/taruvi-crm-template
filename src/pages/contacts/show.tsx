/**
 * Contact record — the hub of the whole system.
 *
 * Follows a familiar CRM record anatomy: header with name/email/phone/created, `Personal Info` | `All Deals (n)`
 * tabs, an About panel of grouped collapsible fields with inline editing and a
 * Hide Empty Fields toggle, and a right rail carrying the Tags and Lists
 * panels plus the shared record Tasks panel.
 *
 * The field list is **not** hardcoded — it is read from `field_definitions`
 * (module = `contact`) and `field_groups`; see `useContactFields`.
 */

import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router";
import { useDelete, useShow } from "@refinedev/core";
import { Show } from "@refinedev/mui";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import { useLookup } from "../../hooks/useLookup";
import { RecordTasksPanel } from "../../components";
import { ConfirmDialog } from "./ConfirmDialog";
import { ContactDealsTab, useContactDeals } from "./ContactDealsTab";
import { ContactFieldGroups } from "./ContactFieldGroups";
import { EmptyState } from "./EmptyState";
import { ListsPanel } from "./ListsPanel";
import { TagsPanel } from "./TagsPanel";
import { contactDisplayName, formatDate } from "./fieldValues";
import type { Contact, ContactEmailStatus } from "./types";

const STATUS_LABEL: Record<ContactEmailStatus, string> = {
  active: "Active",
  unconfirmed: "Unconfirmed",
  unsubscribed: "Unsubscribed",
  bounced: "Bounced",
};

const STATUS_COLOR: Record<
  ContactEmailStatus,
  "success" | "warning" | "default" | "error"
> = {
  active: "success",
  unconfirmed: "warning",
  unsubscribed: "default",
  bounced: "error",
};

export const ContactShow = () => {
  const navigate = useNavigate();
  const { query, result: contact } = useShow<Contact>({ resource: "contacts" });
  const [tab, setTab] = useState(0);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const deals = useContactDeals(contact?.id ?? "");
  const dealCount = deals.result?.total ?? 0;

  const { mutate: deleteContact, mutation: deleteMutation } = useDelete();

  const displayName = contactDisplayName(contact);
  const status = (contact?.email_status ?? "active") as ContactEmailStatus;
  const { labelFor: leadSourceLabelFor } = useLookup("lead_sources");
  const leadSource = leadSourceLabelFor(contact?.lead_source_id);

  const headerButtons = (
    <Stack direction="row" spacing={1} alignItems="center">
      <Button
        variant="outlined"
        startIcon={<EditRoundedIcon />}
        component={RouterLink}
        to={contact ? `/contacts/edit/${contact.id}` : "#"}
        disabled={!contact}
      >
        Edit
      </Button>
      <Button
        variant="outlined"
        color="error"
        startIcon={<DeleteRoundedIcon />}
        onClick={() => setDeleteOpen(true)}
        disabled={!contact}
      >
        Delete
      </Button>
      <IconButton
        aria-label="More contact actions"
        aria-haspopup="true"
        aria-expanded={Boolean(menuAnchor)}
        onClick={(event) => setMenuAnchor(event.currentTarget)}
      >
        <MoreVertRoundedIcon />
      </IconButton>
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
      >
        <MenuItem
          component={RouterLink}
          to="/settings/fields?module=contact"
          onClick={() => setMenuAnchor(null)}
        >
          <TuneRoundedIcon fontSize="small" aria-hidden="true" sx={{ mr: 1 }} />
          Manage fields
        </MenuItem>
      </Menu>
    </Stack>
  );

  if (query.isError) {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <EmptyState
          variant="error"
          heading="Unable to load this contact"
          body="The record couldn't be fetched. It may have been deleted, or the connection failed."
          action={
            <Stack direction="row" spacing={1} justifyContent="center">
              <Button variant="contained" onClick={() => query.refetch()}>
                Try again
              </Button>
              <Button variant="outlined" component={RouterLink} to="/contacts">
                Back to contacts
              </Button>
            </Stack>
          }
        />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Show
        isLoading={false}
        headerButtons={headerButtons}
        title={
          <Stack
            direction="row"
            spacing={1.5}
            alignItems="center"
            sx={{ flexWrap: "wrap", rowGap: 1 }}
          >
            <Typography variant="h2" component="h1">
              {query.isLoading ? "Loading contact…" : displayName}
            </Typography>
            {contact ? (
              <Chip
                color={STATUS_COLOR[status] ?? "default"}
                label={(STATUS_LABEL[status] ?? status).toUpperCase()}
              />
            ) : null}
          </Stack>
        }
      >
        {query.isLoading || !contact ? (
          <Box aria-busy="true">
            <Skeleton variant="text" width={280} height={28} />
            <Skeleton variant="rounded" height={48} sx={{ my: 2 }} />
            <Skeleton variant="rounded" height={220} />
          </Box>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {contact.email}
              {contact.phone ? ` · ${contact.phone}` : ""} · Created{" "}
              {formatDate(contact.created_at)}
              {leadSource ? ` · Source: ${leadSource}` : ""}
            </Typography>

            <Tabs
              value={tab}
              onChange={(_event, next) => setTab(next)}
              aria-label="Contact sections"
              sx={{ mb: 2 }}
            >
              <Tab label="Personal Info" id="contact-tab-0" aria-controls="contact-panel-0" />
              <Tab
                label={`All Deals (${dealCount})`}
                id="contact-tab-1"
                aria-controls="contact-panel-1"
              />
            </Tabs>

            <Box
              role="tabpanel"
              hidden={tab !== 0}
              id="contact-panel-0"
              aria-labelledby="contact-tab-0"
            >
              {tab === 0 ? (
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(0, 1fr)" },
                    gap: 3,
                    alignItems: "start",
                  }}
                >
                  <Box>
                    <Typography variant="subtitle2" component="h2" sx={{ mb: 1 }}>
                      Contact details
                    </Typography>
                    <ContactFieldGroups contact={contact} />
                  </Box>

                  <Stack spacing={3}>
                    <TagsPanel contactId={contact.id} />
                    <ListsPanel contactId={contact.id} />
                    <RecordTasksPanel recordType="contact" recordId={contact.id} />
                  </Stack>
                </Box>
              ) : null}
            </Box>

            <Box
              role="tabpanel"
              hidden={tab !== 1}
              id="contact-panel-1"
              aria-labelledby="contact-tab-1"
            >
              {tab === 1 ? (
                <ContactDealsTab contactId={contact.id} deals={deals} />
              ) : null}
            </Box>
          </>
        )}
      </Show>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this contact?"
        body={
          <>
            Are you sure you want to delete <strong>“{displayName}”</strong>?
            Their tags, list subscriptions, notes and tasks are deleted with them.
            This action cannot be undone.
          </>
        }
        confirmLabel="Delete contact"
        confirmIcon={<DeleteRoundedIcon />}
        isSubmitting={deleteMutation.isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          if (!contact) return;
          deleteContact(
            {
              resource: "contacts",
              id: contact.id,
              successNotification: () => ({
                message: `${displayName} deleted`,
                type: "success",
              }),
              errorNotification: () => ({
                message: "Could not delete this contact. Try again.",
                type: "error",
              }),
            },
            {
              onSuccess: () => {
                setDeleteOpen(false);
                navigate("/contacts");
              },
            },
          );
        }}
      />
    </Box>
  );
};
