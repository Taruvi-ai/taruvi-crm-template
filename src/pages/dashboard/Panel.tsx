import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardHeader from "@mui/material/CardHeader";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";

type PanelProps = {
  title: string;
  /** Rendered at the right of the header — a filter control or a "View all" link. */
  action?: ReactNode;
  children: ReactNode;
};

/**
 * A titled dashboard card.
 *
 * The title is `component="h2"`: the page's `<h1>` is "Dashboard", and each panel
 * heading sits directly under it. `MuiCardHeader` already supplies the Quicksand
 * 12px uppercase treatment, so nothing here restyles it.
 */
export const Panel = ({ title, action, children }: PanelProps) => (
  <Card sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
    <CardHeader
      title={title}
      titleTypographyProps={{ component: "h2" }}
      action={action}
      sx={{
        "& .MuiCardHeader-action": { m: 0, alignSelf: "center" },
        alignItems: "center",
      }}
    />
    <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
  </Card>
);

/**
 * Empty and error states — `UI_Guidelines.md` §4.5.
 *
 * A dashboard panel has no search box and no filters, so only two of the four
 * variants can occur here: nothing recorded yet, and couldn't load. Rendering the
 * search-miss or filter-miss variants would be dishonest on this page.
 */
export const PanelEmpty = ({
  heading,
  body,
  cta,
}: {
  heading: string;
  body: string;
  cta?: ReactNode;
}) => (
  <Box
    role="status"
    sx={{ textAlign: "center", py: 4, px: 2, color: "text.secondary" }}
  >
    <FolderOpenRoundedIcon
      aria-hidden="true"
      sx={{ fontSize: 40, mb: 1.5, display: "block", mx: "auto" }}
    />
    <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
      {heading}
    </Typography>
    <Typography variant="body2" sx={{ mb: cta ? 2 : 0 }}>
      {body}
    </Typography>
    {cta}
  </Box>
);

export const PanelError = ({
  heading = "Unable to load",
  body,
  onRetry,
}: {
  heading?: string;
  body: string;
  onRetry?: () => void;
}) => (
  <Box
    role="alert"
    sx={{ textAlign: "center", py: 4, px: 2, color: "text.secondary" }}
  >
    <ErrorRoundedIcon
      aria-hidden="true"
      color="error"
      sx={{ fontSize: 40, mb: 1.5, display: "block", mx: "auto" }}
    />
    <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
      {heading}
    </Typography>
    <Typography variant="body2" sx={{ mb: onRetry ? 2 : 0 }}>
      {body}
    </Typography>
    {onRetry ? (
      <Button variant="contained" onClick={onRetry}>
        Try again
      </Button>
    ) : null}
  </Box>
);

/** Skeleton rows shaped like the feed they stand in for (§4.6). */
export const PanelSkeleton = ({ rows = 4 }: { rows?: number }) => (
  <Stack spacing={1.5} aria-busy="true" sx={{ py: 1 }}>
    {Array.from({ length: rows }, (_, index) => (
      <Stack key={index} spacing={0.5}>
        <Skeleton variant="text" width="55%" />
        <Skeleton variant="text" width="35%" height={14} />
      </Stack>
    ))}
  </Stack>
);
