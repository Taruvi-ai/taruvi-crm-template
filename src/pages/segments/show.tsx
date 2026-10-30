import { useMemo, useState } from "react";
import { Link as RouterLink } from "react-router";
import { Show, useDataGrid } from "@refinedev/mui";
import { useDelete, useNavigation, useShow } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import GroupOffRoundedIcon from "@mui/icons-material/GroupOffRounded";
import { compileSegmentCriteria } from "./compileCriteria";
import { countConditions, parseCriteria } from "./criteria";
import { CriteriaSummary } from "./CriteriaSummary";
import { useFieldCatalog } from "./useFieldCatalog";
import { useSegmentCounts } from "./useSegmentCounts";
import { OBJECT_LABELS, type SegmentModule, type SegmentRecord } from "./types";
import { parseServerDate } from "../../utils/datetime";

/** Server timestamps carry no zone and are UTC — see `src/utils/datetime.ts`. */
const formatEditedAt = (value: unknown): string => {
  const parsed = parseServerDate(value);
  return parsed ? dateTimeFormatter.format(parsed) : "—";
};

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const numberFormatter = new Intl.NumberFormat("en-US");

const EMAIL_STATUS_COLOR: Record<string, "success" | "info" | "warning" | "error"> = {
  active: "success",
  unconfirmed: "info",
  unsubscribed: "warning",
  bounced: "error",
};

/** §4.10 stat card — one of the two per-segment counts. */
const CountCard = ({
  label,
  value,
  note,
  labelId,
}: {
  label: string;
  value: string;
  note?: string;
  labelId: string;
}) => (
  <Card sx={{ flex: "1 1 200px", minWidth: 0 }}>
    <Typography variant="body2" color="text.secondary" id={labelId}>
      {label}
    </Typography>
    <Typography
      variant="h3"
      component="p"
      aria-labelledby={labelId}
      sx={{ fontFamily: "Quicksand", fontWeight: 700 }}
    >
      {value}
    </Typography>
    {note ? (
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {note}
      </Typography>
    ) : null}
  </Card>
);

