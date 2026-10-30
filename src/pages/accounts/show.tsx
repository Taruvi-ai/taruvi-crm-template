import { useMemo, useState, type ReactNode } from "react";
import { useDelete, useGo, useShow, useUpdate } from "@refinedev/core";
import { EditButton, RefreshButton, Show } from "@refinedev/mui";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";

import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { DeleteAccountDialog } from "./DeleteAccountDialog";
import { InlineEditField } from "./InlineEditField";
import { RelatedContactsPanel, RelatedDealsPanel } from "./RelatedPanels";
import { LoadFailedState } from "./StateViews";
import {
  buildFieldPatch,
  formatDate,
  isEmptyValue,
  readFieldValue,
  type AccountRecord,
  type FieldDefinition,
} from "./fields";
import { useAccountCounts } from "./useAccountCounts";
import { useAccountFields } from "./useAccountFields";
import { useAccountRelationLabels } from "./useAccountRelationLabels";
import { useAccountContacts, useAccountDeals } from "./useRelatedRecords";
import { RecordTasksPanel } from "../../components";

const RELATED_PAGE_SIZE = 10;

/**
 * Account record — the same anatomy as the contact record: grouped collapsible fields, a Hide Empty Fields toggle,
 * inline editing with `Click to add`, related panels, and the record Tasks panel.
 *
 * Every field on this page comes from `field_definitions` (module=`account`).
 * Nothing is hardcoded, so renaming or hiding a field is a data change.
 */
export const AccountShow = () => {
  const go = useGo();
  const { query, result: account } = useShow<AccountRecord>({
    resource: "accounts",
  });

  const accountId = account?.id ? String(account.id) : undefined;

  const { groups, isLoading: fieldsLoading, isError: fieldsError, refetch: refetchFields } =
    useAccountFields();
  const { ownerLabelFor, industryLabelFor, accountTypeLabelFor, relationLabelFor } =
    useAccountRelationLabels();

  const [tab, setTab] = useState(0);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const contactsQuery = useAccountContacts(accountId, RELATED_PAGE_SIZE);
  const dealsQuery = useAccountDeals(accountId, RELATED_PAGE_SIZE);

  const { mutate: updateAccount } = useUpdate();
  const { mutate: deleteAccount, mutation: deleteMutation } = useDelete();

  const contactsTotal = contactsQuery.result?.total ?? 0;
  const dealsTotal = dealsQuery.result?.total ?? 0;

  // The open-deal count is a grouped aggregate, not a filter over the first page
  // of deals — the delete dialog states a real number or nothing at all.
  const countIds = useMemo(() => (accountId ? [accountId] : []), [accountId]);
  const { openDealCounts, isError: countsFailed } = useAccountCounts(countIds);
  const openDealsTotal =
    countsFailed || !accountId ? undefined : (openDealCounts[accountId] ?? 0);

  /**
   * One field, saved on its own. jsonb fields merge against the record's current
   * `custom_fields` — a PATCH replaces the whole column, so writing one key in
   * isolation would drop the others.
   */
  const saveField = (def: FieldDefinition, value: unknown) =>
    new Promise<void>((resolve, reject) => {
      if (!accountId) {
        reject(new Error("No account loaded"));
        return;
      }
      updateAccount(
        {
          resource: "accounts",
          id: accountId,
          // No auto-update trigger exists — `updated_at` only moves if we set it.
          values: withUpdatedAt(buildFieldPatch(def, value, account?.custom_fields)),
        },
        {
          onSuccess: () => resolve(),
          onError: (error) => reject(error),
        },
      );
    });

  const industry = industryLabelFor(account?.industry_id);
  const accountType = accountTypeLabelFor(account?.account_type_id);

  if (query.isError) {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <LoadFailedState
          what="this account"
          action={
            <Button variant="contained" onClick={() => void query.refetch()}>
              Try again
            </Button>
          }
        />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Show
        canDelete={false}
        title={
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ flexWrap: "wrap" }}>
            <Typography variant="h2" component="h1">
              {query.isLoading ? <Skeleton width={260} /> : account?.name || "Untitled account"}
            </Typography>
            {industry ? <Chip variant="tagBlue" label={industry} /> : null}
            {accountType ? <Chip variant="tagPurple" label={accountType} /> : null}
          </Stack>
        }
        headerButtons={({ editButtonProps, refreshButtonProps }) => (
          <>
            <RefreshButton {...refreshButtonProps} />
            {/* Undefined when the edit route is unavailable to this role. */}
            {editButtonProps ? (
              <EditButton {...editButtonProps} variant="outlined" />
            ) : null}
            {/* Delete never fires straight from a click — UI_Guidelines §4.4. */}
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteRoundedIcon />}
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
          </>
        )}
      >
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {query.isLoading ? (
            <Skeleton width={320} />
          ) : (
            [
              account?.created_at ? `Created ${formatDate(account.created_at)}` : null,
              account?.owner_id ? `Owner: ${ownerLabelFor(account.owner_id) || "Unknown team member"}` : "Unassigned",
              account?.phone || null,
            ]
              .filter(Boolean)
              .join(" · ")
          )}
        </Typography>

        <Divider sx={{ mb: 2 }} />

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(320px, 1fr)" },
            gap: 3,
            alignItems: "start",
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Tabs
              value={tab}
              onChange={(_event, next) => setTab(next)}
              aria-label="Account sections"
              variant="scrollable"
              scrollButtons="auto"
              sx={{ mb: 2 }}
            >
              <Tab label="Details" id="account-tab-0" aria-controls="account-panel-0" />
              <Tab
                label={`Contacts (${contactsTotal})`}
                id="account-tab-1"
                aria-controls="account-panel-1"
              />
              <Tab
                label={`Deals (${dealsTotal})`}
                id="account-tab-2"
                aria-controls="account-panel-2"
              />
            </Tabs>

            <TabPanel index={0} value={tab}>
              <DetailsPanel
                account={account}
                groups={groups}
                hideEmpty={hideEmpty}
                onToggleHideEmpty={setHideEmpty}
                isLoading={query.isLoading || fieldsLoading}
                isError={fieldsError}
                onRetryFields={refetchFields}
                relationLabelFor={relationLabelFor}
                onSaveField={saveField}
              />
            </TabPanel>

            <TabPanel index={1} value={tab}>
              <RelatedContactsPanel
                rows={contactsQuery.result?.data ?? []}
                total={contactsTotal}
                pageSize={RELATED_PAGE_SIZE}
                isLoading={contactsQuery.query.isLoading}
                isError={contactsQuery.query.isError}
                onRetry={() => void contactsQuery.query.refetch()}
              />
            </TabPanel>

            <TabPanel index={2} value={tab}>
              <RelatedDealsPanel
                rows={dealsQuery.result?.data ?? []}
                total={dealsTotal}
                pageSize={RELATED_PAGE_SIZE}
                isLoading={dealsQuery.query.isLoading}
                isError={dealsQuery.query.isError}
                onRetry={() => void dealsQuery.query.refetch()}
              />
            </TabPanel>
          </Box>

          {accountId ? (
            <RecordTasksPanel recordType="account" recordId={accountId} />
          ) : null}
        </Box>
      </Show>

      <DeleteAccountDialog
        open={confirmDelete}
        accountName={account?.name ?? "this account"}
        contactCount={contactsTotal}
        dealCount={openDealsTotal}
        isDeleting={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          if (!accountId) return;
          deleteAccount(
            { resource: "accounts", id: accountId },
            {
              onSuccess: () => {
                setConfirmDelete(false);
                go({ to: "/accounts" });
              },
              onError: () => setConfirmDelete(false),
            },
          );
        }}
      />
    </Box>
  );
};

