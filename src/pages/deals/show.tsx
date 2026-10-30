import { useMemo, useState } from "react";
import { useDelete, useList, useNavigation, useShow } from "@refinedev/core";
import type { CrudFilter } from "@refinedev/core";
import { EditButton, Show } from "@refinedev/mui";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import {
  ACTIVITIES_RESOURCE,
  DEALS_RESOURCE,
  DEAL_CONTACTS_RESOURCE,
  EM_DASH,
  dealOutcomeChipColor,
} from "./constants";
import { useDealStatuses, useLookup } from "../../hooks/useLookup";
import { recordIdFilter } from "../../utils/crudFilters";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { DealContactsPanel } from "./components/DealContactsPanel";
import { DealFieldsSection } from "./components/DealFieldsSection";
import { useDealFieldSchema } from "./hooks/useDealFieldSchema";
import { useAccountLookup, useContactLookup } from "./hooks/useLookups";
import { useOwnerDirectory } from "./hooks/useOwnerDirectory";
import { useAllStages, usePipelines } from "./hooks/usePipelineData";
import type { Deal } from "./types";
import { formatDateTime, formatMoney, uniqueIds } from "./utils";
import { RecordTasksPanel } from "../../components";

/**
 * The deal record.
 *
 * Fields are rendered from `field_definitions`, not from a hardcoded list, so
 * the page reflects whatever has been configured (38 deal fields as
 * seeded). Tabs carry the related records: linked contacts with their role, and
 * the shared record Tasks panel.
 */
