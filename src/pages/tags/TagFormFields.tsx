import { Controller, type UseFormReturn } from "react-hook-form";
import Box from "@mui/material/Box";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { taruviTokens } from "../../theme/themeOptions";
import { ColorSwatchPicker } from "./ColorSwatchPicker";
import type { TagFormValues } from "./types";

const sectionTitleSx = {
  fontFamily: taruviTokens.font.title,
  fontWeight: 600,
  fontSize: taruviTokens.fontSize.formLabel,
  textTransform: "none" as const,
  letterSpacing: taruviTokens.letterSpacing.cardTitle,
  color: "text.secondary",
  mt: 4,
  mb: 1.75,
};

export type TagFormFieldsProps = {
  form: UseFormReturn<TagFormValues>;
  disabled?: boolean;
};

/**
 * The create and edit forms share this body so a field can't drift between
 * them. Single column (`UI_Guidelines.md` §4.3) — none of these inputs are a
 * genuine pair.
 *
 * `description` gets a 4-row textarea on purpose: teams use it to carry
 * what a terse tag *means* (`NB` → "New Business", `VIP` → "High-value
 * customer"), so it is load-bearing content,
 * not a note field.
 */
export const TagFormFields = ({ form, disabled }: TagFormFieldsProps) => {
  const {
    register,
    control,
    formState: { errors },
  } = form;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Typography component="h2" sx={{ ...sectionTitleSx, mt: 0 }}>
        Tag details
      </Typography>

      <TextField
        {...register("name", {
          required: "Enter a tag name",
          validate: (value) =>
            (value ?? "").trim().length > 0 || "Enter a tag name",
        })}
        label="Name"
        required
        disabled={disabled}
        autoComplete="off"
        placeholder="e.g. VIP"
        error={Boolean(errors.name)}
        helperText={
          errors.name?.message ??
          "The label users see when tagging a contact. Must be unique."
        }
        slotProps={{
          inputLabel: { shrink: true },
          htmlInput: { "aria-invalid": Boolean(errors.name) },
        }}
      />

      <TextField
        {...register("description")}
        label="Description (Optional)"
        disabled={disabled}
        multiline
        minRows={4}
        placeholder="e.g. High-value customers to prioritise"
        error={Boolean(errors.description)}
        helperText={
          errors.description?.message ??
          "Explain what the tag means so the vocabulary stays readable as it grows. Shown in the tag list."
        }
        slotProps={{ inputLabel: { shrink: true } }}
      />

      <Controller
        control={control}
        name="color"
        render={({ field }) => (
          <ColorSwatchPicker
            value={field.value ?? ""}
            onChange={field.onChange}
            disabled={disabled}
          />
        )}
      />

      <Box>
        <Controller
          control={control}
          name="is_active"
          render={({ field }) => (
            <FormControlLabel
              control={
                <Switch
                  checked={Boolean(field.value)}
                  onChange={(event) => field.onChange(event.target.checked)}
                  onBlur={field.onBlur}
                  disabled={disabled}
                  inputProps={{ "aria-describedby": "tag-active-helper" }}
                />
              }
              label="Active"
            />
          )}
        />
        <FormHelperText id="tag-active-helper" sx={{ ml: 0 }}>
          Inactive tags stay on the contacts that already carry them, but are
          not offered when tagging.
        </FormHelperText>
      </Box>
    </Box>
  );
};
