import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchOffRoundedIcon from "@mui/icons-material/SearchOffRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { CreateButton } from "@refinedev/mui";

/**
 * The four empty-state variants from `UI_Guidelines.md` §4.5, selected by what
 * actually produced the empty result. A search miss must never be answered with
 * "create your first tag".
 */
export type TagsEmptyVariant = "error" | "search" | "filters" | "empty";

export type TagsEmptyStateProps = {
  variant: TagsEmptyVariant;
  onClearSearch: () => void;
  onClearFilters: () => void;
  onRetry: () => void;
};

export const TagsEmptyState = ({
  variant,
  onClearSearch,
  onClearFilters,
  onRetry,
}: TagsEmptyStateProps) => {
  const content = {
    error: {
      Icon: ErrorRoundedIcon,
      iconColor: "error.main",
      heading: "Unable to load tags",
      body: "The tag list could not be loaded. Check your connection and try again.",
      cta: (
        <Button
          variant="contained"
          startIcon={<RefreshRoundedIcon />}
          onClick={onRetry}
        >
          Try again
        </Button>
      ),
    },
    search: {
      Icon: SearchOffRoundedIcon,
      iconColor: "text.secondary",
      heading: "No results found",
      body: "No tag name or description matches your search.",
      cta: (
        <Button variant="outlined" onClick={onClearSearch}>
          Clear search
        </Button>
      ),
    },
    filters: {
      Icon: FilterListRoundedIcon,
      iconColor: "text.secondary",
      heading: "No matching tags",
      body: "No tag matches the filters you have applied.",
      cta: (
        <Button variant="outlined" onClick={onClearFilters}>
          Clear all filters
        </Button>
      ),
    },
    empty: {
      Icon: FolderOpenRoundedIcon,
      iconColor: "text.secondary",
      heading: "No tags yet",
      body: "Tags label contacts so you can segment and find them later — for example VIP for high-value customers or Partner for referral partners.",
      cta: (
        <CreateButton variant="contained" startIcon={<AddRoundedIcon />}>
          New tag
        </CreateButton>
      ),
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
