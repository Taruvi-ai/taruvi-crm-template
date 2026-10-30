import { useMemo } from "react";
import { useList } from "@refinedev/core";

import { useDealStatuses } from "../../hooks/useLookup";

/**
 * Contacts and open-deals counts for the accounts currently on screen.
 *
 * These are derived columns — `accounts` stores neither count. The naive
 * implementation fires two queries *per row*; this fires **two queries per
 * page** instead, by grouping on the child table's `account_id` and filtering
 * to the ids in view:
 *
 *   contacts   → count(*) group by account_id where account_id in (…)
 *   open deals → same, plus status_id in (every status whose outcome is open)
 *
 * Deal statuses are a user-managed table; "open" is the status's `outcome`,
 * never its name (docs/spec.md §E.2, §G.2).
 */

// Module-level so the reference is stable across renders. `aggregate` must be an
// array — `aggregate: "count"` fails silently.
const AGGREGATE_META = {
  aggregate: ["count(*)"],
  groupBy: ["account_id"],
};

type AggregateRow = Record<string, unknown>;

/**
 * The aggregate response names a `count(*)` column `count`
 * (`<function>_<field>` otherwise). Read defensively so a naming difference
 * degrades to "no count" rather than to a wrong count.
 */
const readCount = (row: AggregateRow): number => {
  const raw = row.count ?? row.count_star ?? row["count(*)"] ?? row.count_id;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toCountMap = (rows: AggregateRow[] | undefined): Record<string, number> => {
  const map: Record<string, number> = {};
  for (const row of rows ?? []) {
    const accountId = row.account_id;
    if (accountId === null || accountId === undefined) continue;
    map[String(accountId)] = readCount(row);
  }
  return map;
};

export const useAccountCounts = (accountIds: string[]) => {
  // Join/split rather than depending on the array identity — `useDataGrid`
  // returns a fresh rows array on every render, which would otherwise refetch
  // both aggregates on every render.
  const idKey = accountIds.join(",");
  const ids = useMemo(() => (idKey === "" ? [] : idKey.split(",")), [idKey]);
  const enabled = ids.length > 0;

  const contactFilters = useMemo(
    () => [{ field: "account_id", operator: "in" as const, value: ids }],
    [ids],
  );

  const { idsForOutcome, isLoading: statusesLoading, isError: statusesError } =
    useDealStatuses();
  // Joined for the same reason as `idKey` — `idsForOutcome` builds a new array.
  const openStatusKey = idsForOutcome("open").join(",");
  const openStatusIds = useMemo(
    () => (openStatusKey === "" ? [] : openStatusKey.split(",")),
    [openStatusKey],
  );
  // No status has an open outcome → every account has zero open deals; there is
  // nothing to ask the server.
  const dealsEnabled = enabled && !statusesLoading && openStatusIds.length > 0;

  const dealFilters = useMemo(
    () => [
      { field: "account_id", operator: "in" as const, value: ids },
      { field: "status_id", operator: "in" as const, value: openStatusIds },
    ],
    [ids, openStatusIds],
  );

  const contactsQuery = useList<AggregateRow>({
    resource: "contacts",
    filters: contactFilters,
    meta: AGGREGATE_META,
    pagination: { mode: "off" },
    queryOptions: { enabled },
    // A failed count must not raise a toast over a list that rendered fine.
    successNotification: false,
    errorNotification: false,
  });

  const dealsQuery = useList<AggregateRow>({
    resource: "deals",
    filters: dealFilters,
    meta: AGGREGATE_META,
    pagination: { mode: "off" },
    queryOptions: { enabled: dealsEnabled },
    successNotification: false,
    errorNotification: false,
  });

  const contactCounts = useMemo(
    () => toCountMap(contactsQuery.result?.data),
    [contactsQuery.result?.data],
  );

  const dealRows = dealsEnabled ? dealsQuery.result?.data : undefined;
  const openDealCounts = useMemo(() => toCountMap(dealRows), [dealRows]);

  return {
    contactCounts,
    openDealCounts,
    isLoading:
      enabled &&
      (contactsQuery.query.isLoading ||
        statusesLoading ||
        (dealsEnabled && dealsQuery.query.isLoading)),
    /** True when a count could not be read — cells render `—` rather than `0`. */
    isError:
      contactsQuery.query.isError ||
      statusesError ||
      (dealsEnabled && dealsQuery.query.isError),
  };
};
