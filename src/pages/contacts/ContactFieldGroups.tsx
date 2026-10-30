/**
 * The "About" panel of the contact record.
 *
 * Fields come from `field_definitions` (module = `contact`) grouped by
 * `field_groups`, both ordered by `position ASC` — never a hardcoded list.
 * Groups are collapsible and a **Hide empty fields** toggle sits above them,
 * because ~109 contact fields are seeded and most are empty on any one record.
 *
 * ## Two kinds of group
 *
 * A **flat** group's values live on the `contacts` row — a real column or a
 * `custom_fields` key — and render as `InlineEditableField` rows.
 *
 * A **repeatable** group (`field_groups.is_repeatable`)
 * defines the *shape of one instance*; the record holds 0..n of them in
 * `field_group_entries` / `field_group_entry_values`. Those render as a stack of
 * `EntryCard`s inside the same accordion.
 *
 * ## The query budget
 *
 * `useFieldGroupEntries` is called **exactly once, here, at panel level** — it
 * resolves every repeatable group's instances in two parallel queries and hands
 * each section its already-bucketed slice. Moving that call down into
 * `RepeatableGroupSection` is the N+1 bug: it compiles, it renders, and it
 * quietly fires two requests per group per record.
 *
 * ## What never blocks
 *
 * The flat groups paint as soon as the field layout arrives; the entry queries
 * are awaited *inside* each repeatable accordion, not around the whole panel.
 * The same holds for failure — a broken entry query shows an inline `Alert` in
 * its own accordion rather than blanking every group on the record.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useOne, useUpdate } from "@refinedev/core";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { useLookup } from "../../hooks/useLookup";
import { useTeamMemberDirectory } from "../../hooks/useTeamMembers";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { RepeatableGroupSection } from "../../components/field-entries";
import { useFieldEntryMutations } from "../../hooks/useFieldEntryMutations";
import {
  useFieldGroupEntries,
  type EntryFieldDefinition,
} from "../../hooks/useFieldGroupEntries";
import { entrySummary, type ResolvedEntry } from "../../utils/fieldEntries";
import { EmptyState } from "./EmptyState";
import { InlineEditableField } from "./InlineEditableField";
import {
  buildFieldPatch,
  formatFieldValue,
  isEmptyValue,
  readFieldValue,
} from "./fieldValues";
import { contactErrorMessage } from "./errors";
import type {
  Contact,
  FieldDefinition,
  ResolvedFieldGroup,
} from "./types";
import { useContactFields } from "./useContactFields";

const HIDE_EMPTY_STORAGE_KEY = "crm.contacts.hideEmptyFields";

const readHideEmptyPreference = (): boolean => {
  if (typeof window === "undefined") return true;
  const stored = window.localStorage.getItem(HIDE_EMPTY_STORAGE_KEY);
  return stored === null ? true : stored === "true";
};

/**
 * Names for the FK system columns, resolved once for the whole panel and keyed
 * by column name.
 *
 * - `account_id` — one `useOne` on the contact's account. Display enrichment
 *   only, so it never raises a toast (`errorNotification: false`): when it
 *   fails the row degrades to "Click to add", which is a complete answer on
 *   its own, and a red toast on page load would report it as the user's
 *   problem.
 * - `owner_id` — a team member (docs/spec.md §E.1), labelled from the
 *   shared team-member directory.
 * - `lead_source_id` — the user-managed `lead_sources` pick list (§E.2).
 *
 * The directories are single cached queries shared with the pickers, so this
 * costs nothing extra once the page is open.
 */
