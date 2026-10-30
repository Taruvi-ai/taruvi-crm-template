/**
 * One field of the deal form, memoised.
 *
 * The control for each field comes from `field_definitions.field_type` plus the
 * handful of system columns that point at other tables — nothing about the
 * deal fields is hardcoded. Status (`status_id`) and lead source
 * (`lead_source_id`) are FK columns onto user-managed pick lists, so their
 * choices come from those tables rather than from `field_definitions.options`.
 *
 * Why this is a separate memoised component rather than a `renderField` closure
 * inside `DealForm`: every value lives in one `values` map on the form, so a
 * keystroke used to re-render all 38 MUI controls (including the two
 * network-backed record autocompletes) before the typed character appeared. The
 * memo holds because `definition` comes from the memoised field schema, the
 * lookup lists are stable references from their hooks, and `onChange` / `onBlur`
 * are `useCallback`s with no deps.
 */

import { memo } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import type { LookupOption } from "../../../hooks/useLookup";
import { ACCOUNTS_RESOURCE, CONTACTS_RESOURCE } from "../constants";
import type { OwnerOption } from "../hooks/useOwnerDirectory";
import type {
  Account,
  Contact,
  FieldDefinition,
  Pipeline,
  PipelineStage,
} from "../types";
import {
  contactName,
  fieldChoices,
  inputIdOf,
  toDateInputValue,
  toDateTimeInputValue,
} from "../utils";
import { RecordAutocomplete } from "./RecordAutocomplete";

const labelOf = (definition: FieldDefinition): string =>
  definition.is_required ? definition.label : `${definition.label} (Optional)`;

/**
 * A pick list as the form needs it. Pass the object `useLookup` /
 * `useDealStatuses` return as-is — it is memoised on the query data, so the
 * field's `memo` still holds.
 */
export type LookupChoices = {
  options: LookupOption[];
  labelFor: (id?: string | null) => string;
  isLoading: boolean;
};

export type DealFieldInputProps = {
  definition: FieldDefinition;
  value: unknown;
  error: string | undefined;
  pipelines: Pipeline[];
  stages: PipelineStage[];
  pipelineId: string | null;
  ownerOptions: OwnerOption[];
  ownersLoading: boolean;
  statuses: LookupChoices;
  leadSources: LookupChoices;
  onChange: (definition: FieldDefinition, value: unknown) => void;
  onBlur: (definition: FieldDefinition) => void;
};

