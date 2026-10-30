import { useMemo, useState } from "react";
import { useList, useOne } from "@refinedev/core";
import type { BaseRecord, CrudFilter } from "@refinedev/core";
import Autocomplete from "@mui/material/Autocomplete";
import CircularProgress from "@mui/material/CircularProgress";
import TextField from "@mui/material/TextField";
import { useDebouncedValue } from "../hooks/useDebouncedValue";

export type RecordAutocompleteProps<T extends BaseRecord> = {
  /** Set on the Autocomplete so MUI derives a matching input id and label. */
  id: string;
  resource: string;
  label: string;
  value: string | null;
  onChange: (id: string | null) => void;
  getOptionLabel: (row: T) => string;
  required?: boolean;
  error?: boolean;
  helperText?: string;
  onBlur?: () => void;
};

/**
 * A record picker backed by the server, not a one-shot load filtered in React:
 * options come from a paginated query and typing pushes a
 * debounced `search` filter into the provider.
 *
 * The currently selected record is fetched by id separately, so an existing
 * value still shows its name when it isn't on the first page of options.
 */
export const RecordAutocomplete = <T extends BaseRecord>({
  id,
  resource,
  label,
  value,
  onChange,
  getOptionLabel,
  required = false,
  error = false,
  helperText,
  onBlur,
}: RecordAutocompleteProps<T>) => {
  const [input, setInput] = useState("");
  const debouncedInput = useDebouncedValue(input, 400);

  const filters = useMemo<CrudFilter[]>(() => {
    const base: CrudFilter[] = [];
    if (debouncedInput.trim()) {
      base.push({
        field: "search",
        operator: "eq",
        value: debouncedInput.trim(),
      });
    }
    return base;
  }, [debouncedInput]);

  const { result, query } = useList<T>({
    resource,
    filters,
    pagination: { currentPage: 1, pageSize: 10 },
  });

  const { result: selected } = useOne<T>({
    resource,
    id: value ?? "",
    queryOptions: { enabled: Boolean(value) },
    errorNotification: false,
  });

  const options = useMemo(() => {
    const rows = result?.data ?? [];
    if (selected && !rows.some((row) => String(row.id) === String(selected.id))) {
      return [selected, ...rows];
    }
    return rows;
  }, [result, selected]);

  const currentValue =
    options.find((row) => String(row.id) === String(value)) ?? null;

  return (
    <Autocomplete
      id={id}
      size="small"
      options={options}
      loading={query.isFetching}
      value={currentValue}
      onChange={(_event, option) =>
        onChange(option ? String((option as T).id) : null)
      }
      onInputChange={(_event, next, reason) => {
        if (reason === "input") setInput(next);
      }}
      getOptionLabel={(option) => getOptionLabel(option as T)}
      isOptionEqualToValue={(option, selectedOption) =>
        String((option as T).id) === String((selectedOption as T).id)
      }
      filterOptions={(candidates) => candidates}
      renderInput={(params) => (
        <TextField
          {...params}
          label={required ? `${label}` : `${label} (Optional)`}
          required={required}
          error={error}
          helperText={helperText}
          onBlur={onBlur}
          slotProps={{
            input: {
              ...params.InputProps,
              endAdornment: (
                <>
                  {query.isFetching ? <CircularProgress size={16} /> : null}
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