const useReferenceLabels = (contact: Contact | undefined) => {
  const rawAccountId = contact?.account_id;
  const accountId =
    typeof rawAccountId === "string" ? rawAccountId : (rawAccountId?.id ?? null);

  const accountQuery = useOne<{ id: string; name: string | null }>({
    resource: "accounts",
    id: accountId ?? "",
    queryOptions: { enabled: Boolean(accountId) },
    errorNotification: false,
  });

  const { labelFor: ownerLabelFor } = useTeamMemberDirectory();
  const { labelFor: leadSourceLabelFor } = useLookup("lead_sources");

  const ownerId = contact?.owner_id ?? null;
  const leadSourceId = contact?.lead_source_id ?? null;

  return useMemo<Record<string, string | null>>(
    () => ({
      account_id: accountQuery.result?.name ?? null,
      owner_id: ownerLabelFor(ownerId) || null,
      lead_source_id: leadSourceLabelFor(leadSourceId) || null,
    }),
    [accountQuery.result, ownerLabelFor, ownerId, leadSourceLabelFor, leadSourceId],
  );
};

const countFilled = (group: ResolvedFieldGroup, contact: Contact) =>
  group.fields.filter((field) => !isEmptyValue(readFieldValue(contact, field)))
    .length;

/**
 * `item_label` is what makes the affordances read "Add location" and "Location 2"
 * rather than "Add Locations" and "Locations 2". It is nullable, and naive
 * singularisation would turn "Addresses" into "Addresse", so the fallback is the
 * group's own name rather than a guess.
 */
const itemLabelFor = (group: ResolvedFieldGroup) =>
  group.group?.item_label?.trim() || group.group?.name || "Item";

const NO_ENTRIES: ResolvedEntry[] = [];

export type ContactFieldGroupsProps = {
  contact: Contact;
};

