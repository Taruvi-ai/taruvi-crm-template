/**
 * One field on the contact record, edited in place.
 *
 * Inline editing: every field renders as its value or a `Click to add` placeholder,
 * and editing happens right there — there is no separate edit page in the flow.
 */

import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { FieldControl } from "./FieldControl";
import {
  coerceFieldValue,
  emptyValueFor,
  formatFieldValue,
  isEmptyValue,
  isReferenceField,
} from "./fieldValues";
import type { FieldDefinition } from "./types";

export type InlineEditableFieldProps = {
  field: FieldDefinition;
  /**
   * The field's current value, already read from wherever it is stored.
   *
   * This used to be `contact: Contact` with a `readFieldValue()` call inside,
   * which hard-wired the component to the flat contact record. Taking the value
   * directly is what lets a repeatable-group instance reuse it verbatim — an
   * entry value lives in `field_group_entry_values`, not on the contact row, so
   * there is nothing here for `readFieldValue` to read.
   */
  value: unknown;
  /**
   * Pre-resolved labels for the FK system columns, keyed by column name
   * (`account_id`, `owner_id`, `lead_source_id`).
   */
  referenceLabels?: Record<string, string | null>;
  /** Applies the patch. Rejecting leaves the editor open with the message shown. */
  onSave: (value: unknown) => Promise<void>;
  disabled?: boolean;
};

export const InlineEditableField = ({
  field,
  value: stored,
  referenceLabels,
  onSave,
  disabled,
}: InlineEditableFieldProps) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<unknown>(stored);
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editing) setDraft(stored);
  }, [stored, editing]);

  const startEdit = () => {
    if (disabled) return;
    setDraft(isEmptyValue(stored) ? emptyValueFor(field.field_type) : stored);
    setError(undefined);
    setEditing(true);
  };

  const cancel = () => {
    setEditing(false);
    setError(undefined);
    setDraft(stored);
  };

  const commit = async () => {
    const next = coerceFieldValue(field.field_type, draft);

    if (field.is_required && isEmptyValue(next) && field.field_type !== "checkbox") {
      setError(`${field.label} is required — enter a value before saving.`);
      return;
    }

    setSaving(true);
    try {
      await onSave(next);
      setEditing(false);
      setError(undefined);
    } catch (mutationError) {
      setError(
        mutationError instanceof Error
          ? mutationError.message
          : "Could not save this field. Try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  /* --------------------------------------------------------- read-only value */

  let display: string | null;
  if (isReferenceField(field)) {
    const column = field.column_name ?? "";
    display = referenceLabels?.[column] ?? null;
  } else {
    display = formatFieldValue(field.field_type, stored, field.field_key);
    // A false checkbox is genuinely empty on this record, not a "No" to show.
    if (field.field_type === "checkbox" && !stored) display = null;
  }

  const hasValue = display !== null && display !== "";

  return (
    <Box
      ref={rowRef}
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", sm: "minmax(150px, 32%) 1fr" },
        alignItems: "start",
        columnGap: 2,
        rowGap: 0.5,
        py: 0.75,
      }}
    >
      <Typography
        variant="body2"
        component="label"
        id={`field-label-${field.id}`}
        sx={{ color: "text.secondary", pt: editing ? 1 : 0.75 }}
      >
        {field.label}
        {field.is_required ? (
          <>
            <Box component="span" aria-hidden="true" sx={{ color: "error.main", ml: 0.5 }}>
              *
            </Box>
            <Box
              component="span"
              sx={{
                position: "absolute",
                width: 1,
                height: 1,
                overflow: "hidden",
                clip: "rect(0 0 0 0)",
                whiteSpace: "nowrap",
              }}
            >
              (required)
            </Box>
          </>
        ) : null}
      </Typography>

      {editing ? (
        <Stack direction="row" spacing={1} alignItems="flex-start">
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <FieldControl
              field={field}
              value={draft}
              onChange={setDraft}
              onEnter={commit}
              onEscape={cancel}
              error={error}
              autoFocus
              hideLabel
              disabled={saving}
            />
          </Box>
          <IconButton
            aria-label={`Save ${field.label}`}
            color="primary"
            onClick={commit}
            disabled={saving}
          >
            {saving ? <CircularProgress size={18} /> : <CheckRoundedIcon />}
          </IconButton>
          <IconButton
            aria-label={`Cancel editing ${field.label}`}
            onClick={cancel}
            disabled={saving}
          >
            <CloseRoundedIcon />
          </IconButton>
        </Stack>
      ) : (
        <Box>
          <ButtonBase
            onClick={startEdit}
            disabled={disabled}
            aria-label={
              hasValue
                ? `Edit ${field.label}, current value ${display}`
                : `Add ${field.label}`
            }
            sx={{
              width: "100%",
              justifyContent: "flex-start",
              textAlign: "left",
              minHeight: 32,
              px: 1,
              py: 0.5,
              borderRadius: 1,
              "&:hover": { bgcolor: "action.hover" },
            }}
          >
            {field.field_type === "checkbox" && stored ? (
              <Chip size="small" color="success" label="YES" />
            ) : (
              <Typography
                variant="body2"
                sx={{
                  color: hasValue ? "text.primary" : "text.secondary",
                  wordBreak: "break-word",
                }}
              >
                {hasValue ? display : "Click to add"}
              </Typography>
            )}
          </ButtonBase>
          {error ? (
            <Typography variant="caption" color="error" role="alert" sx={{ px: 1 }}>
              {error}
            </Typography>
          ) : null}
        </Box>
      )}
    </Box>
  );
};
