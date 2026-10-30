import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { crmTokens } from "../theme/themeOptions";

/**
 * A full-width search band.
 *
 * On the Contacts screen of the original design reference, search isn't one control among several in a
 * toolbar — it's promoted to a tinted band with its own centred heading and a
 * wide white card, sitting between the page header and the table. Their
 * Campaigns screen uses the same pattern ("Generate a campaign in seconds"), so
 * it's a house pattern rather than a one-off.
 *
 * **What this deliberately omits.** Their card also carries two shortcut pills —
 * "Opened an email – last 30 days" and "Subscribed in the last 30 days". Both
 * are email-engagement features: we don't send email, and nothing in the
 * schema records opens or subscribes. Rendering them
 * would put two native-looking buttons on the page that cannot work. The
 * `action` slot takes a real equivalent instead — Contacts passes a link to
 * Segments, which is genuinely where saved cross-field filters live here.
 */
export type SearchHeroProps = {
  /** Centred heading, e.g. "Find the contacts you need". */
  heading: string;
  /** Visible label for the input — never rely on the placeholder alone. */
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  /** Rendered under the input, where their "Advanced Search" sits. */
  action?: ReactNode;
};

export const SearchHero = ({
  heading,
  label,
  placeholder,
  value,
  onChange,
  action,
}: SearchHeroProps) => (
  <Box
    sx={{
      // Their band is a very pale lavender wash, not a flat grey.
      // Tinted from the brand blue rather than the violet-leaning wash this
      // band was copied with — that lavender cast was the most recognisably
      // borrowed thing left on the page.
      background: "linear-gradient(180deg, #EFF4FB 0%, #E4EDF8 100%)",
      borderBottom: "1px solid",
      borderColor: "divider",
      px: { xs: 2, md: 3 },
      py: { xs: 3, md: 4 },
      mb: 3,
      // Full-bleed to the edges of the list card. The band runs edge to edge on
      // their page, so it has to escape the card's own padding.
      mx: `-${crmTokens.spacing.cardPadding}px`,
    }}
  >
    <Typography
      component="h2"
      sx={{
        fontSize: { xs: 20, md: 26 },
        fontWeight: 600,
        letterSpacing: "0.5px",
        textAlign: "center",
        mb: 2,
      }}
    >
      {heading}
    </Typography>

    <Paper
      elevation={0}
      sx={{
        maxWidth: 700,
        mx: "auto",
        p: 1.5,
        borderRadius: 2,
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "#FFFFFF",
      }}
    >
      <TextField
        fullWidth
        size="small"
        label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        slotProps={{
          inputLabel: { shrink: true },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" aria-hidden="true" />
              </InputAdornment>
            ),
            endAdornment: value ? (
              <InputAdornment position="end">
                <IconButton
                  aria-label="Clear search"
                  size="small"
                  onClick={() => onChange("")}
                >
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null,
          },
        }}
      />

      {action ? (
        <Stack direction="row" alignItems="center" sx={{ mt: 1 }}>
          {action}
        </Stack>
      ) : null}
    </Paper>
  </Box>
);