export const ContactFieldGroups = ({ contact }: ContactFieldGroupsProps) => {
  const {
    groups,
    flatGroups,
    repeatableGroups,
    flatFields,
    isLoading,
    isError,
    refetch,
  } = useContactFields();
  const referenceLabels = useReferenceLabels(contact);
  const { mutateAsync } = useUpdate<Contact>();

  const [hideEmpty, setHideEmpty] = useState(readHideEmptyPreference);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [newEntryId, setNewEntryId] = useState<string | null>(null);

  useEffect(() => {
    window.localStorage.setItem(HIDE_EMPTY_STORAGE_KEY, String(hideEmpty));
  }, [hideEmpty]);

  /* ------------------------------------------------- repeatable-group reads */

  // Memoised so the read hook's resolve doesn't re-run on every unrelated
  // re-render of the panel — both are documented as caller-memoised inputs.
  const repeatableGroupIds = useMemo(
    () =>
      repeatableGroups
        .map((entry) => entry.group?.id)
        .filter((id): id is string => Boolean(id)),
    [repeatableGroups],
  );

  const entryDefinitionsById = useMemo(() => {
    const map = new Map<string, FieldDefinition>();
    for (const group of repeatableGroups) {
      for (const field of group.fields) map.set(field.id, field);
    }
    return map as ReadonlyMap<string, EntryFieldDefinition>;
  }, [repeatableGroups]);

  // ONE call, covering every repeatable group on the record. Never per group.
  const {
    entriesByGroup,
    isLoading: entriesLoading,
    isError: entriesError,
    refetch: refetchEntries,
  } = useFieldGroupEntries({
    module: "contact",
    parentId: contact.id,
    repeatableGroupIds,
    definitionsById: entryDefinitionsById,
  });

  const {
    addEntry,
    saveValue,
    deleteEntry,
    reorderEntries,
    addingGroupId,
    deletingEntryId,
    reorderingGroupId,
  } = useFieldEntryMutations({
    module: "contact",
    parentId: contact.id,
    onChanged: refetchEntries,
  });

  /* --------------------------------------------------------------- handlers */

  const saveField = async (
    field: Parameters<typeof buildFieldPatch>[1],
    value: unknown,
  ) => {
    await mutateAsync({
      resource: "contacts",
      id: contact.id,
      values: withUpdatedAt(buildFieldPatch(contact, field, value)),
      successNotification: () => ({
        message: `${field.label} updated`,
        type: "success",
      }),
      errorNotification: (error) => ({
        message: contactErrorMessage(
          error,
          `Could not update ${field.label}. Try again.`,
        ),
        type: "error",
      }),
    });
  };

  const handleAdd = useCallback(
    async (group: ResolvedFieldGroup, entries: readonly ResolvedEntry[]) => {
      const groupId = group.group?.id;
      if (!groupId) return;
      const created = await addEntry({
        fieldGroupId: groupId,
        position: entries.length,
        itemLabel: itemLabelFor(group),
      });
      // Drives the scroll-into-view + focus in `EntryCard`. A new instance is
      // empty by definition, so without this it paints as a blank card — often
      // below the fold — and reads as a broken button.
      if (created) setNewEntryId(created);
    },
    [addEntry],
  );

  const handleMove = useCallback(
    (
      group: ResolvedFieldGroup,
      entries: readonly ResolvedEntry[],
      entry: ResolvedEntry,
      delta: -1 | 1,
    ) => {
      const index = entries.findIndex((row) => row.id === entry.id);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= entries.length) return;

      const ordered = [...entries];
      ordered[index] = entries[target];
      ordered[target] = entries[index];

      void reorderEntries({ ordered, itemLabel: itemLabelFor(group) });
    },
    [reorderEntries],
  );

  const handleRemove = useCallback(
    (group: ResolvedFieldGroup, entry: ResolvedEntry) => {
      if (newEntryId === entry.id) setNewEntryId(null);
      void deleteEntry({ entry, itemLabel: itemLabelFor(group) });
    },
    [deleteEntry, newEntryId],
  );

  /* ----------------------------------------------------------------- states */

  if (isLoading) {
    return (
      <Box aria-busy="true">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} variant="rounded" height={64} sx={{ mb: 1.5 }} />
        ))}
      </Box>
    );
  }

  if (isError) {
    return (
      <EmptyState
        variant="error"
        heading="Unable to load the field layout"
        body="The contact field layout couldn't be fetched."
        action={
          <Button variant="contained" onClick={() => refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  if (groups.length === 0) {
    return (
      <EmptyState
        variant="no-data"
        heading="No contact fields are set up yet"
        body="An admin configures which fields appear here under Manage Fields."
      />
    );
  }

  const groupKey = (group: ResolvedFieldGroup, index: number) =>
    group.group?.id ?? `ungrouped-${index}`;

  const isExpanded = (key: string, index: number) =>
    expanded[key] ?? index === 0;

  /*
   * Flat fields only. Counting entry values here would make the headline wait on
   * the two entry queries, and the denominator would stop describing one record
   * (an instance's fields are per-instance, not per-contact), so the number
   * stays about the fields that live on the contact row.
   */
  const totalFilled = flatGroups.reduce(
    (sum, group) => sum + countFilled(group, contact),
    0,
  );

  return (
    <Box>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ mb: 1 }}
      >
        <Typography variant="body2" color="text.secondary">
          {totalFilled} of {flatFields.length} fields have a value
        </Typography>
        <FormControlLabel
          control={
            <Switch
              checked={hideEmpty}
              onChange={(event) => setHideEmpty(event.target.checked)}
            />
          }
          label="Hide empty fields"
        />
      </Stack>

      {groups.map((group, index) => {
        const key = groupKey(group, index);
        const repeatable = Boolean(group.group?.is_repeatable);
        const entries = repeatable
          ? (entriesByGroup.get(group.group?.id ?? "") ?? NO_ENTRIES)
          : NO_ENTRIES;
        const itemLabel = itemLabelFor(group);
        const groupName = group.group?.name ?? "Ungrouped fields";

        const visibleFields = hideEmpty
          ? group.fields.filter(
              (field) => !isEmptyValue(readFieldValue(contact, field)),
            )
          : group.fields;
        const filled = countFilled(group, contact);

        return (
          <Accordion
            key={key}
            expanded={isExpanded(key, index)}
            onChange={(_event, open) =>
              setExpanded((prev) => ({ ...prev, [key]: open }))
            }
          >
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
              <Typography variant="subtitle2" component="h3">
                {groupName}
              </Typography>
              {repeatable ? (
                /*
                 * "(3 of 6)" is meaningless for a repeatable group — there is no
                 * fixed denominator, and the fields belong to an instance rather
                 * than to the record. The instance count is the useful number,
                 * so it replaces the ratio instead of sitting beside it.
                 */
                entriesLoading || entriesError ? null : (
                  <Chip
                    size="small"
                    sx={{ ml: 1 }}
                    label={`${entries.length} ${
                      entries.length === 1
                        ? itemLabel.toLowerCase()
                        : groupName.toLowerCase()
                    }`}
                  />
                )
              ) : (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ ml: 1 }}
                >
                  ({filled} of {group.fields.length})
                </Typography>
              )}
            </AccordionSummary>
            <AccordionDetails>
              {repeatable ? (
                <RepeatableGroupSection
                  groupName={groupName}
                  itemLabel={itemLabel}
                  entries={entries}
                  isLoading={entriesLoading}
                  isError={entriesError}
                  onRetry={refetchEntries}
                  onAdd={() => void handleAdd(group, entries)}
                  isAdding={addingGroupId === group.group?.id}
                  maxEntries={group.group?.max_entries ?? null}
                  onMove={(entry, delta) =>
                    handleMove(group, entries, entry, delta)
                  }
                  isReordering={reorderingGroupId === group.group?.id}
                  onRemove={(entry) => handleRemove(group, entry)}
                  removingEntryId={deletingEntryId}
                  newEntryId={newEntryId}
                  summaryFor={(entry) =>
                    entrySummary(
                      entry,
                      group.fields.map((field) => field.id),
                      (fieldId, value) => {
                        const definition = entryDefinitionsById.get(fieldId);
                        return definition
                          ? formatFieldValue(
                              definition.field_type,
                              value,
                              definition.field_key,
                            )
                          : null;
                      },
                    )
                  }
                  valueCountFor={(entry) =>
                    group.fields.filter(
                      (field) => !isEmptyValue(entry.values[field.id]),
                    ).length
                  }
                  renderEntryBody={(entry, { isNew }) => {
                    /*
                     * Hide-empty filters *fields within* an instance. It never
                     * hides an instance and never hides the group: the user
                     * created the instance, so it vanishing reads as data loss,
                     * and the group is where the Add button lives.
                     *
                     * A just-added instance renders every field regardless —
                     * all of them are empty, so filtering would leave the new
                     * card blank.
                     */
                    const rows =
                      hideEmpty && !isNew
                        ? group.fields.filter(
                            (field) => !isEmptyValue(entry.values[field.id]),
                          )
                        : group.fields;

                    if (rows.length === 0) {
                      return (
                        <Typography variant="body2" color="text.secondary">
                          This {itemLabel.toLowerCase()} has no values yet. Turn
                          off &ldquo;Hide empty fields&rdquo; to fill one in.
                        </Typography>
                      );
                    }

                    return rows.map((field, fieldIndex) => (
                      <Box key={field.id}>
                        {fieldIndex > 0 ? <Divider /> : null}
                        <InlineEditableField
                          field={field}
                          value={entry.values[field.id]}
                          onSave={(value) =>
                            saveValue({ entry, definition: field, raw: value })
                          }
                        />
                      </Box>
                    ));
                  }}
                />
              ) : visibleFields.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Every field in this group is empty. Turn off &ldquo;Hide empty
                  fields&rdquo; to fill one in.
                </Typography>
              ) : (
                visibleFields.map((field, fieldIndex) => (
                  <Box key={field.id}>
                    {fieldIndex > 0 ? <Divider /> : null}
                    <InlineEditableField
                      field={field}
                      value={readFieldValue(contact, field)}
                      referenceLabels={referenceLabels}
                      onSave={(value) => saveField(field, value)}
                    />
                  </Box>
                ))
              )}
            </AccordionDetails>
          </Accordion>
        );
      })}
    </Box>
  );
};
