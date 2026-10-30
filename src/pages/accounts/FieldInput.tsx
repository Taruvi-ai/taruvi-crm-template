import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import FormLabel from "@mui/material/FormLabel";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import TextField from "@mui/material/TextField";

import { useLookup, type LookupResource } from "../../hooks/useLookup";
import { OwnerAutocomplete } from "./OwnerAutocomplete";
import {
  ADDRESS_PARTS,
  isAddressField,
  isOwnerField,
  lookupResourceFor,
  parseOptions,
  type AccountAddress,
  type FieldDefinition,
} from "./fields";
import { toDateInputValue, toDateTimeInputValue } from "../../utils/datetime";

/**
 * One editable control per `field_definitions.field_type`.
 *
 * The type comes from the row, not from the field's name — so an admin
 * retyping a text field to a dropdown changes the control here with no code
 * change. Relation columns are the exception: `owner_id` gets the team-member
 * picker and pick-list FKs (`LOOKUP_COLUMNS`) get their lookup table's values. `hidden` never reaches this component (filtered upstream).
 */

export type FieldInputProps = {
  def: FieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
  onBlur?: () => void;
  error?: string;
  autoFocus?: boolean;
  size?: "small" | "medium";
};

/** Address is a jsonb object, so it gets a grouped block. */
export const AddressFieldInput = ({
  def,
  value,
  onChange,
  onBlur,
  autoFocus,
  size = "medium",
}: FieldInputProps) => {
  const address = (value ?? {}) as AccountAddress;

  const setPart = (key: keyof AccountAddress, next: string) =>
    onChange({ ...address, [key]: next });

  return (
    <FormControl component="fieldset" fullWidth sx={{ m: 0 }}>
      <FormLabel
        component="legend"
        sx={{ fontSize: 13, mb: 1, "&.Mui-focused": { color: "text.secondary" } }}
      >
        {def.label}
      </FormLabel>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
          gap: 2,
        }}
      >
        {ADDRESS_PARTS.map((part, index) => (
          <TextField
            key={part.key}
            label={part.label}
            size={size}
            autoFocus={autoFocus && index === 0}
            value={(address[part.key] ?? "") as string}
            onChange={(event) => setPart(part.key, event.target.value)}
            onBlur={onBlur}
            autoComplete={part.autoComplete}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={part.half ? undefined : { gridColumn: { sm: "1 / -1" } }}
          />
        ))}
      </Box>
    </FormControl>
  );
};

/**
 * Pick-list FK (`industry_id`, `account_type_id`) — options come from the
 * lookup table, not `field_definitions.options` (docs/spec.md §E.4).
 * Active values only; a deactivated value already on the record stays
 * selectable so opening the editor doesn't silently blank it.
 */
export const LookupFieldInput = ({
  def,
  resource,
  value,
  onChange,
  onBlur,
  error,
  autoFocus,
  size = "medium",
}: FieldInputProps & { resource: LookupResource }) => {
  const { options, labelFor, isLoading, isError } = useLookup(resource);
  const current = value == null || value === "" ? "" : String(value);
  const missingCurrent =
    current !== "" && !options.some((option) => option.id === current);

  return (
    <TextField
      select
      label={def.label}
      required={def.is_required}
      error={Boolean(error) || isError}
      helperText={
        error ?? (isError ? `Couldn't load the ${def.label.toLowerCase()} options.` : undefined)
      }
      fullWidth
      size={size}
      autoFocus={autoFocus}
      onBlur={onBlur}
      value={isLoading && missingCurrent ? "" : current}
      onChange={(event) => onChange(event.target.value || null)}
      slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
    >
      <MenuItem value="">
        <em>{isLoading ? "Loading…" : "None"}</em>
      </MenuItem>
      {missingCurrent && !isLoading ? (
        <MenuItem value={current}>{labelFor(current) || "Unknown value"} (inactive)</MenuItem>
      ) : null}
      {options.map((option) => (
        <MenuItem key={option.id} value={option.id}>
          {option.label}
        </MenuItem>
      ))}
    </TextField>
  );
};

