import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";

import { ConfirmDialog } from "./ConfirmDialog";
import type { FieldGroup, FieldModule } from "./types";
import {
  ITEM_LABEL_MAX_LENGTH,
  SYSTEM_REPEATABLE_REASON,
  moduleLabel,
  moduleNoun,
  singularise,
  toFieldKey,
} from "./types";

export type GroupFormValues = {
  name: string;
  is_repeatable: boolean;
  /** Required when `is_repeatable`; kept (not cleared) when the flag goes off. */
  item_label: string | null;
};

export type GroupFormDialogProps = {
  open: boolean;
  mode: "create" | "edit";
  module: FieldModule;
  group?: FieldGroup | null;
  /** Existing group names in this module, lower-cased, excluding the one being edited. */
  existingNames: ReadonlySet<string>;
  /**
   * Labels of the `source=system` fields currently sitting in this group.
   *
   * Non-empty blocks the repeatable toggle outright. The caller has
   * the bucketed field list already, so computing this costs nothing.
   */
  systemFieldLabels?: readonly string[];
  /**
   * Live `field_group_entries` count for this group; `undefined` when not known.
   * Only queried while the dialog is open on an already-repeatable group.
   */
  entryCount?: number;
  /** True while that count is in flight — the toggle stays disabled until it lands. */
  entryCountLoading?: boolean;
  onClose: () => void;
  onSubmit: (values: GroupFormValues) => Promise<void>;
};

