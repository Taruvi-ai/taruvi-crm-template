/**
 * Renders the right input for one `field_definitions` row.
 *
 * Driven entirely by `field_type` plus the system columns that
 * point at other tables (`account_id`, `owner_id` → team members, and the
 * pick-list FKs in `LOOKUP_COLUMNS`), so an admin adding a field gets a working
 * editor with no code change.
 */

import type { KeyboardEvent } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Checkbox from "@mui/material/Checkbox";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import FormLabel from "@mui/material/FormLabel";
import MenuItem from "@mui/material/MenuItem";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import TextField from "@mui/material/TextField";
import {
  coerceFieldValue,
  inputPropsFor,
  isAccountField,
  isOwnerField,
  lookupResourceFor,
  toDateInputValue,
  toDateTimeInputValue,
} from "./fieldValues";
import { AccountPicker, LookupPicker, OwnerPicker } from "./pickers";
import type { FieldDefinition } from "./types";

export type FieldControlProps = {
  field: FieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur?: () => void;
  /** Enter commits an inline edit; multiline and choice controls opt out. */
  onEnter?: () => void;
  onEscape?: () => void;
  error?: string;
  autoFocus?: boolean;
  size?: "small" | "medium";
  disabled?: boolean;
  /** Inline editing shows the label in the row gutter, not on the control. */
  hideLabel?: boolean;
};

export const FieldControl = ({
  field,
  value,
  onChange,
  onBlur,
  onEnter,
  onEscape,
  error,
  autoFocus,
  size = "small",
  disabled,
  hideLabel,
}: FieldControlProps) => {
  const label = hideLabel ? undefined : field.label;
  const choices = field.options?.choices ?? [];
  const helperText = error;

  const keyHandler = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onEscape?.();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && onEnter) {
      event.preventDefault();
      onEnter();
    }
  };

  if (isAccountField(field)) {
    return (
      <AccountPicker
        value={typeof value === "string" ? value : null}
        onChange={(next) => onChange(next)}
        label={label ?? "Account"}
        size={size}
        autoFocus={autoFocus}
        disabled={disabled}
        helperText={helperText}
        required={field.is_required}
      />
    );
  }

  if (isOwnerField(field)) {
    return (
      <OwnerPicker
        value={typeof value === "string" ? value : null}
        onChange={(next) => onChange(next)}
        label={label ?? "Owner"}
        size={size}
        autoFocus={autoFocus}
        disabled={disabled}
        helperText={helperText}
      />
    );
  }

  const lookupResource = lookupResourceFor(field);
  if (lookupResource) {
    return (
      <LookupPicker
        resource={lookupResource}
        value={value == null || value === "" ? null : String(value)}
        onChange={(next) => onChange(next)}
        onBlur={onBlur}
        onKeyDown={keyHandler}
        label={label}
        size={size}
        autoFocus={autoFocus}
        disabled={disabled}
        helperText={helperText}
        error={Boolean(error)}
        required={field.is_required}
      />
    );
  }

  switch (field.field_type) {
    case "checkbox":
      return (
        <FormControl error={Boolean(error)} disabled={disabled}>
          <FormControlLabel
            control={
              <Checkbox
                checked={Boolean(value)}
                autoFocus={autoFocus}
                onChange={(event) => onChange(event.target.checked)}
                onBlur={onBlur}
                inputProps={{ "aria-invalid": Boolean(error) }}
              />
            }
            label={field.label}
          />
          {error ? <FormHelperText role="alert">{error}</FormHelperText> : null}
        </FormControl>
      );

    case "radio":
      return (
        <FormControl
          component="fieldset"
          error={Boolean(error)}
          disabled={disabled}
          required={field.is_required}
        >
          <FormLabel component="legend">{field.label}</FormLabel>
          <RadioGroup
            value={value == null ? "" : String(value)}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onBlur}
          >
            {choices.map((choice) => (
              <FormControlLabel
                key={choice}
                value={choice}
                control={<Radio autoFocus={autoFocus && choice === choices[0]} />}
                label={choice}
              />
            ))}
          </RadioGroup>
          {error ? <FormHelperText role="alert">{error}</FormHelperText> : null}
        </FormControl>
      );

    case "listbox":
      return (
        <Autocomplete
          multiple
          size={size}
          disabled={disabled}
          options={choices}
          value={Array.isArray(value) ? (value as string[]) : []}
          onChange={(_event, next) => onChange(next)}
          onBlur={onBlur}
          renderInput={(params) => (
            <TextField
              {...params}
              label={label}
              required={field.is_required}
              error={Boolean(error)}
              helperText={helperText}
              autoFocus={autoFocus}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          )}
        />
      );

    case "dropdown":
      return (
        <TextField
          select
          fullWidth
          size={size}
          disabled={disabled}
          label={label}
          required={field.is_required}
          value={value == null ? "" : String(value)}
          onChange={(event) => onChange(event.target.value || null)}
          onBlur={onBlur}
          onKeyDown={keyHandler}
          error={Boolean(error)}
          helperText={helperText}
          autoFocus={autoFocus}
          slotProps={{ inputLabel: { shrink: true } }}
        >
          <MenuItem value="">
            <em>Not set</em>
          </MenuItem>
          {choices.map((choice) => (
            <MenuItem key={choice} value={choice}>
              {choice}
            </MenuItem>
          ))}
        </TextField>
      );

    case "textarea":
      return (
        <TextField
          fullWidth
          multiline
          minRows={3}
          size={size}
          disabled={disabled}
          label={label}
          required={field.is_required}
          value={value == null ? "" : String(value)}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          onKeyDown={(event) => {
            if (event.key === "Escape") onEscape?.();
          }}
          error={Boolean(error)}
          helperText={helperText}
          autoFocus={autoFocus}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      );

    default: {
      const { type, inputMode } = inputPropsFor(field.field_type);
      const displayValue =
        field.field_type === "date"
          ? toDateInputValue(value)
          : field.field_type === "datetime"
            ? toDateTimeInputValue(value)
            : value == null
              ? ""
              : String(value);

      return (
        <TextField
          fullWidth
          size={size}
          type={type}
          disabled={disabled}
          label={label}
          required={field.is_required}
          value={displayValue}
          onChange={(event) =>
            onChange(
              field.field_type === "number" || field.field_type === "money"
                ? event.target.value
                : event.target.value,
            )
          }
          onBlur={() => {
            if (field.field_type === "number" || field.field_type === "money") {
              onChange(coerceFieldValue(field.field_type, value));
            }
            onBlur?.();
          }}
          onKeyDown={keyHandler}
          error={Boolean(error)}
          helperText={helperText}
          autoFocus={autoFocus}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { inputMode, "aria-invalid": Boolean(error) || undefined },
          }}
        />
      );
    }
  }
};