export const FieldInput = (props: FieldInputProps) => {
  const { def, value, onChange, onBlur, error, autoFocus, size = "medium" } = props;

  if (isAddressField(def)) return <AddressFieldInput {...props} />;

  if (isOwnerField(def)) {
    return (
      <OwnerAutocomplete
        label={def.label}
        required={def.is_required}
        error={error}
        size={size}
        value={value ? String(value) : null}
        onChange={onChange}
        onBlur={onBlur}
      />
    );
  }

  const lookupResource = lookupResourceFor(def);
  if (lookupResource) return <LookupFieldInput {...props} resource={lookupResource} />;

  const options = parseOptions(def.options);
  const commonProps = {
    label: def.label,
    required: def.is_required,
    error: Boolean(error),
    helperText: error,
    fullWidth: true,
    size,
    autoFocus,
    onBlur,
  };

  switch (def.field_type) {
    case "checkbox":
      return (
        <FormControl error={Boolean(error)} component="fieldset" sx={{ m: 0 }}>
          <FormControlLabel
            control={
              <Checkbox
                checked={Boolean(value)}
                autoFocus={autoFocus}
                onBlur={onBlur}
                onChange={(event) => onChange(event.target.checked)}
              />
            }
            label={def.label}
          />
          {error ? <FormHelperText>{error}</FormHelperText> : null}
        </FormControl>
      );

    case "radio":
      return (
        <FormControl
          component="fieldset"
          error={Boolean(error)}
          required={def.is_required}
          sx={{ m: 0 }}
        >
          <FormLabel component="legend" sx={{ fontSize: 13 }}>
            {def.label}
          </FormLabel>
          <RadioGroup
            value={value == null ? "" : String(value)}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onBlur}
          >
            {options.map((option) => (
              <FormControlLabel
                key={option.value}
                value={option.value}
                control={<Radio autoFocus={autoFocus} />}
                label={option.label}
              />
            ))}
          </RadioGroup>
          {error ? <FormHelperText>{error}</FormHelperText> : null}
        </FormControl>
      );

    case "dropdown":
    case "listbox": {
      const multiple = def.field_type === "listbox";
      // A dropdown with no configured options would be a dead control — fall
      // back to free text so the value is still capturable.
      if (options.length === 0) {
        return (
          <TextField
            {...commonProps}
            value={value == null ? "" : String(value)}
            onChange={(event) => onChange(event.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        );
      }
      const selected = multiple
        ? Array.isArray(value)
          ? value.map(String)
          : []
        : value == null
          ? ""
          : String(value);

      return (
        <TextField
          {...commonProps}
          select
          value={selected}
          onChange={(event) => {
            const next = event.target.value as unknown;
            onChange(multiple ? (next as string[]) : next);
          }}
          slotProps={{
            select: { multiple, native: false },
            inputLabel: { shrink: true },
          }}
        >
          {options.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </TextField>
      );
    }

    case "textarea":
      return (
        <TextField
          {...commonProps}
          multiline
          minRows={3}
          value={value == null ? "" : String(value)}
          onChange={(event) => onChange(event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      );

    case "date":
      return (
        <TextField
          {...commonProps}
          type="date"
          value={toDateInputValue(value)}
          onChange={(event) => onChange(event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      );

    case "datetime":
      return (
        <TextField
          {...commonProps}
          type="datetime-local"
          value={toDateTimeInputValue(value)}
          onChange={(event) => onChange(event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      );

    case "money":
      return (
        <TextField
          {...commonProps}
          type="number"
          value={value == null ? "" : String(value)}
          onChange={(event) => onChange(event.target.value)}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { inputMode: "decimal", step: "0.01" },
            input: {
              startAdornment: <InputAdornment position="start">$</InputAdornment>,
            },
          }}
        />
      );

    case "number":
      return (
        <TextField
          {...commonProps}
          type="number"
          value={value == null ? "" : String(value)}
          onChange={(event) => onChange(event.target.value)}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { inputMode: "numeric" },
          }}
        />
      );

    default:
      return (
        <TextField
          {...commonProps}
          type={inputTypeForKey(def.field_key)}
          autoComplete={autoCompleteForKey(def.field_key)}
          placeholder={placeholderForKey(def.field_key)}
          value={value == null ? "" : String(value)}
          onChange={(event) => onChange(event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      );
  }
};

/* --------------------------------------------------------------- utilities */

// Both render in the viewer's zone — see `src/utils/datetime.ts` for why
// slicing `toISOString()` put every picker a day/zone off.


/**
 * Mobile keyboard hints. Keyed off `field_key` because the seed types phone and
 * website as plain `text` — the right keyboard is a motor accommodation, not a
 * cosmetic detail (UI_Guidelines §4.3).
 */
const inputTypeForKey = (fieldKey: string): string => {
  if (fieldKey.includes("email")) return "email";
  if (fieldKey.includes("phone") || fieldKey.includes("fax")) return "tel";
  if (fieldKey.includes("website") || fieldKey.includes("url")) return "url";
  return "text";
};

const autoCompleteForKey = (fieldKey: string): string | undefined => {
  if (fieldKey.includes("email")) return "email";
  if (fieldKey.includes("phone")) return "tel";
  if (fieldKey.includes("website") || fieldKey.includes("url")) return "url";
  if (fieldKey === "name") return "organization";
  return undefined;
};

const placeholderForKey = (fieldKey: string): string | undefined => {
  if (fieldKey.includes("email")) return "e.g. team@acme.com";
  if (fieldKey.includes("website")) return "e.g. acme.com";
  if (fieldKey.includes("phone")) return "e.g. (614) 555-0142";
  return undefined;
};
