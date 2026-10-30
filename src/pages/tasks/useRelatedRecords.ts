/**
 * Names for the contacts / accounts / deals a page of tasks links to.
 *
 * `activities.record_id` is polymorphic with **no FK**, so it can't
 * be `populate`d — the type has to be read first and the row fetched from the
 * table `record_type` names. That is done as **three queries for the whole
 * page** (one per type, `id in [...]`), never one per row.
 */

import { useMemo } from "react";
import { useList } from "@refinedev/core";

import type { RelatedRecordType, TaskRecord } from "./types";

type ContactRow = {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
};
type AccountRow = { id: string; name?: string | null };
type DealRow = { id: string; title?: string | null };

const contactLabel = (row: ContactRow): string => {
  const name = [row.first_name, row.last_name]
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" ");
  return name || row.email || "";
};

/**
 * One `id in [...]` query per record type.
 *
 * Hoisted to module scope rather than declared inside `useRelatedRecords` so
 * it is unambiguously a custom hook: it is called three times, unconditionally,
 * in a fixed order.
 */
const useRelatedLookup = <T extends { id: string }>(
  resource: string,
  ids: string[],
) => {
  const filters = useMemo(
    () => [{ field: "id", operator: "in" as const, value: ids }],
    [ids],
  );

  const { result, query } = useList<T>({
    resource,
    filters,
    pagination: { currentPage: 1, pageSize: 100 },
    queryOptions: { enabled: ids.length > 0 },
    errorNotification: false,
  });

  // Memoise on `result.data`: `useList` returns a fresh `result` each render.
  const rows = useMemo(() => result?.data ?? [], [result?.data]);

  return { rows, isLoading: query.isFetching };
};

export type RelatedLabels = {
  labelFor: (
    type: RelatedRecordType | null,
    id: string | null,
  ) => string | null;
  isLoading: boolean;
};

export const useRelatedRecords = (tasks: TaskRecord[]): RelatedLabels => {
  /*
   * Keyed by *value*, not by array identity.
   *
   * `dataGridProps.rows` can arrive as a fresh array on any render, and an id
   * array rebuilt each render would give the lookups a new `filters` object
   * each render — which is a refetch loop, not a re-render. Joining to a string
   * and splitting back is what pins the identity to the contents.
   */
  const keys = useMemo(() => {
    const buckets: Record<RelatedRecordType, string[]> = {
      contact: [],
      account: [],
      deal: [],
    };
    const seen = new Set<string>();
    for (const task of tasks) {
      if (!task.record_type || !task.record_id) continue;
      const key = `${task.record_type}:${task.record_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      buckets[task.record_type]?.push(String(task.record_id));
    }
    return {
      contact: buckets.contact.sort().join(","),
      account: buckets.account.sort().join(","),
      deal: buckets.deal.sort().join(","),
    };
  }, [tasks]);

  const idsByType = useMemo(
    () => ({
      contact: keys.contact ? keys.contact.split(",") : [],
      account: keys.account ? keys.account.split(",") : [],
      deal: keys.deal ? keys.deal.split(",") : [],
    }),
    [keys.contact, keys.account, keys.deal],
  );

  const contacts = useRelatedLookup<ContactRow>("contacts", idsByType.contact);
  const accounts = useRelatedLookup<AccountRow>("accounts", idsByType.account);
  const deals = useRelatedLookup<DealRow>("deals", idsByType.deal);

  const labels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of contacts.rows) {
      map[`contact:${row.id}`] = contactLabel(row);
    }
    for (const row of accounts.rows) {
      map[`account:${row.id}`] = (row.name ?? "").trim();
    }
    for (const row of deals.rows) {
      map[`deal:${row.id}`] = (row.title ?? "").trim();
    }
    return map;
  }, [contacts.rows, accounts.rows, deals.rows]);

  const labelFor = useMemo(
    () => (type: RelatedRecordType | null, id: string | null) => {
      if (!type || !id) return null;
      return labels[`${type}:${id}`] || null;
    },
    [labels],
  );

  return {
    labelFor,
    isLoading: contacts.isLoading || accounts.isLoading || deals.isLoading,
  };
};
