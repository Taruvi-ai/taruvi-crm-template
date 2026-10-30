import { useMemo } from "react";
import { useList } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import {
  ACCOUNTS_RESOURCE,
  CONTACTS_RESOURCE,
  EM_DASH,
  LOOKUP_PAGE_SIZE,
} from "../constants";
import type { Account, Contact } from "../types";
import { contactName } from "../utils";

/**
 * Resolves the contact ids on a page of deals to names, in one
 * query. Ids are joined into a string so the filter array stays referentially
 * stable across renders that produce the same id set.
 */
export const useContactLookup = (ids: string[]) => {
  const key = ids.join(",");

  const filters = useMemo<CrudFilter[]>(
    () =>
      key
        ? [
            { field: "id", operator: "in", value: key.split(",") },
          ]
        : [],
    [key],
  );

  const { result } = useList<Contact>({
    resource: CONTACTS_RESOURCE,
    filters,
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    queryOptions: { enabled: key.length > 0 },
  });

  const byId = useMemo(() => {
    const map = new Map<string, Contact>();
    (result?.data ?? []).forEach((contact) => map.set(contact.id, contact));
    return map;
  }, [result]);

  const nameOf = useMemo(
    () =>
      (id: string | null | undefined): string =>
        id ? contactName(byId.get(id)) : EM_DASH,
    [byId],
  );

  return { byId, nameOf };
};

/** Same pattern for the `accounts` the deals on screen belong to. */
export const useAccountLookup = (ids: string[]) => {
  const key = ids.join(",");

  const filters = useMemo<CrudFilter[]>(
    () =>
      key
        ? [
            { field: "id", operator: "in", value: key.split(",") },
          ]
        : [],
    [key],
  );

  const { result } = useList<Account>({
    resource: ACCOUNTS_RESOURCE,
    filters,
    pagination: { currentPage: 1, pageSize: LOOKUP_PAGE_SIZE },
    queryOptions: { enabled: key.length > 0 },
  });

  const byId = useMemo(() => {
    const map = new Map<string, Account>();
    (result?.data ?? []).forEach((account) => map.set(account.id, account));
    return map;
  }, [result]);

  const nameOf = useMemo(
    () =>
      (id: string | null | undefined): string =>
        (id ? byId.get(id)?.name : undefined) ?? EM_DASH,
    [byId],
  );

  return { byId, nameOf };
};
