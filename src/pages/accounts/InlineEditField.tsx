import { useEffect, useRef, useState, type ReactNode } from "react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { visuallyHidden } from "@mui/utils";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";

import { FieldInput } from "./FieldInput";
import {
  emptyValueFor,
  formatAddressLines,
  formatFieldValue,
  isAddressField,
  isEmptyValue,
  isRelationField,
  toExternalHref,
  type FieldDefinition,
} from "./fields";

/**
 * A single field on the account record: value or `Click to add`, edited in
 * place, as on the contact record — there is no separate edit page for a one-field change.
 *
 * The click target is a real `<button>`, not a click handler on a `<Box>`, so
 * it is reachable and operable from the keyboard (UI_Guidelines §3).
 */

export type InlineEditFieldProps = {
  def: FieldDefinition;
  value: unknown;
  /** Resolved display name for a relation value (owner, pick list). */
  relationLabel?: string;
  onSave: (def: FieldDefinition, value: unknown) => Promise<void>;
  disabled?: boolean;
};

/** URL-ish fields keep a real anchor, so the value stays openable. */
const isLinkField = (def: FieldDefinition) =>
  def.field_key.includes("website") || def.field_key.includes("url");

export const InlineEditField = ({
  def,
  value,
  relationLabel,
  onSave,
  disabled = false,
}: InlineEditFieldProps) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<unknown>(value);
  const [error, setError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Keep the displayed value in step with refetched data while not editing.
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  const empty = isEmptyValue(value, def) || (isRelationField(def) && !relationLabel);
  const multiline = isAddressField(def) || def.field_type === "textarea";
  const href = isLinkField(def) ? toExternalHref(value) : null;

  const open = () => {
    setDraft(isEmptyValue(value, def) ? emptyValueFor(def) : value);
    setError(undefined);
    setEditing(true);
  };

  const cancel = () => {
    setEditing(false);
    setError(undefined);
    setDraft(value);
    triggerRef.current?.focus();
  };

  const save = async () => {
    if (def.is_required && isEmptyValue(draft, def)) {
      setError(`Enter ${def.label.toLowerCase()} — this field is required.`);
      return;
    }
    setSaving(true);
    try {
      await onSave(def, draft);
      setEditing(false);
      setError(undefined);
      triggerRef.current?.focus();
    } catch {
      // The failure itself is announced by the notification provider; stay in
      // edit mode so the entered value is never lost.
      setError("Couldn't save this change. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <FieldRow def={def}>
        <Box
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              cancel();
            }
            if (event.key === "Enter" && !multiline && !event.shiftKey) {
              event.preventDefault();
              void save();
            }
          }}
        >
          <Stack direction="row" spacing={1} alignItems="flex-start">
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <FieldInput
                def={def}
                value={draft}
                size="small"
                autoFocus
                error={error}
                onChange={(next) => {
                  setDraft(next);
                  if (error) setError(undefined);
                }}
              />
            </Box>
            <Stack direction="row" spacing={0.5} sx={{ pt: 0.5 }}>
              <IconButton
                aria-label={`Save ${def.label}`}
                color="primary"
                disabled={saving}
                onClick={() => void save()}
              >
                {saving ? <CircularProgress size={16} /> : <CheckRoundedIcon />}
              </IconButton>
              <IconButton
                aria-label={`Cancel editing ${def.label}`}
                disabled={saving}
                onClick={cancel}
              >
                <CloseRoundedIcon />
              </IconButton>
            </Stack>
          </Stack>
        </Box>
      </FieldRow>
    );
  }

  // A populated URL keeps its anchor and gets a separate edit control, rather
  // than being swallowed by the edit button and losing its destination.
  if (href && !empty) {
    return (
      <FieldRow def={def}>
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ py: 0.75 }}>
          <Link
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            variant="body2"
            underline="hover"
            sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}
          >
            {String(value)}
          </Link>
          <IconButton
            ref={triggerRef}
            size="small"
            aria-label={`Edit ${def.label}`}
            disabled={disabled}
            onClick={open}
          >
            <EditRoundedIcon fontSize="small" />
          </IconButton>
        </Stack>
      </FieldRow>
    );
  }

  return (
    <FieldRow def={def}>
      <ButtonBase
        ref={triggerRef}
        disabled={disabled}
        onClick={open}
        aria-label={`Edit ${def.label}`}
        sx={{
          justifyContent: "flex-start",
          textAlign: "left",
          width: "100%",
          borderRadius: 1,
          px: 1,
          py: 0.75,
          mx: -1,
          "&:hover": { bgcolor: "action.hover" },
        }}
      >
        <FieldValue def={def} value={value} relationLabel={relationLabel} empty={empty} />
      </ButtonBase>
    </FieldRow>
  );
};

/* -------------------------------------------------------------- sub-pieces */

const FieldRow = ({ def, children }: { def: FieldDefinition; children: ReactNode }) => (
  <Box
    sx={{
      display: "grid",
      gridTemplateColumns: { xs: "1fr", sm: "minmax(140px, 200px) 1fr" },
      columnGap: 2,
      rowGap: 0.5,
      alignItems: "start",
      py: 1,
    }}
  >
    <Typography
      variant="body2"
      color="text.secondary"
      component="span"
      sx={{ pt: { sm: 1 } }}
    >
      {def.label}
      {def.is_required ? (
        <>
          <Box component="span" aria-hidden="true" sx={{ ml: 0.25 }}>
            *
          </Box>
          <Box component="span" sx={visuallyHidden}>
            (required)
          </Box>
        </>
      ) : null}
    </Typography>
    <Box sx={{ minWidth: 0 }}>{children}</Box>
  </Box>
);

const FieldValue = ({
  def,
  value,
  relationLabel,
  empty,
}: {
  def: FieldDefinition;
  value: unknown;
  relationLabel?: string;
  empty: boolean;
}) => {
  if (empty) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ fontStyle: "italic" }}>
        Click to add
      </Typography>
    );
  }

  if (isAddressField(def)) {
    return (
      <Box>
        {formatAddressLines(value).map((line) => (
          <Typography key={line} variant="body2">
            {line}
          </Typography>
        ))}
      </Box>
    );
  }

  return (
    <Typography
      variant="body2"
      sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
    >
      {formatFieldValue(value, def, relationLabel)}
    </Typography>
  );
};