/* ------------------------------------------------------------------ panels */

const TabPanel = ({
  index,
  value,
  children,
}: {
  index: number;
  value: number;
  children: ReactNode;
}) => (
  <Box
    role="tabpanel"
    hidden={value !== index}
    id={`account-panel-${index}`}
    aria-labelledby={`account-tab-${index}`}
  >
    {value === index ? children : null}
  </Box>
);

type DetailsPanelProps = {
  account?: AccountRecord;
  groups: ReturnType<typeof useAccountFields>["groups"];
  hideEmpty: boolean;
  onToggleHideEmpty: (next: boolean) => void;
  isLoading: boolean;
  isError: boolean;
  onRetryFields: () => void;
  relationLabelFor: (def: FieldDefinition, value: unknown) => string | undefined;
  onSaveField: (def: FieldDefinition, value: unknown) => Promise<void>;
};

const DetailsPanel = ({
  account,
  groups,
  hideEmpty,
  onToggleHideEmpty,
  isLoading,
  isError,
  onRetryFields,
  relationLabelFor,
  onSaveField,
}: DetailsPanelProps) => {
  if (isLoading) {
    return (
      <Stack spacing={1.5} aria-busy="true" aria-label="Loading account fields">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} variant="text" height={32} />
        ))}
      </Stack>
    );
  }

  if (isError) {
    return (
      <LoadFailedState
        what="the account fields"
        action={
          <Button variant="contained" onClick={onRetryFields}>
            Try again
          </Button>
        }
      />
    );
  }

  const hiddenCount = groups
    .flatMap((group) => group.fields)
    .filter((def) => isEmptyValue(readFieldValue(account, def), def)).length;

  return (
    <Box>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ mb: 1, flexWrap: "wrap", rowGap: 1 }}
      >
        <FormControlLabel
          control={
            <Switch
              checked={hideEmpty}
              onChange={(event) => onToggleHideEmpty(event.target.checked)}
            />
          }
          label="Hide empty fields"
        />
        <Typography variant="body2" color="text.secondary" aria-live="polite">
          {hideEmpty
            ? `${hiddenCount} empty ${hiddenCount === 1 ? "field" : "fields"} hidden`
            : `${hiddenCount} of ${groups.flatMap((group) => group.fields).length} fields are empty`}
        </Typography>
      </Stack>

      {groups.map((group) => {
        const visible = hideEmpty
          ? group.fields.filter((def) => !isEmptyValue(readFieldValue(account, def), def))
          : group.fields;

        if (visible.length === 0) return null;

        return (
          <Accordion key={group.id ?? group.name} defaultExpanded disableGutters>
            <AccordionSummary
              expandIcon={<ExpandMoreRoundedIcon />}
              aria-controls={`group-${group.id ?? "other"}-content`}
              id={`group-${group.id ?? "other"}-header`}
            >
              <Typography
                component="h2"
                sx={{
                  fontFamily: "Quicksand",
                  fontWeight: 600,
                  fontSize: 13,
                  letterSpacing: "0.05em",
                  textTransform: "none",
                  color: "text.secondary",
                }}
              >
                {group.name}
              </Typography>
            </AccordionSummary>
            <AccordionDetails id={`group-${group.id ?? "other"}-content`}>
              {visible.map((def) => (
                <InlineEditField
                  key={def.id}
                  def={def}
                  value={readFieldValue(account, def)}
                  relationLabel={relationLabelFor(def, readFieldValue(account, def))}
                  onSave={onSaveField}
                  disabled={!account}
                />
              ))}
            </AccordionDetails>
          </Accordion>
        );
      })}
    </Box>
  );
};
