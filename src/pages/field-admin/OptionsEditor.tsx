import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormHelperText from "@mui/material/FormHelperText";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";

/**
 * Repeatable choice editor for `options.choices` on dropdown / list box / radio
 * fields. Ordering is meaningful (it is the order the choice list renders in on
 * the record form), so each row carries move-up / move-down controls.
 */
export type OptionsEditorProps = {
  choices: string[];
  onChange: (choices: string[]) => void;
  /** Rendered with `role="alert"` beneath the list. */
  error?: string;
  disabled?: boolean;
};

export const OptionsEditor = ({
  choices,
  onChange,
  error,
  disabled = false,
}: OptionsEditorProps) => {
  const setAt = (index: number, value: string) =>
    onChange(choices.map((c, i) => (i === index ? value : c)));

  const removeAt = (index: number) =>
    onChange(choices.filter((_, i) => i !== index));

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= choices.length) return;
    const next = [...choices];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <Box
      component="fieldset"
      sx={{ border: 0, p: 0, m: 0, minInlineSize: "auto" }}
    >
      <Typography
        component="legend"
        variant="body2"
        sx={{ fontWeight: 600, mb: 1 }}
      >
        Choices
      </Typography>

      <Stack spacing={1}>
        {choices.map((choice, index) => (
          // Index is the identity here on purpose: choices are positional and
          // may legitimately be blank or duplicated while being typed.
          <Stack key={index} direction="row" spacing={0.5} alignItems="center">
            <TextField
              size="small"
              fullWidth
              label={`Choice ${index + 1}`}
              value={choice}
              disabled={disabled}
              onChange={(e) => setAt(index, e.target.value)}
              placeholder="e.g. Enterprise"
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <IconButton
              size="small"
              aria-label={`Move choice ${index + 1} up`}
              disabled={disabled || index === 0}
              onClick={() => move(index, -1)}
            >
              <ArrowUpwardRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton
              size="small"
              aria-label={`Move choice ${index + 1} down`}
              disabled={disabled || index === choices.length - 1}
              onClick={() => move(index, 1)}
            >
              <ArrowDownwardRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton
              size="small"
              aria-label={`Remove choice ${index + 1}`}
              disabled={disabled}
              onClick={() => removeAt(index)}
            >
              <DeleteOutlineRoundedIcon fontSize="small" />
            </IconButton>
          </Stack>
        ))}
      </Stack>

      <Button
        size="small"
        variant="outlined"
        startIcon={<AddRoundedIcon />}
        onClick={() => onChange([...choices, ""])}
        disabled={disabled}
        sx={{ mt: choices.length ? 1.5 : 0 }}
      >
        Add choice
      </Button>

      {error ? (
        <FormHelperText role="alert" error sx={{ mt: 1 }}>
          {error}
        </FormHelperText>
      ) : null}
    </Box>
  );
};
