import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { ActivityFeed } from "./ActivityFeed";
import { PipelineBreakdown } from "./PipelineBreakdown";
import { RecentContacts } from "./RecentContacts";
import { StatCard } from "./StatCard";
import { ACCOUNTS_PATH, CONTACTS_PATH, DEALS_PATH } from "./constants";
import { formatMoney, formatNumber } from "./format";
import { useAccountCount, useContactCount, useDealStatusRollup } from "./hooks";

/**
 * The CRM's landing page.
 *
 * Deliberately narrow. The cards and the stage breakdown answer "how big is my
 * book, and where are the deals sitting" and link out to the full lists.
 */
export const Dashboard = () => {
  const contacts = useContactCount();
  const accounts = useAccountCount();
  const deals = useDealStatusRollup();

  const openCount = deals.countFor("open");
  const openValue = deals.amountFor("open");
  const wonCount = deals.countFor("won");
  const lostCount = deals.countFor("lost");

  const dealCaption =
    wonCount === null || lostCount === null
      ? undefined
      : `${formatNumber(wonCount)} won · ${formatNumber(lostCount)} lost`;

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="h2" component="h1">
        Dashboard
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>
        Your CRM at a glance.
      </Typography>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "repeat(2, minmax(0, 1fr))",
            lg: "repeat(4, minmax(0, 1fr))",
          },
          gap: 2,
          mb: 3,
        }}
      >
        <StatCard
          label="Contacts"
          value={contacts.count === null ? null : formatNumber(contacts.count)}
          isLoading={contacts.isLoading}
          to={CONTACTS_PATH}
        />
        <StatCard
          label="Accounts"
          value={accounts.count === null ? null : formatNumber(accounts.count)}
          isLoading={accounts.isLoading}
          to={ACCOUNTS_PATH}
        />
        <StatCard
          label="Open deals"
          value={openCount === null ? null : formatNumber(openCount)}
          caption={dealCaption}
          isLoading={deals.isLoading}
          to={DEALS_PATH}
        />
        <StatCard
          label="Open deal value"
          value={openValue === null ? null : formatMoney(openValue)}
          caption="Total amount on open deals"
          isLoading={deals.isLoading}
          to={DEALS_PATH}
        />
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 2fr) minmax(0, 1fr)" },
          gap: 3,
          alignItems: "start",
        }}
      >
        <PipelineBreakdown />

        <Stack spacing={3}>
          <RecentContacts />
          <ActivityFeed />
        </Stack>
      </Box>
    </Box>
  );
};
