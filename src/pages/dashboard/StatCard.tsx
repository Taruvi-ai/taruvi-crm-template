import { useId } from "react";
import { Link as RouterLink } from "react-router";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { taruviTokens } from "../../theme/themeOptions";
import { EM_DASH } from "./format";

type StatCardProps = {
  label: string;
  /** Pre-formatted. `null` means the query failed — renders as "Unavailable". */
  value: string | null;
  /** Optional second line, e.g. "across 3 pipelines". */
  caption?: string;
  isLoading?: boolean;
  /** When set, the whole tile navigates. */
  to?: string;
};

/**
 * KPI tile — `UI_Guidelines.md` §4.10.
 *
 * Deliberately plain: no accent border (that's `<Alert>`-only), no decorative
 * icon puck. The number is the hero, the label sits above it, and the only icon
 * is the trailing chevron on a tile that navigates.
 *
 * The number is `component="p"`, not a heading — a KPI is not part of the page
 * outline — and points at its own label via `aria-labelledby`, so a screen
 * reader reads "Contacts, 1,051" rather than a bare number.
 */
export const StatCard = ({
  label,
  value,
  caption,
  isLoading = false,
  to,
}: StatCardProps) => {
  const labelId = useId();

  const body = (
    <CardContent sx={{ height: "100%" }}>
      <Stack
        direction="row"
        alignItems="flex-start"
        justifyContent="space-between"
        spacing={1}
      >
        <Typography variant="body2" color="text.secondary" id={labelId}>
          {label}
        </Typography>
        {to ? (
          <ChevronRightRoundedIcon
            aria-hidden="true"
            fontSize="small"
            sx={{ color: "text.secondary", mt: 0.25 }}
          />
        ) : null}
      </Stack>

      {isLoading ? (
        <Skeleton variant="text" width={96} height={48} aria-busy="true" />
      ) : (
        <Typography
          variant="h3"
          component="p"
          aria-labelledby={labelId}
          sx={{ fontFamily: "Quicksand", fontWeight: 700, mt: 0.5 }}
        >
          {value ?? "Unavailable"}
        </Typography>
      )}

      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {isLoading ? EM_DASH : (caption ?? "")}
      </Typography>
    </CardContent>
  );

  if (!to) {
    return <Card sx={{ height: "100%" }}>{body}</Card>;
  }

  // The theme puts 28px of padding on `MuiCard` itself. Left alone, the action
  // area would sit *inside* that padding and the hover/focus surface would stop
  // short of the card edge. Move the padding onto the action area so the whole
  // tile is the target.
  return (
    <Card sx={{ height: "100%", p: 0, overflow: "hidden" }}>
      <CardActionArea
        component={RouterLink}
        to={to}
        sx={{
          height: "100%",
          alignItems: "stretch",
          p: `${taruviTokens.spacing.cardPadding}px`,
        }}
      >
        {body}
      </CardActionArea>
    </Card>
  );
};
