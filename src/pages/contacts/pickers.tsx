/**
 * Network-backed reference pickers.
 *
 * The frontend skill's production defaults require `Autocomplete` (not a static
 * `Select`) with paginated backend queries and debounced search pushed into the
 * provider filters — no client-side filtering over a one-shot load.
 *
 * Two exceptions load once and narrow in place, because both are small,
 * admin-maintained tables shared through one cached query:
 *   - owners are **team members** (`team_members`, docs/spec.md §E.1),
 *     never platform users;
 *   - pick lists (`lead_sources`, …) are user-managed lookup tables (§E.2).
 */

import { useMemo, useState, type KeyboardEvent } from "react";
import { useList, useOne } from "@refinedev/core";
import Autocomplete from "@mui/material/Autocomplete";
import CircularProgress from "@mui/material/CircularProgress";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import { useLookup, type LookupResource } from "../../hooks/useLookup";
import {
  useTeamMemberDirectory,
  type TeamMemberOption,
} from "../../hooks/useTeamMembers";
import { useDebouncedValue } from "./useDebouncedValue";

const OPTION_PAGE = { currentPage: 1, pageSize: 10 } as const;

/* ------------------------------------------------------------------ accounts */

type AccountOption = { id: string; name: string | null };

export type AccountPickerProps = {
  value: string | null;
  onChange: (accountId: string | null) => void;
  label?: string;
  size?: "small" | "medium";
  autoFocus?: boolean;
  disabled?: boolean;
  helperText?: string;
  required?: boolean;
};

export const AccountPicker = ({
  value,
  onChange,
  label = "Account",
  size = "small",
  autoFocus,
  disabled,
  helperText,
  required,
}: AccountPickerProps) => {
  const [input, setInput] = useState("");
  const search = useDebouncedValue(input);

  const filters = useMemo(
    () =>
      search.trim()
        ? [{ field: "search", operator: "eq" as const, value: search.trim() }]
        : [],
    [search],
  );

  const { result, query } = useList<AccountOption>({
    resource: "accounts",
    filters,
    sorters: useMemo(() => [{ field: "name", order: "asc" as const }], []),
    pagination: OPTION_PAGE,
  });

  // The selected account may sit outside the current page of options, so its
  // label is resolved on its own rather than guessed from the list.
  const selectedQuery = useOne<AccountOption>({
    resource: "accounts",
    id: value ?? "",
    queryOptions: { enabled: Boolean(value) },
    // Display enrichment: it only supplies the label for an already-chosen
    // value, and the picker falls back to the raw value when it fails. A
    // red toast on open would report that as the user's problem.
    errorNotification: false,
  });

  const options = useMemo(() => {
    const page = result?.data ?? [];
    const selected = selectedQuery.result;
    if (selected && !page.some((item) => item.id === selected.id)) {
      return [selected, ...page];
    }
    return page;
  }, [result?.data, selectedQuery.result]);

  const selected = options.find((option) => option.id === value) ?? null;

  return (
    <Autocomplete
      size={size}
      disabled={disabled}
      options={options}
      value={selected}
      loading={query.isFetching}
      isOptionEqualToValue={(option, current) => option.id === current.id}
      getOptionLabel={(option) => option.name ?? "Unnamed account"}
      onInputChange={(_event, next) => setInput(next)}
      onChange={(_event, next) => onChange(next?.id ?? null)}
      filterOptions={(items) => items}
      noOptionsText={search ? "No accounts match that search" : "No accounts yet"}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          required={required}
          autoFocus={autoFocus}
          helperText={helperText}
          slotProps={{ inputLabel: { shrink: true } }}
          InputProps={{
            ...params.InputProps,
            endAdornment: (
              <>
                {query.isFetching ? <CircularProgress size={16} /> : null}
                {params.InputProps.endAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
};

/* -------------------------------------------------------------- team members */

export type OwnerPickerProps = {
  value: string | null;
  onChange: (teamMemberId: string | null) => void;
  label?: string;
  size?: "small" | "medium";
  autoFocus?: boolean;
  disabled?: boolean;
  helperText?: string;
};

/**
 * Owner picker over active team members. An inactive member who still owns the
 * record is shown as the current value but not offered as a choice.
 */
export const OwnerPicker = ({
  value,
  onChange,
  label = "Owner",
  size = "small",
  autoFocus,
  disabled,
  helperText,
}: OwnerPickerProps) => {
  const { options, labelFor, isLoading } = useTeamMemberDirectory();

  const selected = useMemo<TeamMemberOption | null>(() => {
    if (!value) return null;
    return (
      options.find((option) => option.id === value) ?? {
        id: value,
        label: labelFor(value) || (isLoading ? "Loading…" : "Unknown team member"),
      }
    );
  }, [value, options, labelFor, isLoading]);

  return (
    <Autocomplete
      size={size}
      disabled={disabled}
      options={options}
      value={selected}
      loading={isLoading}
      isOptionEqualToValue={(option, current) => option.id === current.id}
      getOptionLabel={(option) => option.label || option.id}
      onChange={(_event, next) => onChange(next ? next.id : null)}
      noOptionsText={
        isLoading
          ? "Loading team members…"
          : options.length === 0
            ? "No team members yet — an admin can add them under Admin → Team"
            : "No matching team members"
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          autoFocus={autoFocus}
          helperText={helperText}
          slotProps={{ inputLabel: { shrink: true } }}
          InputProps={{
            ...params.InputProps,
            endAdornment: (
              <>
                {isLoading ? <CircularProgress size={16} /> : null}
                {params.InputProps.endAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
};

/* ---------------------------------------------------------------- pick lists */

export type LookupPickerProps = {
  resource: LookupResource;
  value: string | null;
  onChange: (id: string | null) => void;
  label?: string;
  size?: "small" | "medium";
  autoFocus?: boolean;
  disabled?: boolean;
  helperText?: string;
  error?: boolean;
  required?: boolean;
  onBlur?: () => void;
  onKeyDown?: (event: KeyboardEvent) => void;
};

/**
 * Dropdown over a user-managed pick list (`lead_sources`, …). Active values
 * only, in `position` order; a deactivated value already on the record stays
 * listed so opening the editor doesn't silently blank it.
 */
export const LookupPicker = ({
  resource,
  value,
  onChange,
  label,
  size = "small",
  autoFocus,
  disabled,
  helperText,
  error,
  required,
  onBlur,
  onKeyDown,
}: LookupPickerProps) => {
  const { options, labelFor, isLoading, isError } = useLookup(resource);
  const current = value ?? "";
  const missingCurrent =
    current !== "" && !options.some((option) => option.id === current);

  return (
    <TextField
      select
      fullWidth
      size={size}
      disabled={disabled}
      label={label}
      required={required}
      value={isLoading && missingCurrent ? "" : current}
      onChange={(event) => onChange(event.target.value || null)}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      error={error || isError}
      helperText={helperText ?? (isError ? "Couldn't load the options. Try again later." : undefined)}
      autoFocus={autoFocus}
      slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
    >
      <MenuItem value="">
        <em>{isLoading ? "Loading…" : "Not set"}</em>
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