export const SegmentShow = () => {
  const { query, result: segment } = useShow<SegmentRecord>({ resource: "segments" });
  const catalog = useFieldCatalog();
  const { list, editUrl } = useNavigation();
  const { mutate: deleteSegment, mutation: deleteMutation } = useDelete();

  const [tab, setTab] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const module: SegmentModule = segment?.module ?? "contact";

  const filterTree = useMemo(
    () => (segment ? parseCriteria(segment.filter_criteria) : null),
    [segment],
  );
  const exclusionTree = useMemo(
    () => (segment ? parseCriteria(segment.exclusion_criteria) : null),
    [segment],
  );

  const counts = useSegmentCounts(segment, catalog);

  const compiled = useMemo(
    () =>
      segment
        ? compileSegmentCriteria({
            module,
            filterCriteria: filterTree,
            exclusionCriteria: exclusionTree,
            lookup: catalog.lookup,
          })
        : { ok: false as const, reason: "Loading…" },
    [segment, module, filterTree, exclusionTree, catalog.lookup],
  );

  const membersEnabled =
    compiled.ok && module === "contact" && !catalog.isLoading && !catalog.isError;

  const memberFilters = useMemo<CrudFilter[]>(
    () => (compiled.ok ? compiled.filters : []),
    [compiled],
  );

  const { dataGridProps: memberGridProps } = useDataGrid({
    resource: "contacts",
    filters: { permanent: memberFilters },
    pagination: { pageSize: 10 },
    queryOptions: { enabled: membersEnabled },
  });

  const memberColumns = useMemo<GridColDef[]>(
    () => [
      {
        field: "first_name",
        headerName: "Name",
        flex: 1.2,
        minWidth: 160,
        sortable: false,
        renderCell: ({ row }) => (
          <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
            {[row.first_name, row.last_name].filter(Boolean).join(" ") || "—"}
          </Box>
        ),
      },
      {
        field: "email",
        headerName: "Email",
        flex: 1.4,
        minWidth: 200,
        renderCell: ({ value }) => (
          <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
            {value || "—"}
          </Box>
        ),
      },
      {
        field: "email_status",
        headerName: "Email Status",
        width: 160,
        renderCell: ({ value }) => (
          <Chip
            size="small"
            color={EMAIL_STATUS_COLOR[String(value)] ?? "default"}
            label={String(value ?? "unknown").replace("_", " ")}
          />
        ),
      },
      { field: "phone", headerName: "Phone", width: 150 },
    ],
    [],
  );

  const filterCount = filterTree ? countConditions(filterTree) : 0;
  const exclusionCount = exclusionTree ? countConditions(exclusionTree) : 0;
  const memberTabLabel =
    counts.status === "ready" ? `Contacts (${numberFormatter.format(counts.total)})` : "Contacts";

  const countsNote =
    counts.status === "unsupported"
      ? counts.reason
      : counts.status === "error"
        ? "The count could not be loaded."
        : undefined;

  const countValue = (kind: "active" | "total") => {
    if (counts.status === "ready")
      return numberFormatter.format(kind === "active" ? counts.active : counts.total);
    if (counts.status === "loading") return "…";
    return "Not available";
  };

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Show
        isLoading={query.isLoading}
        canDelete={false}
        canEdit={false}
        title={
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ flexWrap: "wrap" }}>
            <Typography variant="h2" component="h1">
              {segment?.name ?? "Segment"}
            </Typography>
            <Chip size="small" variant="tagBlue" label={`Selects ${OBJECT_LABELS[module]}s`} />
          </Stack>
        }
        headerButtons={
          <Stack direction="row" spacing={1}>
            <Button
              variant="outlined"
              startIcon={<EditRoundedIcon />}
              component={RouterLink}
              to={segment ? editUrl("segments", segment.id) : "#"}
              disabled={!segment}
            >
              Edit
            </Button>
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteRoundedIcon />}
              onClick={() => setConfirmDelete(true)}
              disabled={!segment}
            >
              Delete
            </Button>
          </Stack>
        }
      >
        {query.isLoading ? (
          <Box aria-busy="true">
            <Skeleton variant="text" width="40%" />
            <Skeleton variant="rounded" height={120} sx={{ mt: 2 }} />
          </Box>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary">
              {segment?.description || "No description"}
              {segment?.updated_at
                ? ` · Last edited ${formatEditedAt(segment.updated_at)}`
                : ""}
            </Typography>

            <Stack direction="row" spacing={2} sx={{ mt: 2, flexWrap: "wrap", rowGap: 2 }}>
              <CountCard
                labelId="segment-active-count"
                label="Active Contacts"
                value={countValue("active")}
                note={countsNote ?? "Excludes unconfirmed, unsubscribed and bounced contacts."}
              />
              <CountCard
                labelId="segment-total-count"
                label="Total Contacts"
                value={countValue("total")}
                note={countsNote}
              />
            </Stack>

            <Tabs
              value={tab}
              onChange={(_event, next) => setTab(next)}
              sx={{ mt: 3 }}
              aria-label="Segment details"
            >
              <Tab label={`Conditions (${filterCount})`} id="segment-tab-0" aria-controls="segment-panel-0" />
              <Tab label={`Exclusions (${exclusionCount})`} id="segment-tab-1" aria-controls="segment-panel-1" />
              <Tab label={memberTabLabel} id="segment-tab-2" aria-controls="segment-panel-2" />
            </Tabs>

            <Box
              role="tabpanel"
              hidden={tab !== 0}
              id="segment-panel-0"
              aria-labelledby="segment-tab-0"
              sx={{ pt: 2.5 }}
            >
              {tab === 0 ? (
                <CriteriaSummary
                  criteria={filterTree}
                  catalog={catalog}
                  module={module}
                  emptyText={`No conditions — this segment matches every ${module}.`}
                />
              ) : null}
            </Box>

            <Box
              role="tabpanel"
              hidden={tab !== 1}
              id="segment-panel-1"
              aria-labelledby="segment-tab-1"
              sx={{ pt: 2.5 }}
            >
              {tab === 1 ? (
                <CriteriaSummary
                  criteria={exclusionTree}
                  catalog={catalog}
                  module={module}
                  emptyText="No exclusions — nothing is subtracted from this segment."
                />
              ) : null}
            </Box>

            <Box
              role="tabpanel"
              hidden={tab !== 2}
              id="segment-panel-2"
              aria-labelledby="segment-tab-2"
              sx={{ pt: 2.5 }}
            >
              {tab === 2 ? (
                membersEnabled ? (
                  <DataGrid
                    {...memberGridProps}
                    columns={memberColumns}
                    autoHeight
                    disableColumnFilter
                    pageSizeOptions={[10, 20, 50]}
                  />
                ) : (
                  <Box
                    role="status"
                    sx={{ textAlign: "center", py: 5, px: 2.5, color: "text.secondary" }}
                  >
                    <GroupOffRoundedIcon
                      aria-hidden="true"
                      sx={{ fontSize: 48, mb: 1.5, display: "block", mx: "auto" }}
                    />
                    <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
                      Membership can&apos;t be listed yet
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 2, maxWidth: 560, mx: "auto" }}>
                      {compiled.ok
                        ? "This segment does not select contacts."
                        : compiled.reason}{" "}
                      Evaluating it needs a server-side segment compiler, which
                      is not built yet — so no list is shown rather than a partial one.
                    </Typography>
                    <Button variant="outlined" component={RouterLink} to={segment ? editUrl("segments", segment.id) : "#"}>
                      Review conditions
                    </Button>
                  </Box>
                )
              ) : null}
            </Box>
          </>
        )}
      </Show>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        maxWidth="xs"
        fullWidth
        aria-labelledby="delete-segment-show-title"
      >
        <DialogTitle id="delete-segment-show-title">Delete this segment?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete <strong>&quot;{segment?.name}&quot;</strong>? The
            contacts it selects are not affected, but the saved definition is gone. This action
            cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={() => setConfirmDelete(false)}>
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
              if (!segment) return;
              deleteSegment(
                { resource: "segments", id: segment.id },
                {
                  onSuccess: () => {
                    setConfirmDelete(false);
                    list("segments");
                  },
                },
              );
            }}
          >
            {deleteMutation.isPending ? "Deleting…" : "Delete segment"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
