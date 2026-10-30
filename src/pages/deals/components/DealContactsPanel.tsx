import { useMemo, useState } from "react";
import { Link as RouterLink } from "react-router";
import { useCreate, useDelete, useList, useUpdate } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import PersonAddRoundedIcon from "@mui/icons-material/PersonAddRounded";
import PersonRemoveRoundedIcon from "@mui/icons-material/PersonRemoveRounded";
import { useLookup } from "../../../hooks/useLookup";
import { useResourceAccess } from "../../../hooks/useResourceAccess";
import { withUpdatedAt } from "../../../utils/withUpdatedAt";
import {
  CONTACTS_RESOURCE,
  DEAL_CONTACTS_RESOURCE,
  EM_DASH,
  LOOKUP_PAGE_SIZE,
} from "../constants";
import { useContactLookup } from "../hooks/useLookups";
import type { Contact, DealContact } from "../types";
import { contactName, uniqueIds } from "../utils";
import { ConfirmDialog } from "./ConfirmDialog";
import { EmptyState } from "./EmptyState";
import { RecordAutocomplete } from "./RecordAutocomplete";

/** Value of the role select meaning "no role" — `role_id` is nullable. */
const NO_ROLE = "";

/**
 * People on the deal **with their role** — the many-to-many `deal_contacts`
 * join carries `role_id`, resolved through the `deal_roles` pick list (edited
 * under Admin → Pick lists → Deal roles).
 *
 * Separate from the deal's single *primary contact* field: this is everyone
 * else involved (decision maker, champion, billing contact, …). A contact
 * appears once per deal — change the role rather than adding them twice.
 */
