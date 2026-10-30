import { useMemo } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import CircularProgress from "@mui/material/CircularProgress";
import TextField from "@mui/material/TextField";

import {
  useTeamMemberDirectory,
  type TeamMemberOption,
} from "../../hooks/useTeamMembers";

/**
 * Owner / assignee picker over team members (`docs/spec.md`
 * §E.1, §G.2).
 *
 * Options are the active team members from `useTeamMemberDirectory` — a small,
 * admin-maintained table loaded once, so the typeahead narrows it in place
 * rather than round-tripping per keystroke. An inactive member who still owns
 * the record is shown as the current value but is not offered as a choice.
 */
export type OwnerAutocompleteProps = {
  value: string | null;
  onChange: (ownerId: string | null) => void;
  label?: string;
  required?: boolean;
  error?: string;
  size?: "small" | "medium";
  /** Rendered as the field's own label; set false when a wrapper labels it. */
  fullWidth?: boolean;
  onBlur?: () => void;
};

export const OwnerAutocomplete = ({
  value,
  onChange,
  label = "Account owner",
  required = false,
  error,
  size = "medium",
  fullWidth = true,
  onBlur,
}: OwnerAutocompleteProps) => {
  const { options, labelFor, isLoading } = useTeamMemberDirectory();

  const selected = useMemo<TeamMemberOption | null>(() => {
    if (!value) return null;
    const id = String(value);
    return (
      options.find((option) => option.id === id) ?? {
        id,
        label: labelFor(id) || (isLoading ? "Loading…" : "Unknown team member"),
      }
    );
  }, [value, options, labelFor, isLoading]);

  return (
    <Autocomplete<TeamMemberOption, false, false, false>
      options={options}
      value={selected}
      loading={isLoading}
      fullWidth={fullWidth}
      size={size}
      onBlur={onBlur}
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
          required={required}
          error={Boolean(error)}
          helperText={error}
          slotProps={{
            input: {
              ...params.InputProps,
              endAdornment: (
                <>
                  {isLoading ? <CircularProgress size={16} /> : null}
                  {params.InputProps.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  );
};
