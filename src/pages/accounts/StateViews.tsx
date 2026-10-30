import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import SearchOffRoundedIcon from "@mui/icons-material/SearchOffRounded";
import type { SvgIconComponent } from "@mui/icons-material";

/**
 * Empty and loading states — UI_Guidelines §4.5 / §4.6.
 *
 * Local to the accounts module on purpose: this builder owns only
 * `src/pages/accounts/`, so these are not promoted to `src/components/`.
 */

type StateViewProps = {
  icon: SvgIconComponent;
  heading: string;
  body: string;
  action?: ReactNode;
  tone?: "default" | "error";
};

export const StateView = ({
  icon: Icon,
  heading,
  body,
  action,
  tone = "default",
}: StateViewProps) => (
  <Box
    role={tone === "error" ? "alert" : "status"}
    sx={{ textAlign: "center", py: 5, px: 2.5, color: "text.secondary" }}
  >
    <Icon
      aria-hidden="true"
      color={tone === "error" ? "error" : "inherit"}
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

export const NoDataState = ({
  resource,
  hint,
  action,
}: {
  resource: string;
  hint: string;
  action?: ReactNode;
}) => (
  <StateView
    icon={FolderOpenRoundedIcon}
    heading={`No ${resource} yet`}
    body={hint}
    action={action}
  />
);

export const NoSearchResultsState = ({
  term,
  action,
}: {
  term: string;
  action?: ReactNode;
}) => (
  <StateView
    icon={SearchOffRoundedIcon}
    heading="No results found"
    body={`Nothing matches “${term}”. Try a shorter or different term.`}
    action={action}
  />
);

export const NoMatchingItemsState = ({ action }: { action?: ReactNode }) => (
  <StateView
    icon={FilterListRoundedIcon}
    heading="No matching items"
    body="No records match the filters you've applied."
    action={action}
  />
);

export const LoadFailedState = ({
  what,
  action,
}: {
  what: string;
  action?: ReactNode;
}) => (
  <StateView
    tone="error"
    icon={ErrorRoundedIcon}
    heading={`Unable to load ${what}`}
    body="The request didn't complete. Check your connection and try again."
    action={action}
  />
);

/** Row skeletons that echo the final layout so content doesn't jolt into place. */
export const RowSkeletons = ({
  rows = 4,
  label = "Loading",
}: {
  rows?: number;
  label?: string;
}) => (
  <Stack spacing={1.5} aria-busy="true" aria-label={label} sx={{ py: 1 }}>
    {Array.from({ length: rows }).map((_, index) => (
      <Stack key={index} direction="row" spacing={2} alignItems="center">
        <Skeleton variant="circular" width={30} height={30} />
        <Skeleton variant="text" sx={{ flex: 1 }} />
        <Skeleton variant="text" width={90} />
      </Stack>
    ))}
  </Stack>
);

/** Grid loading overlay — a skeleton table rather than a bare spinner. */
export const GridLoadingOverlay = () => (
  <Box sx={{ p: 2, width: "100%" }} aria-busy="true" aria-label="Loading accounts">
    <Stack spacing={1.5}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Skeleton key={index} variant="text" height={28} />
      ))}
    </Stack>
  </Box>
);
