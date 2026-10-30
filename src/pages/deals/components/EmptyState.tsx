import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import SearchOffRoundedIcon from "@mui/icons-material/SearchOffRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";

/** The four states of §4.5, distinguished by what caused the empty result. */
export type EmptyStateVariant = "empty" | "search" | "filtered" | "error";

const ICONS = {
  empty: FolderOpenRoundedIcon,
  search: SearchOffRoundedIcon,
  filtered: FilterListRoundedIcon,
  error: ErrorRoundedIcon,
} as const;

export type EmptyStateProps = {
  variant: EmptyStateVariant;
  heading: string;
  body: string;
  /** The next action — create, clear search, clear filters, or retry. */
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
        color={isError ? "error" : "inherit"}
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
