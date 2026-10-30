import { useMemo } from "react";
import { useList } from "@refinedev/core";

/**
 * The records that hang off an account: its contacts and its deals.
 *
 * The account's **Tasks** live in the shared `RecordTasksPanel`
 * (`src/components/record-tasks/`), which owns its own query —
 * the account activity timeline that used to live here was folded into it when
 * activities and tasks became one concept.
 */

export type RelatedContact = {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  email_status?: string | null;
  owner_id?: string | null;
};

export type RelatedDeal = {
  id: string;
  title?: string | null;
  amount?: number | string | null;
  /** FK → `deal_statuses`; resolve with `useDealStatuses` (docs/spec.md §E.3). */
  status_id?: string | null;
  stage_id?: string | null;
  primary_contact_id?: string | null;
  owner_id?: string | null;
  created_at?: string | null;
};

export const useAccountContacts = (accountId?: string, pageSize = 10) => {
  const filters = useMemo(
    () => [{ field: "account_id", operator: "eq" as const, value: accountId }],
    [accountId],
  );

  const sorters = useMemo(
    () => [{ field: "last_name", order: "asc" as const }],
    [],
  );

  return useList<RelatedContact>({
    resource: "contacts",
    filters,
    sorters,
    pagination: { currentPage: 1, pageSize },
    queryOptions: { enabled: Boolean(accountId) },
  });
};

export const useAccountDeals = (accountId?: string, pageSize = 10) => {
  const filters = useMemo(
    () => [{ field: "account_id", operator: "eq" as const, value: accountId }],
    [accountId],
  );

  const sorters = useMemo(
    () => [{ field: "created_at", order: "desc" as const }],
    [],
  );

  return useList<RelatedDeal>({
    resource: "deals",
    filters,
    sorters,
    pagination: { currentPage: 1, pageSize },
    queryOptions: { enabled: Boolean(accountId) },
  });
};
