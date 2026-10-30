import { useMemo, type ReactNode } from "react";
import { useList, type CrudFilter } from "@refinedev/core";
import Box from "@mui/material/Box";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";

import { ConfirmDialog } from "../../components/ConfirmDialog";
import type { LookupItem } from "../../hooks/useLookup";
import type { LookupConfig, LookupReference } from "./config";

const COUNT_PAGINATION = { currentPage: 1, pageSize: 1 } as const;
const COUNT_META = { select: ["id"] } as const;

/** Count of rows whose `reference.field` holds `id`. Disabled without both. */
const useReferenceCount = (reference: LookupReference | undefined, id: string | undefined) => {
  const filters = useMemo<CrudFilter[]>(
    () => (reference ? [{ field: reference.field, operator: "eq", value: id ?? "" }] : []),
    [reference, id],
  );
  const enabled = Boolean(reference && id);
  const { query } = useList({
    // A disabled query still needs a resource name; it never fires.
    resource: reference?.resource ?? "deals",
    dataProviderName: "default",
    filters,
    pagination: COUNT_PAGINATION,
    meta: COUNT_META,
    queryOptions: { enabled },
  });
  return {
    count: enabled ? query.data?.total : undefined,
    isLoading: enabled && query.isLoading,
    isError: enabled && query.isError,
  };
};

export type DeleteLookupDialogProps = {
  config: LookupConfig;
  item: LookupItem | null;
  /** Extra warning (e.g. "last active Won status"), rendered before the usage line. */
  warning?: ReactNode;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export const DeleteLookupDialog = ({
  config,
  item,
  warning,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteLookupDialogProps) => {
  const id = item ? String(item.id) : undefined;

  // At most two referencing columns per list (lead sources: contacts + deals).
  const first = useReferenceCount(config.references[0], id);
  const second = useReferenceCount(config.references[1], id);
  const usage = [first, second].slice(0, config.references.length);

  const isCounting = usage.some((entry) => entry.isLoading);
  const countFailed = usage.some((entry) => entry.isError);
  const used = config.references
    .map((reference, index) => ({ reference, count: usage[index]?.count ?? 0 }))
    .filter((entry) => entry.count > 0);

  const usageSentence = isCounting
    ? "Checking which records use it…"
    : countFailed
      ? `Any records using it will show no ${config.noun}.`
      : used.length === 0
        ? "No records use it."
        : `${used
            .map(
              ({ reference, count }) =>
                `${count.toLocaleString()} ${count === 1 ? reference.singular : reference.plural}`,
            )
            .join(" and ")} ${
            used.length === 1 && used[0].count === 1 ? "uses" : "use"
          } it and will show no ${config.noun}.`;

  return (
    <ConfirmDialog
      open={Boolean(item)}
      title={`Delete ${config.noun}?`}
      body={
        <>
          Are you sure you want to delete <strong>&ldquo;{item?.name ?? ""}&rdquo;</strong>{" "}
          from {config.label}? {warning ? <>{warning} </> : null}
          <Box component="span" aria-live="polite">
            {usageSentence}
          </Box>{" "}
          Consider deactivating it instead — it stays on existing records but drops out
          of pickers. This action cannot be undone.
        </>
      }
      confirmLabel={`Delete ${config.noun}`}
      confirmIcon={<DeleteRoundedIcon />}
      isSubmitting={isDeleting}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
};
