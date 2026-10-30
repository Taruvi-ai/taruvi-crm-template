import { Link as RouterLink } from "react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Panel, PanelEmpty, PanelError, PanelSkeleton } from "./Panel";
import { CONTACTS_PATH, CONTACT_CREATE_PATH } from "./constants";
import { EM_DASH, formatDate } from "./format";
import { useRecentContacts } from "./hooks";
import type { DashboardContact } from "./types";

const displayName = (contact: DashboardContact): string => {
  const full = [contact.first_name, contact.last_name]
    .filter((part) => Boolean(part && part.trim()))
    .join(" ")
    .trim();
  return full || contact.email || "Unnamed contact";
};

/** The newest contacts — the CRM's most common entry point. */
export const RecentContacts = () => {
  const { contacts, isLoading, isError, refetch } = useRecentContacts();

  const viewAll = (
    <Button size="small" component={RouterLink} to={CONTACTS_PATH}>
      View all
    </Button>
  );

  const renderBody = () => {
    if (isLoading) return <PanelSkeleton rows={4} />;

    if (isError) {
      return (
        <PanelError
          body="Recent contacts couldn't be fetched."
          onRetry={() => refetch()}
        />
      );
    }

    if (contacts.length === 0) {
      return (
        <PanelEmpty
          heading="No contacts yet"
          body="Contacts are the hub of the CRM — deals, tasks, tags and lists all hang off them."
          cta={
            <Button variant="contained" component={RouterLink} to={CONTACT_CREATE_PATH}>
              Add contact
            </Button>
          }
        />
      );
    }

    return (
      <Stack component="ul" spacing={0} sx={{ listStyle: "none", m: 0, p: 0 }}>
        {contacts.map((contact) => (
          <Box
            component="li"
            key={contact.id}
            sx={{
              py: 1.25,
              borderTop: "1px solid",
              borderColor: "divider",
              "&:first-of-type": { borderTop: "none", pt: 0 },
            }}
          >
            <Link
              component={RouterLink}
              to={`${CONTACTS_PATH}/show/${contact.id}`}
              variant="body2"
              sx={{ fontWeight: 600, display: "block" }}
            >
              {displayName(contact)}
            </Link>
            <Typography variant="body2" color="text.secondary" noWrap>
              {contact.email || EM_DASH}
              {contact.created_at ? ` · Added ${formatDate(contact.created_at)}` : ""}
            </Typography>
          </Box>
        ))}
      </Stack>
    );
  };

  return (
    <Panel title="Recent contacts" action={contacts.length > 0 ? viewAll : undefined}>
      {renderBody()}
    </Panel>
  );
};
