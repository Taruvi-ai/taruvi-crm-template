import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { List } from "@refinedev/mui";
import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";

import { useLookup, type LookupResource } from "../../hooks/useLookup";
import { DEFAULT_LOOKUP, LOOKUPS, isLookupResource } from "./config";
import { LookupPanel } from "./LookupPanel";

const PANEL_ID = "picklist-panel";
const tabId = (resource: LookupResource) => `picklist-tab-${resource}`;

/**
 * Tabs labelled `Label (count)`. One `useLookup` per list in a fixed order —
 * the same query keys each panel uses, so opening a tab costs no new request.
 */
const TabsWithCounts = ({
  active,
  onSelect,
}: {
  active: LookupResource;
  onSelect: (resource: LookupResource) => void;
}) => {
  const dealStatuses = useLookup("deal_statuses");
  const industries = useLookup("industries");
  const leadSources = useLookup("lead_sources");
  const accountTypes = useLookup("account_types");
  const dealRoles = useLookup("deal_roles");

  const byResource: Record<LookupResource, { count: number; ready: boolean }> = {
    deal_statuses: { count: dealStatuses.items.length, ready: !dealStatuses.isLoading && !dealStatuses.isError },
    industries: { count: industries.items.length, ready: !industries.isLoading && !industries.isError },
    lead_sources: { count: leadSources.items.length, ready: !leadSources.isLoading && !leadSources.isError },
    account_types: { count: accountTypes.items.length, ready: !accountTypes.isLoading && !accountTypes.isError },
    deal_roles: { count: dealRoles.items.length, ready: !dealRoles.isLoading && !dealRoles.isError },
  };

  return (
    <Tabs
      value={active}
      onChange={(_event, value: LookupResource) => onSelect(value)}
      aria-label="Pick list"
      variant="scrollable"
      allowScrollButtonsMobile
    >
      {LOOKUPS.map((lookup) => {
        const { count, ready } = byResource[lookup.resource];
        return (
          <Tab
            key={lookup.resource}
            value={lookup.resource}
            id={tabId(lookup.resource)}
            aria-controls={PANEL_ID}
            label={ready ? `${lookup.label} (${count})` : lookup.label}
          />
        );
      })}
    </Tabs>
  );
};

/**
 * Admin → Pick lists (`/settings/picklists`, `docs/spec.md` §G.2).
 *
 * One page, a tab per lookup table. The active tab lives in `?list=` so a link
 * or a refresh lands on the same list.
 */
export const PicklistsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const listParam = searchParams.get("list");
  const active: LookupResource = isLookupResource(listParam) ? listParam : DEFAULT_LOOKUP;

  const selectTab = useCallback(
    (resource: LookupResource) =>
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set("list", resource);
          return next;
        },
        { replace: true },
      ),
    [setSearchParams],
  );

  const config = LOOKUPS.find((lookup) => lookup.resource === active) ?? LOOKUPS[0];

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <List
        resource={active}
        canCreate={false}
        title={
          <Typography variant="h2" component="h1">
            Pick lists
          </Typography>
        }
      >
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          The values people choose from on deals, accounts and contacts. Changes apply to
          everyone straight away.
        </Typography>

        <TabsWithCounts active={active} onSelect={selectTab} />

        <Box
          role="tabpanel"
          id={PANEL_ID}
          aria-labelledby={tabId(active)}
          sx={{ pt: 2 }}
        >
          {/* Keyed so per-list edit state (rename, add input) resets on switch. */}
          <LookupPanel key={config.resource} config={config} />
        </Box>
      </List>
    </Box>
  );
};
