/**
 * The optional "related record" picker on the task drawer.
 *
 * A task may hang off a contact, an account or a deal — or off nothing at all
 * What it may **not** be is half-linked: the
 * record-link rule rejects `record_type` without
 * `record_id`, and vice versa, with a 400 rather than a silent write
 * So this control treats the pair as one value: choosing a type
 * without then choosing a record is a validation error the drawer blocks on,
 * and clearing the type clears the record with it.
 */

import type { BaseRecord } from "@refinedev/core";
import Box from "@mui/material/Box";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";

import { RecordAutocomplete } from "../deals/components/RecordAutocomplete";
import {
  RELATED_TYPES,
  RELATED_TYPE_LABEL,
  RELATED_TYPE_RESOURCE,
  type RelatedRecordType,
} from "./types";

type ContactRow = {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
};
type AccountRow = { id: string; name?: string | null };
type DealRow = { id: string; title?: string | null };

/**
 * One label reader per record type, widened to `BaseRecord` so the generic
 * `RecordAutocomplete` can take it whichever type is selected.
 */
const optionLabelFor =
  (type: RelatedRecordType) =>
  (row: BaseRecord): string => {
    if (type === "contact") {
      const contact = row as ContactRow;
      return (
        [contact.first_name, contact.last_name]
          .map((part) => (part ?? "").trim())
          .filter(Boolean)
          .join(" ") ||
        contact.email ||
        "Untitled contact"
      );
    }
    if (type === "account") {
      return ((row as AccountRow).name ?? "").trim() || "Untitled account";
    }
    return ((row as DealRow).title ?? "").trim() || "Untitled deal";
  };

export type RelatedRecordFieldProps = {
  recordType: RelatedRecordType | null;
  recordId: string | null;
  onChange: (next: {
    recordType: RelatedRecordType | null;
    recordId: string | null;
  }) => void;
  /** Shown on the record picker when a type is chosen but no record is. */
  error?: string;
  onBlur?: () => void;
};

export const RelatedRecordField = ({
  recordType,
  recordId,
  onChange,
  error,
  onBlur,
}: RelatedRecordFieldProps) => (
  <Box
    sx={{
      display: "grid",
      gridTemplateColumns: { xs: "1fr", sm: "160px 1fr" },
      gap: 2,
      alignItems: "start",
    }}
  >
    <TextField
      select
      size="small"
      fullWidth
      label="Related to (Optional)"
      value={recordType ?? ""}
      onChange={(event) => {
        const next = (event.target.value || null) as RelatedRecordType | null;
        // Changing or clearing the type always drops the record — a record id
        // from the previous type would be unresolvable, and half a pair is a
        // 400.
        onChange({ recordType: next, recordId: null });
      }}
      slotProps={{ inputLabel: { shrink: true } }}
    >
      <MenuItem value="">Nothing — standalone task</MenuItem>
      {RELATED_TYPES.map((type) => (
        <MenuItem key={type} value={type}>
          {RELATED_TYPE_LABEL[type]}
        </MenuItem>
      ))}
    </TextField>

    {recordType ? (
      <RecordAutocomplete
        id="task-related-record"
        resource={RELATED_TYPE_RESOURCE[recordType]}
        label={RELATED_TYPE_LABEL[recordType]}
        value={recordId}
        onChange={(id) => onChange({ recordType, recordId: id })}
        getOptionLabel={optionLabelFor(recordType)}
        required
        error={Boolean(error)}
        helperText={
          error ?? `Which ${RELATED_TYPE_LABEL[recordType].toLowerCase()} this task is about.`
        }
        onBlur={onBlur}
      />
    ) : null}
  </Box>
);
