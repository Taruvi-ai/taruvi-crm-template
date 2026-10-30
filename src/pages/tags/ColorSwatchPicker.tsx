import Box from "@mui/material/Box";
import FormControl from "@mui/material/FormControl";
import FormHelperText from "@mui/material/FormHelperText";
import FormLabel from "@mui/material/FormLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Typography from "@mui/material/Typography";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import { TAG_COLOR_SWATCHES } from "./constants";

const SWATCH_SIZE = 26;

type SwatchProps = {
  color: string | null;
  checked: boolean;
};

const Swatch = ({ color, checked }: SwatchProps) => (
  <Box
    sx={{
      width: SWATCH_SIZE,
      height: SWATCH_SIZE,
      borderRadius: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      bgcolor: color ?? "transparent",
      border: color ? "1px solid rgba(0,0,0,0.18)" : "1px dashed",
      borderColor: color ? "rgba(0,0,0,0.18)" : "text.secondary",
      color: color ? "common.white" : "text.secondary",
    }}
  >
    {checked ? (
      <CheckRoundedIcon aria-hidden="true" sx={{ fontSize: 18 }} />
    ) : color ? null : (
      <BlockRoundedIcon aria-hidden="true" sx={{ fontSize: 16 }} />
    )}
  </Box>
);

export type ColorSwatchPickerProps = {
  /** Hex value, or `""` for no colour. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

/**
 * Swatch picker for `tags.color`.
 *
 * A real `RadioGroup` under the hood — each swatch is a `<Radio>` with a custom
 * `icon`/`checkedIcon`, so it keeps native keyboard navigation, the theme focus
 * ring and an accessible name (`UI_Guidelines.md` §3). Colour never carries
 * meaning alone here: each swatch is named, and the current choice is written
 * out in text below the row.
 *
 * A value that isn't one of the presets (migrated data, or a colour chosen
 * before the palette changed) is shown as a leading "Current" swatch rather
 * than being silently dropped on save.
 */
export const ColorSwatchPicker = ({
  value,
  onChange,
  disabled,
}: ColorSwatchPickerProps) => {
  const presets = TAG_COLOR_SWATCHES;
  const isPreset = presets.some((swatch) => swatch.value === value);
  const options = [
    { value: "", label: "No colour" },
    ...(value && !isPreset ? [{ value, label: `Current (${value})` }] : []),
    ...presets,
  ];

  const selected = options.find((option) => option.value === value);

  return (
    <FormControl component="fieldset" disabled={disabled}>
      <FormLabel
        component="legend"
        sx={{ fontSize: (theme) => theme.typography.body2.fontSize, mb: 1 }}
      >
        Colour (Optional)
      </FormLabel>
      <RadioGroup
        row
        name="tag-color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        sx={{ gap: 0.5 }}
      >
        {options.map((option) => (
          <Radio
            key={option.value || "none"}
            value={option.value}
            inputProps={{ "aria-label": option.label }}
            icon={<Swatch color={option.value || null} checked={false} />}
            checkedIcon={<Swatch color={option.value || null} checked />}
            sx={{ p: 0.75 }}
          />
        ))}
      </RadioGroup>
      <FormHelperText sx={{ ml: 0 }}>
        Shown beside the tag name in the list.{" "}
        <Typography component="span" variant="inherit" sx={{ fontWeight: 700 }}>
          Selected: {selected?.label ?? "No colour"}
        </Typography>
      </FormHelperText>
    </FormControl>
  );
};