const DealFieldInputImpl = ({
  definition,
  value,
  error,
  pipelines,
  stages,
  pipelineId,
  ownerOptions,
  ownersLoading,
  statuses,
  leadSources,
  onChange,
  onBlur,
}: DealFieldInputProps) => {
  const id = inputIdOf(definition);
  const handleBlur = () => onBlur(definition);

  const shared = {
    id,
    label: labelOf(definition),
    required: definition.is_required,
    error: Boolean(error),
    helperText: error,
    fullWidth: true,
    onBlur: handleBlur,
  };

  if (definition.column_name === "pipeline_id") {
    return (
      <TextField
        {...shared}
        select
        value={value}
        onChange={(event) => onChange(definition, event.target.value)}
      >
        <MenuItem value="">No pipeline</MenuItem>
        {pipelines.map((pipeline) => (
          <MenuItem key={pipeline.id} value={pipeline.id}>
            {pipeline.name}
          </MenuItem>
        ))}
      </TextField>
    );
  }

  if (definition.column_name === "stage_id") {
    return (
      <TextField
        {...shared}
        select
        value={value}
        disabled={!pipelineId}
        helperText={error ?? (pipelineId ? undefined : "Pick a pipeline first")}
        onChange={(event) => onChange(definition, event.target.value)}
      >
        <MenuItem value="">No stage</MenuItem>
        {stages.map((stage) => (
          <MenuItem key={stage.id} value={stage.id}>
            {stage.name}
          </MenuItem>
        ))}
      </TextField>
    );
  }

  /**
   * A select over a pick list. Its options are the *active* values; a record
   * that still carries a since-deactivated value keeps it as an extra item, so
   * the control shows what is stored instead of rendering blank.
   */
  const lookupSelect = (
    lookup: LookupChoices,
    { emptyLabel, emptyHint }: { emptyLabel?: string; emptyHint: string },
  ) => {
    const current = typeof value === "string" ? value : "";
    const isStale =
      Boolean(current) && !lookup.options.some((option) => option.id === current);
    const noChoices = !lookup.isLoading && lookup.options.length === 0;
    return (
      <TextField
        {...shared}
        select
        value={current}
        helperText={error ?? (noChoices ? emptyHint : undefined)}
        onChange={(event) => onChange(definition, event.target.value)}
      >
        {emptyLabel !== undefined ? (
          <MenuItem value="">{emptyLabel}</MenuItem>
        ) : null}
        {isStale ? (
          <MenuItem value={current}>
            {lookup.labelFor(current) || (lookup.isLoading ? "Loading…" : "Unknown")}
          </MenuItem>
        ) : null}
        {lookup.options.map((option) => (
          <MenuItem key={option.id} value={option.id}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>
    );
  };

  // Every deal has a status, so there is no "Not set" item.
  if (definition.column_name === "status_id") {
    return lookupSelect(statuses, {
      emptyHint: "No deal statuses yet — an admin can add them under Pick lists.",
    });
  }

  if (definition.column_name === "lead_source_id") {
    return lookupSelect(leadSources, {
      emptyLabel: "Not set",
      emptyHint: "No lead sources yet — an admin can add them under Pick lists.",
    });
  }

  if (definition.column_name === "owner_id") {
    const selected = ownerOptions.find((option) => option.id === value) ?? null;
    // MUI derives the input id from the Autocomplete's own `id`; passing
    // `shared.id` to the inner TextField would break the label association.
    const { id: ownerInputId, ...ownerFieldProps } = shared;
    void ownerInputId;
    return (
      <Autocomplete
        id={id}
        size="small"
        options={ownerOptions}
        loading={ownersLoading}
        value={selected}
        getOptionLabel={(option) => option.label}
        isOptionEqualToValue={(option, current) => option.id === current.id}
        onChange={(_event, option) => onChange(definition, option?.id ?? "")}
        renderInput={(params) => (
          <TextField {...params} {...ownerFieldProps} onBlur={handleBlur} />
        )}
      />
    );
  }

  if (definition.column_name === "account_id") {
    return (
      <RecordAutocomplete<Account>
        id={id}
        resource={ACCOUNTS_RESOURCE}
        label={definition.label}
        required={definition.is_required}
        error={Boolean(error)}
        helperText={error}
        value={(value as string) || null}
        onChange={(next) => onChange(definition, next ?? "")}
        getOptionLabel={(row) => row.name ?? "(Unnamed account)"}
        onBlur={handleBlur}
      />
    );
  }

  if (definition.column_name === "primary_contact_id") {
    return (
      <RecordAutocomplete<Contact>
        id={id}
        resource={CONTACTS_RESOURCE}
        label={definition.label}
        required={definition.is_required}
        error={Boolean(error)}
        helperText={error}
        value={(value as string) || null}
        onChange={(next) => onChange(definition, next ?? "")}
        getOptionLabel={(row) => contactName(row)}
        onBlur={handleBlur}
      />
    );
  }

  switch (definition.field_type) {
    case "checkbox":
      return (
        <FormControlLabel
          control={
            <Checkbox
              id={id}
              checked={Boolean(value)}
              onChange={(event) => onChange(definition, event.target.checked)}
            />
          }
          label={labelOf(definition)}
        />
      );

    case "textarea":
      return (
        <TextField
          {...shared}
          multiline
          minRows={3}
          value={value}
          onChange={(event) => onChange(definition, event.target.value)}
        />
      );

    case "date":
      return (
        <TextField
          {...shared}
          type="date"
          value={toDateInputValue(value)}
          slotProps={{ inputLabel: { shrink: true } }}
          onChange={(event) => onChange(definition, event.target.value)}
        />
      );

    case "datetime":
      return (
        <TextField
          {...shared}
          type="datetime-local"
          value={toDateTimeInputValue(value)}
          slotProps={{ inputLabel: { shrink: true } }}
          onChange={(event) => onChange(definition, event.target.value)}
        />
      );

    case "money":
      return (
        <TextField
          {...shared}
          type="number"
          value={value}
          slotProps={{
            htmlInput: { inputMode: "decimal", step: "0.01" },
            input: {
              startAdornment: <InputAdornment position="start">$</InputAdornment>,
            },
          }}
          onChange={(event) => onChange(definition, event.target.value)}
        />
      );

    case "number":
      return (
        <TextField
          {...shared}
          type="number"
          value={value}
          slotProps={{ htmlInput: { inputMode: "numeric" } }}
          onChange={(event) => onChange(definition, event.target.value)}
        />
      );

    case "dropdown":
    case "radio":
    case "listbox": {
      const choices = fieldChoices(definition);
      if (choices.length === 0) {
        return (
          <TextField
            {...shared}
            value={value}
            onChange={(event) => onChange(definition, event.target.value)}
          />
        );
      }
      return (
        <TextField
          {...shared}
          select
          value={value}
          onChange={(event) => onChange(definition, event.target.value)}
        >
          <MenuItem value="">Not set</MenuItem>
          {choices.map((choice) => (
            <MenuItem key={choice} value={choice}>
              {choice}
            </MenuItem>
          ))}
        </TextField>
      );
    }

    default:
      return (
        <TextField
          {...shared}
          value={value}
          onChange={(event) => onChange(definition, event.target.value)}
        />
      );
  }
};

export const DealFieldInput = memo(DealFieldInputImpl);
DealFieldInput.displayName = "DealFieldInput";
