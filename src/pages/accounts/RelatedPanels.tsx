import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import { useDealStatuses, type DealOutcome } from "../../hooks/useLookup";
import { LoadFailedState, NoDataState, RowSkeletons } from "./StateViews";
import { formatDate } from "./fields";
import type { RelatedContact, RelatedDeal } from "./useRelatedRecords";

/**
 * "Contacts at this account" and "Deals at this account".
 *
 * Links point at the sibling modules' Refine routes. Those resources are
 * registered by the coordinator; the paths follow Refine's default
 * `/{resource}/show/{id}` convention.
 */

const moneyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

const OUTCOME_CHIP_COLOR: Record<DealOutcome, "info" | "success" | "error"> = {
  open: "info",
  won: "success",
  lost: "error",
};

/**
 * Deal status chip. The label is the user-managed status name; the colour keys
 * off its `outcome` (open / won / lost), never off the name — statuses can be
 * renamed freely (docs/spec.md §E.2).
 */
const dealStatusChip = (label: string, outcome?: DealOutcome) => {
  if (!label) return <Chip size="small" variant="outlined" label="—" />;
  return outcome ? (
    <Chip size="small" color={OUTCOME_CHIP_COLOR[outcome]} label={label.toUpperCase()} />
  ) : (
    <Chip size="small" variant="outlined" label={label.toUpperCase()} />
  );
};

const contactName = (contact: RelatedContact) =>
  [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim() ||
  contact.email ||
  "Unnamed contact";

type PanelProps<T> = {
  rows: T[];
  total: number;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  pageSize: number;
};

export const RelatedContactsPanel = ({
  rows,
  total,
  isLoading,
  isError,
  onRetry,
  pageSize,
}: PanelProps<RelatedContact>) => {
  if (isLoading) return <RowSkeletons label="Loading contacts" />;
  if (isError) {
    return (
      <LoadFailedState
        what="contacts"
        action={
          <Button variant="contained" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    );
  }
  if (rows.length === 0) {
    return (
      <NoDataState
        resource="contacts at this account"
        hint="Link a contact to this account from the contact record to see them here."
      />
    );
  }

  return (
    <Box>
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small" aria-label="Contacts at this account">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Phone</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((contact) => (
              <TableRow key={contact.id} hover>
                <TableCell>
                  <Link href={`/contacts/show/${contact.id}`} underline="hover">
                    {contactName(contact)}
                  </Link>
                </TableCell>
                <TableCell>
                  {contact.email ? (
                    <Link href={`mailto:${contact.email}`} underline="hover">
                      {contact.email}
                    </Link>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>{contact.phone || "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <MoreRowsNote shown={rows.length} total={total} pageSize={pageSize} noun="contacts" />
    </Box>
  );
};

export const RelatedDealsPanel = ({
  rows,
  total,
  isLoading,
  isError,
  onRetry,
  pageSize,
}: PanelProps<RelatedDeal>) => {
  const { labelFor: statusLabelFor, outcomeOf } = useDealStatuses();

  if (isLoading) return <RowSkeletons label="Loading deals" />;
  if (isError) {
    return (
      <LoadFailedState
        what="deals"
        action={
          <Button variant="contained" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    );
  }
  if (rows.length === 0) {
    return (
      <NoDataState
        resource="deals at this account"
        hint="Deals raised against this account will appear here."
      />
    );
  }

  return (
    <Box>
      <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small" aria-label="Deals at this account">
          <TableHead>
            <TableRow>
              <TableCell>Deal</TableCell>
              <TableCell>Amount</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Created</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((deal) => {
              const amount = Number(deal.amount);
              return (
                <TableRow key={deal.id} hover>
                  <TableCell>
                    <Link href={`/deals/show/${deal.id}`} underline="hover">
                      {deal.title || "Untitled deal"}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {Number.isFinite(amount) ? moneyFormatter.format(amount) : "—"}
                  </TableCell>
                  <TableCell>{dealStatusChip(statusLabelFor(deal.status_id), outcomeOf(deal.status_id))}</TableCell>
                  <TableCell>{formatDate(deal.created_at) || "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      <MoreRowsNote shown={rows.length} total={total} pageSize={pageSize} noun="deals" />
    </Box>
  );
};

const MoreRowsNote = ({
  shown,
  total,
  pageSize,
  noun,
}: {
  shown: number;
  total: number;
  pageSize: number;
  noun: string;
}) => {
  if (total <= pageSize) return null;
  return (
    <Stack sx={{ pt: 1.5 }}>
      <Divider sx={{ mb: 1.5 }} />
      <Typography variant="body2" color="text.secondary">
        Showing the {shown} most recent of {total} {noun}.
      </Typography>
    </Stack>
  );
};
