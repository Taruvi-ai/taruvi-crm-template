import { useMemo } from "react";
import { useList, type CrudFilter } from "@refinedev/core";
import Box from "@mui/material/Box";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";

import { ConfirmDialog } from "../../components/ConfirmDialog";
import { teamMemberLabel, type TeamMember } from "../../hooks/useTeamMembers";

/**
 * Tables whose `owner_id` points at `team_members` with `ON DELETE SET NULL`
 * (`docs/spec.md` §E.1). Deleting a member silently unowns every
 * row here, so the dialog names the count per table before the user commits.
 */
const OWNED_RESOURCES = [
  { resource: "accounts", singular: "account", plural: "accounts" },
  { resource: "contacts", singular: "contact", plural: "contacts" },
  { resource: "deals", singular: "deal", plural: "deals" },
  { resource: "activities", singular: "task", plural: "tasks" },
  { resource: "segments", singular: "segment", plural: "segments" },
] as const;

const COUNT_PAGINATION = { currentPage: 1, pageSize: 1 } as const;
const COUNT_META = { select: ["id"] } as const;

/** Count-only query: one row, `total` carries the answer. */
const useOwnedCount = (resource: string, memberId: string | undefined) => {
  const filters = useMemo<CrudFilter[]>(
    () => [{ field: "owner_id", operator: "eq", value: memberId ?? "" }],
    [memberId],
  );
  const { query } = useList({
    resource,
    dataProviderName: "default",
    filters,
    pagination: COUNT_PAGINATION,
    meta: COUNT_META,
    queryOptions: { enabled: Boolean(memberId) },
  });
  return {
    count: query.data?.total,
    isLoading: Boolean(memberId) && query.isLoading,
    isError: query.isError,
  };
};

export type DeleteTeamMemberDialogProps = {
  member: TeamMember | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export const DeleteTeamMemberDialog = ({
  member,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteTeamMemberDialogProps) => {
  const memberId = member ? String(member.id) : undefined;

  // Fixed hook order — one call per owned table, never in a loop.
  const accounts = useOwnedCount(OWNED_RESOURCES[0].resource, memberId);
  const contacts = useOwnedCount(OWNED_RESOURCES[1].resource, memberId);
  const deals = useOwnedCount(OWNED_RESOURCES[2].resource, memberId);
  const tasks = useOwnedCount(OWNED_RESOURCES[3].resource, memberId);
  const segments = useOwnedCount(OWNED_RESOURCES[4].resource, memberId);
  const counts = [accounts, contacts, deals, tasks, segments];

  const isCounting = counts.some((entry) => entry.isLoading);
  const countFailed = counts.some((entry) => entry.isError);

  const owned = OWNED_RESOURCES.map((meta, index) => ({
    ...meta,
    count: counts[index].count ?? 0,
  })).filter((entry) => entry.count > 0);

  const ownedSentence = isCounting
    ? "Checking which records they own…"
    : countFailed
      ? "Any records they own will become unowned."
      : owned.length === 0
        ? "They don't own any records."
        : `${owned
            .map(
              (entry) =>
                `${entry.count.toLocaleString()} ${entry.count === 1 ? entry.singular : entry.plural}`,
            )
            .join(", ")} they own will become unowned.`;

  const name = teamMemberLabel(member);

  return (
    <ConfirmDialog
      open={Boolean(member)}
      title="Delete team member?"
      body={
        <>
          Are you sure you want to delete <strong>&ldquo;{name}&rdquo;</strong>?{" "}
          <Box component="span" aria-live="polite">
            {ownedSentence}
          </Box>{" "}
          To keep them on existing records but hide them from pickers, deactivate them
          instead. This action cannot be undone.
        </>
      }
      confirmLabel="Delete team member"
      confirmIcon={<DeleteRoundedIcon />}
      isSubmitting={isDeleting}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
};
