import { useMemo, useState } from "react";
import { useList } from "@refinedev/core";
import { useDebouncedValue } from "./useDebouncedValue";

export type ReferenceOption = { id: string; name: string };

/**
 * Options for a network-backed filter dropdown (`tags`, `lists`).
 *
 * Paginated to 10 with the typed text pushed into the provider's `search`
 * filter — the frontend skill forbids loading a set once and filtering it in
 * React, and both tables declare `search_fields`.
 */
export const useReferenceOptions = (resource: "tags" | "lists") => {
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);

  const filters = useMemo(
    () =>
      debounced.trim()
        ? [{ field: "search", operator: "eq" as const, value: debounced.trim() }]
        : [],
    [debounced],
  );

  const sorters = useMemo(() => [{ field: "name", order: "asc" as const }], []);
  const pagination = useMemo(() => ({ currentPage: 1, pageSize: 10 }) as const, []);

  const { result, query } = useList<ReferenceOption>({
    resource,
    filters,
    sorters,
    pagination,
  });

  return {
    options: result?.data ?? [],
    isFetching: query.isFetching,
    isError: query.isError,
    setSearch,
  };
};
