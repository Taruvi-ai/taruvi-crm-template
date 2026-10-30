import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchOffRoundedIcon from "@mui/icons-material/SearchOffRounded";

/** The four empty-state variants from `UI_Guidelines.md` §4.5. */
export type TeamEmptyVariant = "error" | "search" | "filters" | "empty";

export type TeamEmptyStateProps = {
  variant: TeamEmptyVariant;
  /** Omit when the role can't create — the first-run state then has no CTA. */
  onCreate?: () => void;
  onClearSearch: () => void;
  onClearFilters: () => void;
  onRetry: () => void;
};

export const TeamEmptyState = ({
  variant,
  onCreate,
  onClearSearch,
  onClearFilters,
  onRetry,
}: TeamEmptyStateProps) => {
  const content = {
    error: {
      Icon: ErrorRoundedIcon,
      iconColor: "error.main",
      heading: "Unable to load team members",
      body: "The team list could not be loaded. Check your connection and try again.",
      cta: (
        <Button variant="contained" startIcon={<RefreshRoundedIcon />} onClick={onRetry}>
          Try again
        </Button>
      ),
    },
    search: {
      Icon: SearchOffRoundedIcon,
      iconColor: "text.secondary",
      heading: "No results found",
      body: "No team member's name or email matches your search.",
      cta: (
        <Button variant="outlined" onClick={onClearSearch}>
          Clear search
        </Button>
      ),
    },
    filters: {
      Icon: FilterListRoundedIcon,
      iconColor: "text.secondary",
      heading: "No matching team members",
      body: "No team member matches the filters you have applied.",
      cta: (
        <Button variant="outlined" onClick={onClearFilters}>
          Clear all filters
        </Button>
      ),
    },
    empty: {
      Icon: FolderOpenRoundedIcon,
      iconColor: "text.secondary",
      heading: "No team members yet",
      body: "Team members own accounts, contacts and deals, and are assigned tasks. Add yourself first, using your login email.",
      cta: onCreate ? (
        <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={onCreate}>
          New team member
        </Button>
      ) : null,
    },
  }[variant];

  const { Icon, iconColor, heading, body, cta } = content;

  return (
    <Box
      role={variant === "error" ? "alert" : "status"}
      sx={{ textAlign: "center", py: 5, px: 2.5, color: "text.secondary" }}
    >
      <Icon
        aria-hidden="true"
        sx={{ fontSize: 48, mb: 1.5, display: "block", mx: "auto", color: iconColor }}
      />
      <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
        {heading}
      </Typography>
      <Typography variant="body2" sx={{ mb: 2, maxWidth: 420, mx: "auto" }}>
        {body}
      </Typography>
      {cta}
    </Box>
  );
};

/** Initial-load skeleton for the grid's `loadingOverlay` slot (§4.6). */
export const TeamGridSkeleton = () => (
  <Box aria-busy="true" sx={{ px: 2, py: 1.5, width: "100%" }}>
    {Array.from({ length: 6 }).map((_, index) => (
      <Box
        key={index}
        sx={{
          display: "grid",
          gridTemplateColumns: "1.2fr 1.5fr 1fr 0.8fr 0.6fr",
          gap: 2,
          alignItems: "center",
          height: 44,
        }}
      >
        <Skeleton variant="text" width="70%" />
        <Skeleton variant="text" width="80%" />
        <Skeleton variant="text" width="60%" />
        <Skeleton variant="text" width="60%" />
        <Skeleton variant="rounded" width={72} height={20} />
      </Box>
    ))}
  </Box>
);
