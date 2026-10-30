import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";

/**
 * Empty states for the record Tasks panel, selected by *trigger* rather than
 * collapsed into one generic "no data" (UI_Guidelines §4.5).
 *
 * There is no search control on this panel, so three variants cover it: nothing
 * logged yet, nothing matching the type/status filters, and a failed load.
 */
export type RecordTasksEmptyVariant = "no-data" | "no-matches" | "error";

const VARIANTS: Record<
  RecordTasksEmptyVariant,
  { Icon: typeof TaskAltRoundedIcon; color?: "error" }
> = {
  "no-data": { Icon: TaskAltRoundedIcon },
  "no-matches": { Icon: FilterListRoundedIcon },
  error: { Icon: ErrorRoundedIcon, color: "error" },
};

export type RecordTasksEmptyStateProps = {
  variant: RecordTasksEmptyVariant;
  heading: string;
  body: string;
  action?: ReactNode;
};

export const RecordTasksEmptyState = ({
  variant,
  heading,
  body,
  action,
}: RecordTasksEmptyStateProps) => {
  const { Icon, color } = VARIANTS[variant];

  return (
    <Box
      role={variant === "error" ? "alert" : "status"}
      sx={{ textAlign: "center", py: 4, px: 2, color: "text.secondary" }}
    >
      <Icon
        aria-hidden="true"
        color={color}
        sx={{ fontSize: 40, mb: 1.25, display: "block", mx: "auto" }}
      />
      <Typography variant="subtitle1" component="p" sx={{ mb: 0.5 }}>
        {heading}
      </Typography>
      <Typography variant="body2" sx={{ mb: action ? 2 : 0 }}>
        {body}
      </Typography>
      {action}
    </Box>
  );
};