export const DealContactsPanel = ({ dealId }: { dealId: string }) => {
  const { canCreate, canEdit, canDelete } = useResourceAccess(DEAL_CONTACTS_RESOURCE);

  const linkFilters = useMemo<CrudFilter[]>(
    () => [{ field: "deal_id", operator: "eq", value: dealId }],
    [dealId],
  );

  const { result: linkResult, query: linkQuery } = useList<DealContact>({
    resource: DEAL_CONTACTS_RESOURCE,
    filters: linkFilters,
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
  });

  const roles = useLookup("deal_roles");

  const links = linkResult?.data ?? [];
  const contactIds = uniqueIds(links.map((link) => link.contact_id));
  const { byId: contactsById } = useContactLookup(contactIds);

  const { mutate: updateLink } = useUpdate();
  const { mutate: deleteLink, mutation: deleteMutation } = useDelete();

  const [addOpen, setAddOpen] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<DealContact | null>(null);

  /** Active roles, plus the row's current role if it has since been deactivated. */
  const roleOptionsFor = (currentId: string | null) => {
    const options = [...roles.options];
    if (currentId && !options.some((option) => option.id === currentId)) {
      const current = roles.byId[currentId];
      if (current) options.push({ id: currentId, label: `${current.name} (inactive)` });
    }
    return options;
  };

  const changeRole = (link: DealContact, roleId: string) => {
    const next = roleId === NO_ROLE ? null : roleId;
    if (next === link.role_id) return;
    updateLink({
      resource: DEAL_CONTACTS_RESOURCE,
      id: link.id,
      values: withUpdatedAt({ role_id: next }),
      successNotification: () => ({
        message: next
          ? `Role changed to “${roles.labelFor(next)}”`
          : "Role cleared",
        type: "success",
      }),
      errorNotification: () => ({
        message: "Could not change the role. Try again.",
        type: "error",
      }),
    });
  };

  const confirmRemoval = () => {
    if (!pendingRemoval) return;
    const name = contactName(contactsById.get(pendingRemoval.contact_id));
    deleteLink(
      {
        resource: DEAL_CONTACTS_RESOURCE,
        id: pendingRemoval.id,
        successNotification: () => ({
          message: `${name} removed from this deal`,
          type: "success",
        }),
        errorNotification: () => ({
          message: "Could not remove the contact. Try again.",
          type: "error",
        }),
      },
      { onSuccess: () => setPendingRemoval(null) },
    );
  };

  const addButton = canCreate ? (
    <Button
      variant="contained"
      startIcon={<PersonAddRoundedIcon />}
      onClick={() => setAddOpen(true)}
    >
      Add contact
    </Button>
  ) : null;

  let body;
  if (linkQuery.isLoading) {
    body = (
      <Box aria-busy="true">
        <Skeleton variant="rounded" height={44} sx={{ mb: 1 }} />
        <Skeleton variant="rounded" height={44} />
      </Box>
    );
  } else if (linkQuery.isError) {
    body = (
      <EmptyState
        variant="error"
        heading="Unable to load contacts"
        body="The contacts linked to this deal couldn't be fetched."
        action={
          <Button variant="contained" onClick={() => linkQuery.refetch()}>
            Try again
          </Button>
        }
      />
    );
  } else if (links.length === 0) {
    body = (
      <EmptyState
        variant="empty"
        heading="No contacts on this deal yet"
        body="Add the people involved — a decision maker, an influencer or a champion — so everyone knows who to call."
        action={addButton ?? undefined}
      />
    );
  } else {
    body = (
      <TableContainer>
        <Table size="small" aria-label="Contacts on this deal">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell sx={{ width: 220 }}>Role</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Phone</TableCell>
              {canDelete ? (
                <TableCell align="right" sx={{ width: 64 }}>
                  <Box component="span" sx={visuallyHidden}>
                    Actions
                  </Box>
                </TableCell>
              ) : null}
            </TableRow>
          </TableHead>
          <TableBody>
            {links.map((link) => {
              const contact = contactsById.get(link.contact_id);
              const name = contactName(contact);
              return (
                <TableRow key={link.id}>
                  <TableCell>
                    <Link
                      component={RouterLink}
                      to={`/contacts/show/${link.contact_id}`}
                      underline="hover"
                    >
                      {name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {canEdit ? (
                      <TextField
                        select
                        size="small"
                        fullWidth
                        value={link.role_id ?? NO_ROLE}
                        onChange={(event) => changeRole(link, event.target.value)}
                        slotProps={{
                          htmlInput: { "aria-label": `Role of ${name}` },
                        }}
                      >
                        <MenuItem value={NO_ROLE}>
                          <em>No role</em>
                        </MenuItem>
                        {roleOptionsFor(link.role_id).map((option) => (
                          <MenuItem key={option.id} value={option.id}>
                            {option.label}
                          </MenuItem>
                        ))}
                      </TextField>
                    ) : (
                      roles.labelFor(link.role_id) || EM_DASH
                    )}
                  </TableCell>
                  <TableCell>{contact?.email || EM_DASH}</TableCell>
                  <TableCell>{contact?.phone || EM_DASH}</TableCell>
                  {canDelete ? (
                    <TableCell align="right">
                      <Tooltip title="Remove from deal">
                        <IconButton
                          size="small"
                          aria-label={`Remove ${name} from this deal`}
                          onClick={() => setPendingRemoval(link)}
                        >
                          <PersonRemoveRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  ) : null}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    );
  }

  return (
    <Box>
      {links.length > 0 && addButton ? (
        <Stack direction="row" justifyContent="flex-end" sx={{ mb: 1.5 }}>
          {addButton}
        </Stack>
      ) : null}

      {body}

      {addOpen ? (
        <AddDealContactDialog
          dealId={dealId}
          existingContactIds={links.map((link) => link.contact_id)}
          roleOptions={roles.options}
          onClose={() => setAddOpen(false)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingRemoval)}
        title="Remove this contact from the deal?"
        confirmLabel="Remove contact"
        isPending={deleteMutation.isPending}
        onCancel={() => setPendingRemoval(null)}
        onConfirm={confirmRemoval}
      >
        {pendingRemoval
          ? `${contactName(contactsById.get(pendingRemoval.contact_id))} will no longer be listed on this deal. The contact record itself is not deleted.`
          : null}
      </ConfirmDialog>
    </Box>
  );
};

const visuallyHidden = {
  border: 0,
  clip: "rect(0 0 0 0)",
  height: 1,
  margin: -1,
  overflow: "hidden",
  padding: 0,
  position: "absolute",
  whiteSpace: "nowrap",
  width: 1,
} as const;

type AddDealContactDialogProps = {
  dealId: string;
  existingContactIds: string[];
  roleOptions: { id: string; label: string }[];
  onClose: () => void;
};

const AddDealContactDialog = ({
  dealId,
  existingContactIds,
  roleOptions,
  onClose,
}: AddDealContactDialogProps) => {
  const [contactId, setContactId] = useState<string | null>(null);
  const [roleId, setRoleId] = useState<string>(NO_ROLE);
  const [error, setError] = useState<string | undefined>();
  const { mutate: createLink, mutation } = useCreate();

  const submit = () => {
    if (!contactId) {
      setError("Choose a contact to add.");
      return;
    }
    if (existingContactIds.includes(contactId)) {
      setError("This contact is already on the deal — change their role in the list instead.");
      return;
    }
    createLink(
      {
        resource: DEAL_CONTACTS_RESOURCE,
        values: {
          deal_id: dealId,
          contact_id: contactId,
          role_id: roleId === NO_ROLE ? null : roleId,
        },
        successNotification: () => ({ message: "Contact added to the deal", type: "success" }),
        errorNotification: false,
      },
      {
        onSuccess: onClose,
        onError: () => setError("Could not add the contact. Try again."),
      },
    );
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="add-deal-contact-title">
      <DialogTitle id="add-deal-contact-title">Add a contact to this deal</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <RecordAutocomplete<Contact>
            id="add-deal-contact-contact"
            resource={CONTACTS_RESOURCE}
            label="Contact"
            required
            value={contactId}
            onChange={(next) => {
              setContactId(next);
              setError(undefined);
            }}
            getOptionLabel={(row) => contactName(row)}
            error={Boolean(error)}
            helperText={error}
          />
          <TextField
            select
            label="Role (optional)"
            value={roleId}
            onChange={(event) => setRoleId(event.target.value)}
            helperText={
              roleOptions.length === 0
                ? "No deal roles yet — an admin can add them under Admin → Pick lists."
                : undefined
            }
          >
            <MenuItem value={NO_ROLE}>
              <em>No role</em>
            </MenuItem>
            {roleOptions.map((option) => (
              <MenuItem key={option.id} value={option.id}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>
          <Typography variant="body2" color="text.secondary">
            The deal's primary contact is set on the deal itself; use this for
            everyone else involved.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button variant="contained" onClick={submit} disabled={mutation.isPending}>
          Add contact
        </Button>
      </DialogActions>
    </Dialog>
  );
};
