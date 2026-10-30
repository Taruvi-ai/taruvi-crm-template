import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router";
import { useDataGrid } from "@refinedev/mui";
import { useDelete, useNavigation } from "@refinedev/core";
import type { CrudFilter, CrudSort } from "@refinedev/core";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { visuallyHidden } from "@mui/utils";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import SearchOffRoundedIcon from "@mui/icons-material/SearchOffRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { ListPageShell } from "../../components/ListPageShell";
import { parseServerDate } from "../../utils/datetime";
import { useFieldCatalog, type FieldCatalog } from "./useFieldCatalog";
import { useSegmentCounts } from "./useSegmentCounts";
import { OBJECT_LABELS, type SegmentModule, type SegmentRecord } from "./types";

const DEFAULT_SORT: CrudSort[] = [{ field: "updated_at", order: "desc" }];
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
});

const formatDate = (value: unknown): string => {
  const parsed = parseServerDate(value);
  return parsed ? dateFormatter.format(parsed) : "—";
};

const numberFormatter = new Intl.NumberFormat("en-US");

type DefinitionFilter = "" | "with" | "without";

const isFieldFilter = (
  filter: CrudFilter,
): filter is Extract<CrudFilter, { field: string }> => "field" in filter;

/**
 * One count cell. Counts are evaluated live against `contacts`; anything the
 * data service cannot express is reported as "Not available" with the reason,
 * never as 0 — see `compileCriteria.ts`.
 */
const CountCell = ({
  segment,
  catalog,
  kind,
}: {
  segment: SegmentRecord;
  catalog: FieldCatalog;
  kind: "active" | "total";
}) => {
  const counts = useSegmentCounts(segment, catalog);

  if (counts.status === "loading") return <Skeleton variant="text" width={44} />;

  if (counts.status === "ready") {
    return (
      <Typography variant="body2">
        {numberFormatter.format(kind === "active" ? counts.active : counts.total)}
      </Typography>
    );
  }

  const reason =
    counts.status === "unsupported"
      ? counts.reason
      : "The count could not be loaded. Reload the page to try again.";

  return (
    <Tooltip title={reason}>
      <Box component="span" sx={{ display: "inline-flex", alignItems: "center" }}>
        <Typography variant="body2" color="text.secondary">
          Not available
        </Typography>
        <Box component="span" sx={visuallyHidden}>
          {reason}
        </Box>
      </Box>
    </Tooltip>
  );
};

type EmptyStateProps = {
  variant: "empty" | "search" | "filters" | "error";
  onClearSearch: () => void;
  onClearFilters: () => void;
  onRetry: () => void;
};

const EmptyState = ({
  variant,
  onClearSearch,
  onClearFilters,
  onRetry,
}: EmptyStateProps) => {
  const { createUrl } = useNavigation();

  const content = {
    empty: {
      Icon: FolderOpenRoundedIcon,
      heading: "No segments yet",
      body: "Segments are saved, re-runnable filters over your contacts — like customers in a given industry who came in through a referral.",
      cta: (
        <Button variant="contained" component={RouterLink} to={createUrl("segments")}>
          Create segment
        </Button>
      ),
    },
    search: {
      Icon: SearchOffRoundedIcon,
      heading: "No results found",
      body: "No segment name or description matches that search.",
      cta: (
        <Button variant="outlined" onClick={onClearSearch}>
          Clear search
        </Button>
      ),
    },
    filters: {
      Icon: FilterListRoundedIcon,
      heading: "No matching segments",
      body: "No segment matches the filters you applied.",
      cta: (
        <Button variant="outlined" onClick={onClearFilters}>
          Clear all filters
        </Button>
      ),
    },
    error: {
      Icon: ErrorRoundedIcon,
      heading: "Unable to load segments",
      body: "The segments list could not be fetched. Check your connection and try again.",
      cta: (
        <Button variant="contained" onClick={onRetry}>
          Try again
        </Button>
      ),
    },
  }[variant];

  const { Icon } = content;

  return (
    <Box
      role={variant === "error" ? "alert" : "status"}
      sx={{ textAlign: "center", py: 5, px: 2.5, color: "text.secondary" }}
    >
      <Icon
        aria-hidden="true"
        color={variant === "error" ? "error" : "inherit"}
        sx={{ fontSize: 48, mb: 1.5, display: "block", mx: "auto" }}
      />
      <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
        {content.heading}
      </Typography>
      <Typography variant="body2" sx={{ mb: 2 }}>
        {content.body}
      </Typography>
      {content.cta}
    </Box>
  );
};

