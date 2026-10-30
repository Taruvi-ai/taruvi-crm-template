import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import SearchOffRoundedIcon from "@mui/icons-material/SearchOffRounded";

/**
 * The four empty-state variants from UI_Guidelines.md §4.5, chosen by trigger:
 * nothing yet / search miss / filter miss / load failure. A search miss never
 * gets a "+ Create" CTA — telling someone with 800 subscribers that they have
 * none is worse than saying nothing.
 */
export type EmptyStateVariant = "empty" | "no-results" | "no-matches" | "error";

const ICONS = {
  empty: FolderOpenRoundedIcon,
  "no-results": SearchOffRoundedIcon,
  "no-matches": FilterListRoundedIcon,
  error: ErrorRoundedIcon,
} as const;

export type EmptyStateProps = {
  variant: EmptyStateVariant;
  heading: string;
  body: string;
  /** The next action — contained for create/retry, outlined for clearing. */
  action?: ReactNode;
};

export const EmptyState = ({
  variant,
  heading,
  body,
  action,
}: EmptyStateProps) => {
  const Icon = ICONS[variant];
  const isError = variant === "error";

  return (
    <Box
      role={isError ? "alert" : "status"}
      sx={{
        textAlign: "center",
        py: 5,
        px: 2.5,
        color: "text.secondary",
      }}
    >
      <Icon
        aria-hidden="true"
        sx={{
          fontSize: 48,
          mb: 1.5,
          display: "block",
          mx: "auto",
          color: isError ? "error.main" : "inherit",
        }}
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