export const DealShow = () => {
  const { result: deal, query } = useShow<Deal>({ resource: DEALS_RESOURCE });
  const { list } = useNavigation();

  const [tab, setTab] = useState(0);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { mutate: deleteDeal, mutation: deleteMutation } = useDelete();

  const schema = useDealFieldSchema();
  const owners = useOwnerDirectory();
  const statuses = useDealStatuses();
  const leadSources = useLookup("lead_sources");
  const allStages = useAllStages();
  const { pipelines } = usePipelines();

  const contactIds = uniqueIds([deal?.primary_contact_id]);
  const accountIds = uniqueIds([deal?.account_id]);
  const { nameOf: contactNameOf } = useContactLookup(contactIds);
  const { nameOf: accountNameOf } = useAccountLookup(accountIds);

  const countFilters = useMemo<CrudFilter[]>(
    () =>
      deal?.id
        ? [{ field: "deal_id", operator: "eq", value: deal.id }]
        : [],
    [deal?.id],
  );

  const { result: contactCountResult } = useList({
    resource: DEAL_CONTACTS_RESOURCE,
    filters: countFilters,
    pagination: { currentPage: 1, pageSize: 1 },
    queryOptions: { enabled: Boolean(deal?.id) },
  });

  /** Every task on this deal, of every type — the tab count. */
  const taskCountFilters = useMemo<CrudFilter[]>(
    () =>
      deal?.id
        ? [
            { field: "record_type", operator: "eq", value: "deal" },
            recordIdFilter(deal.id),
          ]
        : [],
    [deal?.id],
  );

  const { result: taskCountResult } = useList({
    resource: ACTIVITIES_RESOURCE,
    filters: taskCountFilters,
    pagination: { currentPage: 1, pageSize: 1 },
    queryOptions: { enabled: Boolean(deal?.id) },
  });

  const pipelineName = deal?.pipeline_id
    ? (pipelines.find((pipeline) => pipeline.id === deal.pipeline_id)?.name ??
      "Unknown pipeline")
    : "No pipeline";
  const stageName = deal?.stage_id
    ? (allStages.get(deal.stage_id)?.name ?? "Unknown stage")
    : "No stage";

  const resolveRelation = useMemo(
    () => (columnName: string, id: string) => {
      switch (columnName) {
        case "pipeline_id":
          return pipelines.find((pipeline) => pipeline.id === id)?.name ?? EM_DASH;
        case "stage_id":
          return allStages.get(id)?.name ?? EM_DASH;
        case "owner_id":
          return owners.nameOf(id);
        case "status_id":
          return statuses.labelFor(id) || EM_DASH;
        case "lead_source_id":
          return leadSources.labelFor(id) || EM_DASH;
        case "primary_contact_id":
          return contactNameOf(id);
        case "account_id":
          return accountNameOf(id);
        default:
          return EM_DASH;
      }
    },
    [
      accountNameOf,
      allStages,
      contactNameOf,
      leadSources,
      owners,
      pipelines,
      statuses,
    ],
  );

  const title = deal?.title || "Deal";

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Show
        isLoading={query.isLoading}
        title={
          <Stack
            direction="row"
            spacing={1.5}
            alignItems="center"
            sx={{ flexWrap: "wrap", rowGap: 1 }}
          >
            <Typography variant="h2" component="h1">
              {title}
            </Typography>
            {deal ? (
              // Name from the pick list, colour from its outcome.
              <Chip
                label={statuses.labelFor(deal.status_id) || "No status"}
                color={dealOutcomeChipColor(statuses.outcomeOf(deal.status_id))}
              />
            ) : null}
          </Stack>
        }
        headerButtons={
          <Stack direction="row" spacing={1}>
            <EditButton variant="outlined" />
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteRoundedIcon />}
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
          </Stack>
        }
      >
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {[
            formatMoney(deal?.amount, { precise: true }),
            pipelineName,
            stageName,
            `Owner: ${owners.nameOf(deal?.owner_id)}`,
            `Updated ${formatDateTime(deal?.updated_at)}`,
          ].join(" · ")}
        </Typography>

        <Tabs
          value={tab}
          onChange={(_event, next: number) => setTab(next)}
          aria-label="Deal sections"
          sx={{ mb: 3 }}
        >
          <Tab
            label="Overview"
            id="deal-tab-overview"
            aria-controls="deal-panel-overview"
          />
          <Tab
            label={`Contacts (${contactCountResult?.total ?? 0})`}
            id="deal-tab-contacts"
            aria-controls="deal-panel-contacts"
          />
          <Tab
            label={`Tasks (${taskCountResult?.total ?? 0})`}
            id="deal-tab-tasks"
            aria-controls="deal-panel-tasks"
          />
        </Tabs>

        {tab === 0 ? (
          <Box
            role="tabpanel"
            id="deal-panel-overview"
            aria-labelledby="deal-tab-overview"
          >
            <FormControlLabel
              sx={{ mb: 2 }}
              control={
                <Switch
                  checked={hideEmpty}
                  onChange={(event) => setHideEmpty(event.target.checked)}
                />
              }
              label="Hide empty fields"
            />
            <DealFieldsSection
              sections={schema.sections}
              deal={deal}
              isLoading={schema.isLoading || query.isLoading}
              hideEmpty={hideEmpty}
              resolveRelation={resolveRelation}
            />
          </Box>
        ) : null}

        {tab === 1 ? (
          <Box
            role="tabpanel"
            id="deal-panel-contacts"
            aria-labelledby="deal-tab-contacts"
          >
            {deal ? <DealContactsPanel dealId={deal.id} /> : null}
          </Box>
        ) : null}

        {tab === 2 ? (
          <Box
            role="tabpanel"
            id="deal-panel-tasks"
            aria-labelledby="deal-tab-tasks"
          >
            {deal ? (
              <RecordTasksPanel
                recordType="deal"
                recordId={deal.id}
                variant="plain"
              />
            ) : null}
          </Box>
        ) : null}
      </Show>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete "${title}"?`}
        confirmLabel="Delete deal"
        isPending={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          if (!deal) return;
          deleteDeal(
            {
              resource: DEALS_RESOURCE,
              id: deal.id,
              successNotification: () => ({
                message: `"${title}" deleted`,
                type: "success",
              }),
            },
            {
              onSuccess: () => {
                setConfirmDelete(false);
                list(DEALS_RESOURCE);
              },
            },
          );
        }}
      >
        Are you sure you want to delete <strong>"{title}"</strong>? Its linked
        contacts and task history go with it. This action cannot be undone.
      </ConfirmDialog>
    </Box>
  );
};

export default DealShow;