export const SegmentList = () => {
  const catalog = useFieldCatalog();
  const { showUrl, editUrl } = useNavigation();

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [pendingDelete, setPendingDelete] = useState<SegmentRecord | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const meta = useMemo(() => (search ? { search } : undefined), [search]);

  const { dataGridProps, filters, setFilters, tableQuery } = useDataGrid<SegmentRecord>({
    resource: "segments",
    sorters: { initial: DEFAULT_SORT },
    pagination: { pageSize: 10 },
    meta,
  });

  const { mutate: deleteSegment, mutation: deleteMutation } = useDelete();

  const moduleValue = useMemo(() => {
    const found = filters.find((f) => isFieldFilter(f) && f.field === "module");
    return found && isFieldFilter(found) ? String(found.value ?? "") : "";
  }, [filters]);

  const definitionValue = useMemo<DefinitionFilter>(() => {
    const found = filters.find((f) => isFieldFilter(f) && f.field === "filter_criteria");
    if (!found || !isFieldFilter(found)) return "";
    return found.operator === "nnull" ? "with" : "without";
  }, [filters]);

  const applyFilters = (next: { module?: string; definition?: DefinitionFilter }) => {
    const module = next.module ?? moduleValue;
    const definition = next.definition ?? definitionValue;
    const applied: CrudFilter[] = [];

    if (module) applied.push({ field: "module", operator: "eq", value: module });
    if (definition === "with")
      applied.push({ field: "filter_criteria", operator: "nnull", value: true });
    if (definition === "without")
      applied.push({ field: "filter_criteria", operator: "null", value: true });

    setFilters(applied, "replace");
  };

  const clearFilters = () => setFilters([], "replace");

  const activeFilterCount = (moduleValue ? 1 : 0) + (definitionValue ? 1 : 0);
  const total = tableQuery.data?.total ?? 0;

  const columns = useMemo<GridColDef<SegmentRecord>[]>(
    () => [
      {
        field: "name",
        headerName: "Segment Name",
        flex: 1.3,
        minWidth: 180,
        renderCell: ({ row }) => (
          <Tooltip title={row.name}>
            <Link
              component={RouterLink}
              to={showUrl("segments", row.id)}
              sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {row.name}
            </Link>
          </Tooltip>
        ),
      },
      {
        field: "description",
        headerName: "Description",
        flex: 1.7,
        minWidth: 200,
        sortable: false,
        renderCell: ({ row }) =>
          row.description ? (
            <Tooltip title={row.description}>
              <Box
                component="span"
                sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {row.description}
              </Box>
            </Tooltip>
          ) : (
            <Box component="span">—</Box>
          ),
      },
      {
        field: "active_count",
        headerName: "Active Contacts",
        width: 150,
        sortable: false,
        renderCell: ({ row }) => <CountCell segment={row} catalog={catalog} kind="active" />,
      },
      {
        field: "total_count",
        headerName: "Total Contacts",
        width: 150,
        sortable: false,
        renderCell: ({ row }) => <CountCell segment={row} catalog={catalog} kind="total" />,
      },
      {
        field: "updated_at",
        headerName: "Last Edited",
        width: 140,
        valueFormatter: (value) => formatDate(value),
      },
      {
        field: "actions",
        headerName: "Actions",
        width: 110,
        align: "right",
        headerAlign: "right",
        sortable: false,
        filterable: false,
        renderCell: ({ row }) => (
          <Box sx={{ display: "flex", gap: 0.5 }}>
            <IconButton
              aria-label={`Edit ${row.name}`}
              size="small"
              component={RouterLink}
              to={editUrl("segments", row.id)}
            >
              <EditRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton
              aria-label={`Delete ${row.name}`}
              size="small"
              onClick={() => setPendingDelete(row)}
            >
              <DeleteRoundedIcon fontSize="small" />
            </IconButton>
          </Box>
        ),
      },
    ],
    [catalog, editUrl, showUrl],
  );

  const emptyVariant = tableQuery.isError
    ? "error"
    : search
      ? "search"
      : activeFilterCount > 0
        ? "filters"
        : "empty";

  const toolbar = (
    <>
      <TextField
        size="small"
        label="Search segments"
        placeholder="Search segments by name or description…"
        value={searchInput}
        onChange={(event) => setSearchInput(event.target.value)}
        sx={{ width: { xs: "100%", sm: 300 } }}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon aria-hidden="true" fontSize="small" />
              </InputAdornment>
            ),
            endAdornment: searchInput ? (
              <InputAdornment position="end">
                <IconButton
                  aria-label="Clear search"
                  size="small"
                  onClick={() => setSearchInput("")}
                >
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : null,
          },
        }}
      />
    </>
  );

  // Filters right-aligned, matching the reference lists.
  const toolbarEnd = (
    <>
      <TextField
        select
        size="small"
        label="Selects"
        value={moduleValue}
        onChange={(event) => applyFilters({ module: event.target.value })}
        sx={{ width: { xs: "100%", sm: 170 } }}
      >
        <MenuItem value="">All objects</MenuItem>
        {(["contact", "account", "deal"] as SegmentModule[]).map((module) => (
          <MenuItem key={module} value={module}>
            {OBJECT_LABELS[module]}s
          </MenuItem>
        ))}
      </TextField>

      <TextField
        select
        size="small"
        label="Definition"
        value={definitionValue}
        onChange={(event) =>
          applyFilters({ definition: event.target.value as DefinitionFilter })
        }
        sx={{ width: { xs: "100%", sm: 190 } }}
      >
        <MenuItem value="">Any definition</MenuItem>
        <MenuItem value="with">Has conditions</MenuItem>
        <MenuItem value="without">No conditions yet</MenuItem>
      </TextField>
    </>
  );

  const activeFilters =
    activeFilterCount > 0 ? (
      <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
        {moduleValue ? (
          <Chip
            variant="outlined"
            color="primary"
            label={`Selects: ${OBJECT_LABELS[moduleValue as SegmentModule]}s`}
            onDelete={() => applyFilters({ module: "" })}
            deleteIcon={<CloseRoundedIcon aria-label="Remove Selects filter" />}
          />
        ) : null}
        {definitionValue ? (
          <Chip
            variant="outlined"
            color="primary"
            label={`Definition: ${definitionValue === "with" ? "Has conditions" : "No conditions yet"}`}
            onDelete={() => applyFilters({ definition: "" })}
            deleteIcon={<CloseRoundedIcon aria-label="Remove Definition filter" />}
          />
        ) : null}
        <Button size="small" variant="text" onClick={clearFilters}>
          Clear all
        </Button>
      </Box>
    ) : null;

  return (
    <ListPageShell
      title="Segments"
      createLabel="New segment"
      toolbar={toolbar}
      toolbarEnd={toolbarEnd}
      activeFilters={activeFilters}
    >
      <Box aria-live="polite" sx={visuallyHidden}>
        {tableQuery.isFetching ? "Loading segments" : `${total} segments`}
      </Box>

      <DataGrid
        {...dataGridProps}
        columns={columns}
        autoHeight
        disableColumnFilter
        pageSizeOptions={PAGE_SIZE_OPTIONS}
        slots={{
          noRowsOverlay: () => (
            <EmptyState
              variant={emptyVariant}
              onClearSearch={() => setSearchInput("")}
              onClearFilters={clearFilters}
              onRetry={() => void tableQuery.refetch()}
            />
          ),
        }}
      />

      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        Counts are evaluated live each time this page loads. Conditions on custom (JSON) fields
        or on related deals and accounts need the server-side segment compiler, which is not
        built yet — those segments show “Not available” rather than a number that would be wrong.
      </Typography>

      <Dialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        maxWidth="xs"
        fullWidth
        aria-labelledby="delete-segment-title"
      >
        <DialogTitle id="delete-segment-title">Delete this segment?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete <strong>&quot;{pendingDelete?.name}&quot;</strong>?
            The contacts it selects are not affected, but the saved definition is gone. This
            action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={() => setPendingDelete(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={deleteMutation.isPending}
            startIcon={
              deleteMutation.isPending ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <DeleteRoundedIcon />
              )
            }
            onClick={() => {
              if (!pendingDelete) return;
              deleteSegment(
                { resource: "segments", id: pendingDelete.id },
                { onSettled: () => setPendingDelete(null) },
              );
            }}
          >
            {deleteMutation.isPending ? "Deleting…" : "Delete segment"}
          </Button>
        </DialogActions>
      </Dialog>
    </ListPageShell>
  );
};
