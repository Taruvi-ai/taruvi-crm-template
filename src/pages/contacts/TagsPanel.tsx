/**
 * Tags side panel on the contact record.
 *
 * `contact_tags` is a true join with FKs both sides and a unique constraint on
 * `(contact_id, tag_id)` — so the picker hides tags already applied
 * rather than letting the write 409.
 */

import { useMemo, useState } from "react";
import { useCreate, useDelete, useList } from "@refinedev/core";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import { ConfirmDialog } from "./ConfirmDialog";
import { RailPanel } from "./RailPanel";
import { tagVariant } from "./tagVariant";
import { useDebouncedValue } from "./useDebouncedValue";
import { refId, type ContactTag, type Tag } from "./types";

export type TagsPanelProps = {
  contactId: string;
};

export const TagsPanel = ({ contactId }: TagsPanelProps) => {
  const [input, setInput] = useState("");
  const search = useDebouncedValue(input);
  const [pendingRemoval, setPendingRemoval] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const appliedFilters = useMemo(
    () => [
      { field: "contact_id", operator: "eq" as const, value: contactId },
    ],
    [contactId],
  );

  const applied = useList<ContactTag>({
    resource: "contact_tags",
    filters: appliedFilters,
    pagination: useMemo(() => ({ currentPage: 1, pageSize: 100 }) as const, []),
    meta: useMemo(() => ({ populate: ["tag_id"] }), []),
  });

  const optionFilters = useMemo(
    () => [
      { field: "is_active", operator: "eq" as const, value: true },
      ...(search.trim()
        ? [{ field: "search", operator: "eq" as const, value: search.trim() }]
        : []),
    ],
    [search],
  );

  const options = useList<Tag>({
    resource: "tags",
    filters: optionFilters,
    sorters: useMemo(() => [{ field: "name", order: "asc" as const }], []),
    pagination: useMemo(() => ({ currentPage: 1, pageSize: 10 }) as const, []),
  });

  const { mutate: createTagLink, mutation: createMutation } = useCreate();
  const { mutate: deleteTagLink, mutation: deleteMutation } = useDelete();

  const appliedRows = applied.result?.data ?? [];
  const appliedTagIds = new Set(
    appliedRows.map((row) => refId(row.tag_id)).filter(Boolean) as string[],
  );

  const selectable = (options.result?.data ?? []).filter(
    (tag) => !appliedTagIds.has(tag.id),
  );

  const addTag = (tag: Tag | null) => {
    if (!tag) return;
    createTagLink(
      {
        resource: "contact_tags",
        values: { contact_id: contactId, tag_id: tag.id },
        successNotification: () => ({
          message: `Tag “${tag.name}” added`,
          type: "success",
        }),
        errorNotification: () => ({
          message: `Could not add the tag “${tag.name}”. Try again.`,
          type: "error",
        }),
      },
      { onSuccess: () => void applied.query.refetch() },
    );
    setInput("");
  };

  const confirmRemoval = () => {
    if (!pendingRemoval) return;
    deleteTagLink(
      {
        resource: "contact_tags",
        id: pendingRemoval.id,
        successNotification: () => ({
          message: `Tag “${pendingRemoval.name}” removed`,
          type: "success",
        }),
        errorNotification: () => ({
          message: `Could not remove the tag “${pendingRemoval.name}”. Try again.`,
          type: "error",
        }),
      },
      {
        onSuccess: () => {
          setPendingRemoval(null);
          void applied.query.refetch();
        },
      },
    );
  };

  return (
    <RailPanel title={`Tags (${appliedRows.length})`}>
      {applied.query.isLoading ? (
        <Box aria-busy="true">
          <Skeleton variant="rounded" height={32} />
        </Box>
      ) : (
        <Stack spacing={1.5}>
          {appliedRows.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No tags on this contact yet.
            </Typography>
          ) : (
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
              {appliedRows.map((row) => {
                const tag = typeof row.tag_id === "object" ? row.tag_id : null;
                const name = tag?.name ?? "Unknown tag";
                return (
                  <Chip
                    key={row.id}
                    variant={tagVariant(name)}
                    label={name}
                    onDelete={() => setPendingRemoval({ id: row.id, name })}
                    deleteIcon={
                      <CloseRoundedIcon aria-label={`Remove tag ${name}`} />
                    }
                  />
                );
              })}
            </Stack>
          )}

          <Autocomplete
            size="small"
            options={selectable}
            value={null}
            loading={options.query.isFetching}
            disabled={createMutation.isPending}
            getOptionLabel={(option) => option.name}
            isOptionEqualToValue={(option, current) => option.id === current.id}
            // Controlled: left uncontrolled, MUI resets the text during render
            // and this setState fires mid-render (React "Cannot update a component" warning).
            inputValue={input}
            onInputChange={(_event, next) => setInput(next)}
            onChange={(_event, next) => addTag(next)}
            filterOptions={(items) => items}
            noOptionsText={
              search ? "No tags match that search" : "No more tags available"
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label="Add a tag"
                placeholder="e.g. VIP"
                slotProps={{ inputLabel: { shrink: true } }}
              />
            )}
          />
        </Stack>
      )}

      <ConfirmDialog
        open={Boolean(pendingRemoval)}
        title="Remove this tag?"
        body={
          <>
            Remove <strong>“{pendingRemoval?.name}”</strong> from this contact?
            The tag itself is kept for other contacts. This action cannot be
            undone.
          </>
        }
        confirmLabel="Remove tag"
        submittingLabel="Removing…"
        confirmIcon={<DeleteRoundedIcon />}
        isSubmitting={deleteMutation.isPending}
        onCancel={() => setPendingRemoval(null)}
        onConfirm={confirmRemoval}
      />

      {options.query.isError ? (
        <Button
          size="small"
          variant="text"
          sx={{ mt: 1 }}
          onClick={() => options.query.refetch()}
        >
          Retry loading tags
        </Button>
      ) : null}
    </RailPanel>
  );
};