export const GroupFormDialog = ({
  open,
  mode,
  module,
  group,
  existingNames,
  systemFieldLabels = [],
  entryCount,
  entryCountLoading = false,
  onClose,
  onSubmit,
}: GroupFormDialogProps) => {
  const isEdit = mode === "edit";
  const [name, setName] = useState("");
  const [isRepeatable, setIsRepeatable] = useState(false);
  const [itemLabel, setItemLabel] = useState("");
  /** Once the user types their own singular, the name no longer overwrites it. */
  const [itemLabelEdited, setItemLabelEdited] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmUnmark, setConfirmUnmark] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(group?.name ?? "");
    setIsRepeatable(group?.is_repeatable ?? false);
    setItemLabel(group?.item_label ?? "");
    // An existing label is the user's, not a suggestion — don't let a rename
    // silently rewrite the noun every card on every record is titled with.
    setItemLabelEdited(Boolean(group?.item_label));
    setTouched({});
    setSubmitting(false);
    setFormError(null);
    setConfirmUnmark(false);
  }, [open, group]);

  const trimmed = name.trim();

  // Derived rather than synced through an effect: the suggestion tracks the name
  // until the moment the user overrides it, and there is no render where the two
  // disagree.
  const effectiveItemLabel = itemLabelEdited
    ? itemLabel
    : singularise(trimmed).slice(0, ITEM_LABEL_MAX_LENGTH);
  const trimmedItemLabel = effectiveItemLabel.trim();

  const hasSystemFields = systemFieldLabels.length > 0;
  const wasRepeatable = Boolean(group?.is_repeatable);
  const savedEntries = entryCount ?? 0;

  const nameError = (() => {
    if (!trimmed) return "Enter a group name.";
    if (trimmed.length > 150) return "Keep the name to 150 characters or fewer.";
    if (existingNames.has(trimmed.toLowerCase()))
      return `${moduleLabel(module)} already has a group called “${trimmed}”.`;
    return null;
  })();

  const itemLabelError = (() => {
    if (!isRepeatable) return null;
    if (!trimmedItemLabel)
      return "Enter the name for one item — it's used on every card and button.";
    if (trimmedItemLabel.length > ITEM_LABEL_MAX_LENGTH)
      return `Keep it to ${ITEM_LABEL_MAX_LENGTH} characters or fewer.`;
    if (!toFieldKey(trimmedItemLabel))
      return "Use at least one letter or number — new field keys are prefixed with this.";
    return null;
  })();

  const hasErrors = Boolean(nameError || itemLabelError);

  /**
   * Why the toggle can be dead, in priority order. Rendered as `FormHelperText`
   * rather than left implicit — UI_Guidelines §4.3: a disabled control has to say
   * what's missing.
   */
  const toggleDisabledReason = (() => {
    if (hasSystemFields) {
      const named = systemFieldLabels.slice(0, 3).join(", ");
      const rest = systemFieldLabels.length - 3;
      return `${SYSTEM_REPEATABLE_REASON} This group holds ${named}${rest > 0 ? ` and ${rest} more` : ""} — move ${systemFieldLabels.length === 1 ? "it" : "them"} out first.`;
    }
    if (entryCountLoading) return "Checking how many entries are already saved…";
    return null;
  })();

  const toggleDisabled = submitting || Boolean(toggleDisabledReason);

  const toggleHelperText =
    toggleDisabledReason ??
    (isRepeatable
      ? `Every ${moduleNoun(module)} record gets an “Add ${trimmedItemLabel || "item"}” button and one card per ${(trimmedItemLabel || "item").toLowerCase()}.`
      : `Leave this off for a plain section of fields that each appear once on a ${moduleNoun(module)} record.`);

  const applyToggle = (next: boolean) => {
    setIsRepeatable(next);
    if (next && !itemLabelEdited) {
      // Materialise the suggestion so the required field isn't blank-looking.
      setItemLabel(singularise(trimmed).slice(0, ITEM_LABEL_MAX_LENGTH));
    }
  };

  const handleToggle = (next: boolean) => {
    // Turning it *off* on a group that already holds entries is the one flip with
    // a consequence worth naming. It is reversible and deletes nothing, so it is
    // confirmed the way "hide field" is, not the way "delete" is.
    if (!next && wasRepeatable && savedEntries > 0) {
      setConfirmUnmark(true);
      return;
    }
    applyToggle(next);
  };

  const handleSubmit = async () => {
    setTouched({ name: true, itemLabel: true });
    setFormError(null);
    if (hasErrors) return;
    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmed,
        is_repeatable: isRepeatable,
        // Kept on un-mark: it is what makes re-enabling restore the same noun,
        // and it is how a turned-off group with orphaned entries stays
        // identifiable rather than looking like it was never repeatable.
        item_label: isRepeatable ? trimmedItemLabel : group?.item_label ?? null,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Something went wrong. Try again.",
      );
      setSubmitting(false);
      return;
    }
    setSubmitting(false);
  };

  const keyPrefix = toFieldKey(trimmedItemLabel);

  return (
    <>
      <Dialog
        open={open}
        onClose={submitting ? undefined : onClose}
        maxWidth="sm"
        fullWidth
        aria-labelledby="group-form-title"
      >
        <DialogTitle id="group-form-title">
          {isEdit ? "Edit group" : "Add group"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 0.5 }}>
            {formError ? (
              <Alert severity="error" role="alert">
                {formError}
              </Alert>
            ) : null}
            <TextField
              label="Group name"
              required
              fullWidth
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSubmit();
              }}
              error={Boolean(touched.name && nameError)}
              helperText={
                touched.name && nameError
                  ? nameError
                  : `Section heading on every ${moduleNoun(module)} record.`
              }
              placeholder="e.g. Billing Details"
              slotProps={{
                inputLabel: { shrink: true },
                formHelperText:
                  touched.name && nameError ? { role: "alert" } : undefined,
              }}
            />

            <Stack spacing={0.5}>
              <FormControlLabel
                control={
                  <Switch
                    checked={isRepeatable}
                    disabled={toggleDisabled}
                    onChange={(e) => handleToggle(e.target.checked)}
                  />
                }
                label={`Records can hold more than one — a ${moduleNoun(module)} can have several of these`}
              />
              <FormHelperText
                error={hasSystemFields}
                sx={{ ml: 6 }}
                id="group-repeatable-helper"
              >
                {toggleHelperText}
              </FormHelperText>
            </Stack>

            {isRepeatable ? (
              <TextField
                label="Name for one item"
                required
                fullWidth
                value={effectiveItemLabel}
                onChange={(e) => {
                  setItemLabelEdited(true);
                  setItemLabel(e.target.value);
                }}
                onBlur={() => setTouched((t) => ({ ...t, itemLabel: true }))}
                error={Boolean(touched.itemLabel && itemLabelError)}
                helperText={
                  touched.itemLabel && itemLabelError
                    ? itemLabelError
                    : `Singular. Used everywhere one instance is named — “Add ${trimmedItemLabel || "Location"}”, “${trimmedItemLabel || "Location"} 2”${keyPrefix ? ` — and new fields in this group get a “${keyPrefix}_” key prefix so they can't clash with another group.` : "."}`
                }
                placeholder="e.g. Location"
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { maxLength: ITEM_LABEL_MAX_LENGTH },
                  formHelperText:
                    touched.itemLabel && itemLabelError
                      ? { role: "alert" }
                      : undefined,
                }}
              />
            ) : null}

            {isEdit && wasRepeatable && !isRepeatable ? (
              <Alert severity="info">
                Saving turns off multiple entries.{" "}
                {savedEntries > 0
                  ? `The ${savedEntries} saved ${savedEntries === 1 ? "entry" : "entries"} stay in the database and come back if you turn it on again — nothing is deleted.`
                  : "Nothing is saved against this group yet, so nothing changes on your records."}
              </Alert>
            ) : null}

            {isEdit && !wasRepeatable && isRepeatable ? (
              <Alert severity="info">
                Existing values for these fields were saved once per{" "}
                {moduleNoun(module)} record and aren&apos;t moved into entries.
                Turn this on before the group is in use where you can.
              </Alert>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            startIcon={
              submitting ? (
                <CircularProgress size={16} color="inherit" />
              ) : undefined
            }
          >
            {submitting
              ? isEdit
                ? "Saving…"
                : "Adding…"
              : isEdit
                ? "Save changes"
                : "Add group"}
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirmUnmark}
        title={`Stop ${group?.name ?? "this group"} holding more than one?`}
        confirmLabel="Turn off multiple entries"
        // Reversible — the entries survive and reappear if it's turned back on —
        // so it does not take the `error` treatment reserved for data loss.
        confirmColor="primary"
        onCancel={() => setConfirmUnmark(false)}
        onConfirm={() => {
          setConfirmUnmark(false);
          applyToggle(false);
        }}
      >
        <DialogContentText>
          {savedEntries} saved{" "}
          {savedEntries === 1
            ? `${(group?.item_label ?? "entry").toLowerCase()} entry`
            : "entries"}{" "}
          across your {moduleNoun(module)} records will stop showing once you
          save. <strong>Nothing is deleted</strong> — the values stay in the
          database and reappear if you turn this back on.
        </DialogContentText>
      </ConfirmDialog>
    </>
  );
};
