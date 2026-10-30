import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import SearchOffRoundedIcon from "@mui/icons-material/SearchOffRounded";

/**
 * The four empty-state variants from UI_Guidelines §4.5, selected by *trigger*
 * rather than collapsed into one generic "no data" — telling a user with
 * 1,000 contacts that they have none because a search missed is worse than
 * saying nothing.
 */
export type EmptyStateVariant = "no-data" | "no-results" | "no-matches" | "error";

const VARIANTS: Record<
  EmptyStateVariant,
  { Icon: typeof FolderOpenRoundedIcon; color?: "error" }
> = {
  "no-data": { Icon: FolderOpenRoundedIcon },
  "no-results": { Icon: SearchOffRoundedIcon },
  "no-matches": { Icon: FilterListRoundedIcon },
  error: { Icon: ErrorRoundedIcon, color: "error" },
};

export type EmptyStateProps = {
  variant: EmptyStateVariant;
  heading: string;
  body: string;
  /** Contained CTA for `no-data`/`error`, outlined for the reset variants. */
  action?: ReactNode;
};

export const EmptyState = ({ variant, heading, body, action }: EmptyStateProps) => {
  const { Icon, color } = VARIANTS[variant];

  return (
    <Box
      role={variant === "error" ? "alert" : "status"}
      sx={{ textAlign: "center", py: 5, px: 2.5, color: "text.secondary" }}
    >
      <Icon
        aria-hidden="true"
        color={color}
        sx={{ fontSize: 48, mb: 1.5, display: "block", mx: "auto" }}
      />
      <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
        {heading}
      </Typography>
      <Typography variant="body2" sx={{ mb: action ? 2 : 0 }}>
        {body}
      </Typography>
      {action}
    </Box>
  );
};
