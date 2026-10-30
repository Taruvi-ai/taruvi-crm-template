import { useMemo } from "react";
import { useList } from "@refinedev/core";

/**
 * User-managed pick lists (`docs/spec.md` §E.2). Each is a small
 * table an admin edits under Admin → Pick lists, and records store the row id.
 *
 * `byId` / `labelFor` include inactive values — a deactivated value still has
 * to render on records that already use it. `options` is active values only,
 * in `position` order, which is what a picker should offer.
 */

export type LookupResource =
  | "deal_statuses"
  | "industries"
  | "lead_sources"
  | "account_types"
  | "deal_roles";

export type LookupItem = {
  id: string;
  name: string;
  position?: number | null;
  is_active?: boolean | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type DealOutcome = "open" | "won" | "lost";

export type DealStatus = LookupItem & { outcome: DealOutcome };

export type LookupOption = { id: string; label: string };

export const useLookup = <T extends LookupItem = LookupItem>(
  resource: LookupResource,
) => {
  const { result, query } = useList<T>({
    resource,
    dataProviderName: "default",
    pagination: { mode: "off" },
    sorters: [
      { field: "position", order: "asc" },
      { field: "name", order: "asc" },
    ],
  });

  const data = result?.data;

  return useMemo(() => {
    const items = data ?? [];
    const byId: Record<string, T> = {};
    for (const item of items) byId[String(item.id)] = item;

    const options: LookupOption[] = items
      .filter((item) => item.is_active !== false)
      .map((item) => ({ id: String(item.id), label: item.name }));

    const labelFor = (id?: string | null) =>
      id ? byId[String(id)]?.name ?? "" : "";

    return {
      items,
      byId,
      labelFor,
      options,
      isLoading: query.isLoading,
      isError: query.isError,
    };
  }, [data, query.isLoading, query.isError]);
};

/**
 * Deal statuses, plus the outcome helpers the app keys off.
 *
 * Status *names* are user data and can be anything ("Won – paid"); only
 * `outcome` (open / won / lost) carries meaning. Never compare names.
 */
export const useDealStatuses = () => {
  const lookup = useLookup<DealStatus>("deal_statuses");

  return useMemo(() => {
    const { items, byId } = lookup;

    const outcomeOf = (statusId?: string | null): DealOutcome | undefined =>
      statusId ? byId[String(statusId)]?.outcome : undefined;

    const idsForOutcome = (outcome: DealOutcome): string[] =>
      items
        .filter((item) => item.outcome === outcome)
        .map((item) => String(item.id));

    /** First active status with this outcome — used when marking won/lost. */
    const firstActiveIdFor = (outcome: DealOutcome): string | undefined => {
      const match = items.find(
        (item) => item.outcome === outcome && item.is_active !== false,
      );
      return match ? String(match.id) : undefined;
    };

    return {
      ...lookup,
      outcomeOf,
      idsForOutcome,
      firstActiveIdFor,
      defaultOpenId: firstActiveIdFor("open"),
    };
  }, [lookup]);
};
