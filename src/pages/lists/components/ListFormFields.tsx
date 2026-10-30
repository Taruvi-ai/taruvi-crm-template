import { Controller, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormGroup from "@mui/material/FormGroup";
import FormHelperText from "@mui/material/FormHelperText";
import FormLabel from "@mui/material/FormLabel";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

import { CHANNEL_OPTIONS, type MarketingChannel } from "../types";

/**
 * The write shape for `lists`. `updated_at` is never rendered as a field — it's
 * stamped at submit time by `withUpdatedAt()` — but it belongs to the payload
 * type so `onFinish` accepts the stamped object without a cast.
 *
 * `id` and `created_at` are absent by design: both are DB-supplied.
 */
export type ListFormValues = {
  name: string;
  description: string | null;
  /** One or more channels — a list may collect consent for both. */
  channels: MarketingChannel[];
  /** Mirrors `channels[0]`; stamped at submit time, never edited directly. */
  type?: MarketingChannel;
  updated_at?: string;
};

export type ListFormFieldsProps = {
  register: UseFormRegister<ListFormValues>;
  control: Control<ListFormValues>;
  errors: FieldErrors<ListFormValues>;
  /** Rendered above the fields with `role="alert"` when a submit fails (§4.3). */
  submitError?: string | null;
  disabled?: boolean;
};

export const ListFormFields = ({
  register,
  control,
  errors,
  submitError,
  disabled = false,
}: ListFormFieldsProps) => (
  <>
    {submitError ? (
      <Alert severity="error" role="alert" sx={{ mb: 2 }}>
        {submitError}
      </Alert>
    ) : null}

    <Typography
      component="h2"
      sx={{
        fontFamily: "Quicksand",
        fontWeight: 600,
        fontSize: 13,
        textTransform: "none",
        letterSpacing: "0.05em",
        color: "text.secondary",
        mt: 0,
        mb: 1.75,
      }}
    >
      List details
    </Typography>

    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <TextField
        {...register("name", {
          required: "Enter a name for this list",
          // Matches the column constraint — `lists.name` is `maxLength: 200`.
          maxLength: {
            value: 200,
            message: "Use 200 characters or fewer",
          },
          validate: (value) =>
            value.trim().length > 0 || "Enter a name for this list",
        })}
        label="List name"
        placeholder="e.g. Monthly Newsletter"
        required
        disabled={disabled}
        autoComplete="off"
        error={Boolean(errors.name)}
        helperText={
          errors.name?.message ??
          "Subscribers see this name on consent and unsubscribe screens."
        }
        slotProps={{ inputLabel: { shrink: true } }}
        aria-invalid={Boolean(errors.name)}
      />

      <TextField
        {...register("description")}
        label="Description (Optional)"
        placeholder="e.g. Monthly product updates for active customers"
        multiline
        minRows={3}
        disabled={disabled}
        error={Boolean(errors.description)}
        helperText={
          errors.description?.message ??
          "What this list is for — shown to your team on the lists page."
        }
        slotProps={{ inputLabel: { shrink: true } }}
        aria-invalid={Boolean(errors.description)}
      />

      {/*
        Checkboxes, not radios: a list can collect consent for more than one
        channel. Each box is bound to the array rather than to its own field, so
        `channels` stays the single source of truth.

        `field.value ?? []` matters. MUI decides controlled-vs-uncontrolled from
        the value on the *first* render and never revisits it, so a control that
        starts `undefined` — which is what a `Controller` sees on an edit page
        before the record lands — silently ignores every value it is given
        afterwards. That is what left the channel blank on every edit.
      */}
      <Controller
        name="channels"
        control={control}
        rules={{
          validate: (value) =>
            (Array.isArray(value) && value.length > 0) ||
            "Choose at least one marketing channel",
        }}
        render={({ field }) => {
          const selected: MarketingChannel[] = Array.isArray(field.value)
            ? field.value
            : [];

          const toggle = (channel: MarketingChannel, checked: boolean) => {
            const next = checked
              ? [...selected, channel]
              : selected.filter((value) => value !== channel);
            // Keep option-table order so the stored array is canonical.
            field.onChange(
              CHANNEL_OPTIONS.map((option) => option.value).filter((value) =>
                next.includes(value),
              ),
            );
          };

          return (
            <FormControl
              component="fieldset"
              disabled={disabled}
              error={Boolean(errors.channels)}
            >
              <FormLabel component="legend">Marketing channels</FormLabel>
              <FormGroup row onBlur={field.onBlur}>
                {CHANNEL_OPTIONS.map((option) => (
                  <FormControlLabel
                    key={option.value}
                    control={
                      <Checkbox
                        checked={selected.includes(option.value)}
                        onChange={(event) =>
                          toggle(option.value, event.target.checked)
                        }
                        inputProps={{
                          "aria-invalid": Boolean(errors.channels) || undefined,
                        }}
                      />
                    }
                    label={option.label}
                  />
                ))}
              </FormGroup>
              <FormHelperText>
                {errors.channels?.message ??
                  "The channels this list collects consent for. Pick both if subscribers consent to email and SMS together."}
              </FormHelperText>
            </FormControl>
          );
        }}
      />
    </Box>
  </>
);
