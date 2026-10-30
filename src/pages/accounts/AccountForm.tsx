import { memo } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import { FieldInput } from "./FieldInput";
import { isAddressField, type FieldDefinition, type FieldGroupWithFields } from "./fields";

/**
 * The account create/edit body.
 *
 * Rendered from `field_groups` + `field_definitions` exactly like the record
 * page, so the two never drift: a field added or hidden by an admin shows
 * up (or disappears) in both without a code change.
 *
 * Section headings are `h2` — a form page's only other heading is its `h1`, so
 * anything deeper skips a level (UI_Guidelines §4.3).
 */

export type AccountFormProps = {
  groups: FieldGroupWithFields[];
  values: Record<string, unknown>;
  errors: Record<string, string>;
  /** Ids of fields whose error should be shown (blurred, or submit attempted). */
  showErrorFor: Set<string> | "all";
  onChange: (def: FieldDefinition, value: unknown) => void;
  onBlur: (def: FieldDefinition) => void;
  /** Rendered above the fields after a failed submit. */
  submitError?: string | null;
};

export const ACCOUNT_FIELD_DOM_ID = (defId: string) => `account-field-${defId}`;

/**
 * One field's row, memoised.
 *
 * Every value lives in one `values` map on the page, so without this boundary a
 * single keystroke re-rendered every control on the form (the address block
 * alone is six inputs) before the character appeared. The memo holds because
 * `def` comes from the memoised field layout, `value` / `error` are per-field,
 * and `onChange` / `onBlur` are the stable `useCallback`s from
 * `useAccountFormState`.
 */
const AccountFieldRow = memo(
  ({
    def,
    value,
    error,
    onChange,
    onBlur,
  }: {
    def: FieldDefinition;
    value: unknown;
    error: string | undefined;
    onChange: (def: FieldDefinition, value: unknown) => void;
    onBlur: (def: FieldDefinition) => void;
  }) => (
    <Box
      id={ACCOUNT_FIELD_DOM_ID(def.id)}
      // The address block is a fieldset of six inputs; everything else is a
      // single control.
      sx={isAddressField(def) ? { pt: 1 } : undefined}
    >
      <FieldInput
        def={def}
        value={value}
        error={error}
        onChange={(next) => onChange(def, next)}
        onBlur={() => onBlur(def)}
      />
    </Box>
  ),
);
AccountFieldRow.displayName = "AccountFieldRow";

export const AccountForm = ({
  groups,
  values,
  errors,
  showErrorFor,
  onChange,
  onBlur,
  submitError,
}: AccountFormProps) => (
  <Box>
    {submitError ? (
      <Alert severity="error" role="alert" sx={{ mb: 3 }}>
        {submitError}
      </Alert>
    ) : null}

    {/*
      Which fields are required is decided by `field_definitions.is_required`, so
      it can change at any time. Stating the convention in text keeps the requirement
      off the asterisk's colour alone (UI_Guidelines §4.3).
    */}
    <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
      Fields marked * are required. Everything else is optional.
    </Typography>

    {groups.map((group, groupIndex) => (
      <Box key={group.id ?? group.name} sx={{ mt: groupIndex === 0 ? 0 : 4 }}>
        <Typography
          component="h2"
          sx={{
            fontFamily: "Quicksand",
            fontWeight: 600,
            fontSize: 13,
            letterSpacing: "0.05em",
            textTransform: "none",
            color: "text.secondary",
            mb: 1.75,
          }}
        >
          {group.name}
        </Typography>

        <Stack spacing={2}>
          {group.fields.map((def) => {
            const visible = showErrorFor === "all" || showErrorFor.has(def.id);
            return (
              <AccountFieldRow
                key={def.id}
                def={def}
                value={values[def.id]}
                error={visible ? errors[def.id] : undefined}
                onChange={onChange}
                onBlur={onBlur}
              />
            );
          })}
        </Stack>
      </Box>
    ))}
  </Box>
);
