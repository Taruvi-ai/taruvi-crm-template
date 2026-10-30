/**
 * The `All Deals (n)` tab of the contact record.
 *
 * A contact reaches a deal two ways: as `deals.primary_contact_id`
 * or through the `deal_contacts` join. Both paths have to be covered, so the
 * query ORs them.
 */

import { useMemo } from "react";
import { useList } from "@refinedev/core";
import { Link as RouterLink } from "react-router";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { useDealStatuses, type DealOutcome } from "../../hooks/useLookup";
import { EmptyState } from "./EmptyState";
import { formatDate } from "./fieldValues";
import type { Deal } from "./types";

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/**
 * Chip colour keys off the status's `outcome`; the label is its user-managed
 * name, which can be anything (docs/spec.md §E.2).
 */
const OUTCOME_COLOR: Record<DealOutcome, "info" | "success" | "error"> = {
  open: "info",
  won: "success",
  lost: "error",
};

/** Shared by the tab label (for the count) and the tab body. */
export const useContactDeals = (contactId: string) => {
  const filters = useMemo(
    () => [
      {
        operator: "or" as const,
        value: [
          {
            field: "primary_contact_id",
            operator: "eq" as const,
            value: contactId,
          },
          {
            field: "deal_contacts.contact_id",
            operator: "eq" as const,
            value: contactId,
          },
        ],
      },
    ],
    [contactId],
  );

  return useList<Deal>({
    resource: "deals",
    filters,
    sorters: useMemo(() => [{ field: "created_at", order: "desc" as const }], []),
    pagination: useMemo(() => ({ currentPage: 1, pageSize: 50 }) as const, []),
    meta: useMemo(() => ({ populate: ["stage_id", "pipeline_id"] }), []),
    // The record page renders before the contact resolves — don't fire a query
    // with an empty uuid, which the backend rejects as a malformed filter.
    queryOptions: { enabled: Boolean(contactId) },
  });
};

export type ContactDealsTabProps = {
  contactId: string;
  deals: ReturnType<typeof useContactDeals>;
};

export const ContactDealsTab = ({ deals }: ContactDealsTabProps) => {
  const { result, query } = deals;
  const { labelFor: statusLabelFor, outcomeOf } = useDealStatuses();

  if (query.isLoading) {
    return (
      <Box aria-busy="true">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} variant="text" height={40} />
        ))}
      </Box>
    );
  }

  if (query.isError) {
    return (
      <EmptyState
        variant="error"
        heading="Unable to load deals"
        body="The deals linked to this contact couldn't be fetched."
        action={
          <Button variant="contained" onClick={() => query.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  const rows = result?.data ?? [];

  if (rows.length === 0) {
    return (
      <EmptyState
        variant="no-data"
        heading="No deals for this contact yet"
        body="Deals linked to this contact — as primary contact or through a deal role — show up here."
      />
    );
  }

  return (
    <TableContainer sx={{ overflowX: "auto" }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Deal</TableCell>
            <TableCell>Amount</TableCell>
            <TableCell>Pipeline</TableCell>
            <TableCell>Stage</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Created</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((deal) => {
            const stage = typeof deal.stage_id === "object" ? deal.stage_id : null;
            const pipeline =
              typeof deal.pipeline_id === "object" ? deal.pipeline_id : null;

            return (
              <TableRow key={deal.id}>
                <TableCell>
                  <Link component={RouterLink} to={`/deals/show/${deal.id}`}>
                    {deal.title || "Untitled deal"}
                  </Link>
                </TableCell>
                <TableCell>
                  {deal.amount == null ? "—" : currency.format(Number(deal.amount))}
                </TableCell>
                <TableCell>{pipeline?.name ?? "—"}</TableCell>
                <TableCell>{stage?.name ?? "—"}</TableCell>
                <TableCell>
                  {(() => {
                    const statusLabel = statusLabelFor(deal.status_id);
                    if (!statusLabel) return "—";
                    const outcome = outcomeOf(deal.status_id);
                    return (
                      <Chip
                        size="small"
                        color={outcome ? OUTCOME_COLOR[outcome] : "default"}
                        variant={outcome ? "filled" : "outlined"}
                        label={statusLabel.toUpperCase()}
                      />
                    );
                  })()}
                </TableCell>
                <TableCell>{formatDate(deal.created_at)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Stack sx={{ mt: 1 }}>
        <Typography variant="caption" color="text.secondary">
          Showing {rows.length} of {result?.total ?? rows.length} deals.
        </Typography>
      </Stack>
    </TableContainer>
  );
};
