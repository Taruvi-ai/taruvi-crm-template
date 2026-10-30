/**
 * The body of one repeatable field group — the card stack plus its Add button.
 *
 * Renders *inside* the group's existing Accordion on the record page; it does
 * not own the Accordion. That split is deliberate (see `EntryCard`): the group
 * heading and its expand/collapse already exist, and nesting a second accordion
 * would hide every value behind two clicks.
 *
 * Module-agnostic on purpose. `renderEntryBody` is a render-prop so accounts and
 * deals can supply their own row layout later without forking this file —
 * contacts render editable `InlineEditableField` rows, while the deals show page
 * is read-only and will render a `<dl>` grid.
 *
 * **States.** Loading and error are handled *here*, inside the group, never at
 * panel level: one group's entry query failing must not blank the other groups,
 * and the flat groups must paint immediately regardless.
 */

import { useEffect, useState, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { ConfirmDialog } from "../ConfirmDialog";
import type { ResolvedEntry } from "../../utils/fieldEntries";
import { EntryCard } from "./EntryCard";

export type RepeatableGroupSectionProps = {
  /** The group's plural name — "Locations". Used in copy, never singularised. */
  groupName: string;
  /**
   * `field_groups.item_label` — the singular noun for one instance, "Location".
   * Not cosmetic: without it every affordance reads "Add Locations" and
   * "Locations 2", and naive singularisation turns "Addresses" into "Addresse".
   */
  itemLabel: string;
  entries: readonly ResolvedEntry[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onAdd: () => void;
  isAdding?: boolean;
  /** `field_groups.max_entries` — null means unlimited. */
  maxEntries?: number | null;
  onMove: (entry: ResolvedEntry, delta: -1 | 1) => void;
  isReordering?: boolean;
  onRemove: (entry: ResolvedEntry) => void;
  removingEntryId?: string | null;
  /** Header subtitle — `entrySummary()`. */
  summaryFor: (entry: ResolvedEntry) => string;
  /** How many fields on this instance actually hold a value, for the confirm copy. */
  valueCountFor: (entry: ResolvedEntry) => number;
  /** The instance just added by this user — scrolled to and focused. */
  newEntryId?: string | null;
  renderEntryBody: (
    entry: ResolvedEntry,
    context: { index: number; isNew: boolean },
  ) => ReactNode;
};

export const RepeatableGroupSection = ({
  groupName,
  itemLabel,
  entries,
  isLoading,
  isError,
  onRetry,
  onAdd,
  isAdding,
  maxEntries,
  onMove,
  isReordering,
  onRemove,
  removingEntryId,
  summaryFor,
  valueCountFor,
  newEntryId,
  renderEntryBody,
}: RepeatableGroupSectionProps) => {
  const [pendingRemoval, setPendingRemoval] = useState<ResolvedEntry | null>(null);

  /*
   * The confirm dialog stays open while the delete is in flight — that is what
   * its `isSubmitting` state is for — so it can only be closed by the row
   * actually disappearing, or by Cancel. A failed delete leaves it open with
   * the error toast beside it, rather than closing over a change that never
   * happened.
   */
  useEffect(() => {
    if (!pendingRemoval) return;
    if (!entries.some((entry) => entry.id === pendingRemoval.id)) {
      setPendingRemoval(null);
    }
  }, [entries, pendingRemoval]);

  const noun = itemLabel.toLowerCase();
  const atLimit = typeof maxEntries === "number" && entries.length >= maxEntries;

  if (isLoading) {
    return (
      <Stack spacing={1.5} aria-busy="true">
        <Skeleton variant="rounded" height={132} />
        <Skeleton variant="rounded" height={132} />
      </Stack>
    );
  }

  /*
   * Scoped to this accordion — deliberately not the panel-level `EmptyState`,
   * which would replace every group on the record because one group's query
   * failed.
   */
  if (isError) {
    return (
      <Alert
        severity="error"
        role="alert"
        action={
          <Button color="inherit" size="small" onClick={onRetry}>
            Try again
          </Button>
        }
      >
        {groupName} couldn&rsquo;t be loaded. Nothing has been changed.
      </Alert>
    );
  }

  const pendingIndex = pendingRemoval
    ? entries.findIndex((entry) => entry.id === pendingRemoval.id)
    : -1;
  const pendingTitle =
    pendingIndex >= 0 ? `${itemLabel} ${pendingIndex + 1}` : itemLabel;
  const pendingValues = pendingRemoval ? valueCountFor(pendingRemoval) : 0;

  return (
    <>
      <Stack spacing={1.5}>
        {entries.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No {noun} has been added to this record yet.
          </Typography>
        ) : (
          entries.map((entry, index) => (
            <EntryCard
              key={entry.id}
              title={`${itemLabel} ${index + 1}`}
              summary={summaryFor(entry)}
              isFirst={index === 0}
              isLast={index === entries.length - 1}
              onMoveUp={() => onMove(entry, -1)}
              onMoveDown={() => onMove(entry, 1)}
              reorderDisabled={isReordering}
              onRemove={() => setPendingRemoval(entry)}
              isRemoving={removingEntryId === entry.id}
              autoFocusOnMount={newEntryId === entry.id}
            >
              {renderEntryBody(entry, {
                index,
                isNew: newEntryId === entry.id,
              })}
            </EntryCard>
          ))
        )}

        <div>
          <Button
            variant="outlined"
            startIcon={<AddRoundedIcon />}
            onClick={onAdd}
            disabled={isAdding || atLimit}
          >
            {isAdding ? `Adding ${noun}…` : `Add ${noun}`}
          </Button>
          {atLimit ? (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              This record already has the maximum of {maxEntries}.
            </Typography>
          ) : null}
        </div>
      </Stack>

      <ConfirmDialog
        open={pendingRemoval !== null}
        title={`Remove this ${noun}?`}
        body={
          <>
            {pendingTitle}
            {pendingValues > 0
              ? ` and its ${pendingValues} stored ${pendingValues === 1 ? "value" : "values"}`
              : ""}{" "}
            will be removed from this record. This action cannot be undone.
          </>
        }
        confirmLabel={`Remove ${noun}`}
        confirmIcon={<DeleteOutlineRoundedIcon />}
        submittingLabel="Removing…"
        isSubmitting={
          pendingRemoval !== null && removingEntryId === pendingRemoval.id
        }
        onCancel={() => setPendingRemoval(null)}
        onConfirm={() => {
          if (pendingRemoval) onRemove(pendingRemoval);
        }}
      />
    </>
  );
};
