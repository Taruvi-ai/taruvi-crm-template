import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { SvgIconComponent } from "@mui/icons-material";

/**
 * The four empty-state variants from `UI_Guidelines.md` §4.5, rendered in place
 * of the group list. The icon is decorative — the heading already says it.
 */
export type FieldsEmptyStateProps = {
  icon: SvgIconComponent;
  heading: string;
  body: string;
  cta?: ReactNode;
  /** Error variant announces assertively. */
  variant?: "status" | "alert";
  iconColor?: "inherit" | "error";
};

export const FieldsEmptyState = ({
  icon: Icon,
  heading,
  body,
  cta,
  variant = "status",
  iconColor = "inherit",
}: FieldsEmptyStateProps) => (
  <Box
    role={variant}
    sx={{ textAlign: "center", py: 5, px: 2.5, color: "text.secondary" }}
  >
    <Icon
      aria-hidden="true"
      color={iconColor === "error" ? "error" : "inherit"}
      sx={{ fontSize: 48, mb: 1.5, display: "block", mx: "auto" }}
    />
    <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
      {heading}
    </Typography>
    <Typography variant="body2" sx={{ mb: 2 }}>
      {body}
    </Typography>
    {cta}
  </Box>
);
