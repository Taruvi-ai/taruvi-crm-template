import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";

import {
  channelOption,
  subscriptionStatusOption,
  type MarketingChannel,
  type SubscriptionStatus,
} from "../types";

/**
 * Marketing channel (`lists.type`) is a **category**, so it uses the pastel tag
 * rotation rather than a status colour — a channel is not a severity
 * (UI_Guidelines.md §2).
 */
export const ChannelChip = ({
  value,
  size = "small",
}: {
  value?: MarketingChannel | string | null;
  size?: "small" | "medium";
}) => {
  const option = channelOption(value);
  if (!option) return <span aria-hidden="true">—</span>;

  return <Chip variant={option.chipVariant} size={size} label={option.label} />;
};

/**
 * Every channel a list collects consent for. A list can carry more than one, so
 * this is the default renderer — `ChannelChip` stays for the single-channel
 * case (a subscription row belongs to one channel at a time).
 */
export const ChannelChips = ({
  values,
  size = "small",
}: {
  values: MarketingChannel[];
  size?: "small" | "medium";
}) => {
  if (values.length === 0) return <span aria-hidden="true">—</span>;

  return (
    <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
      {values.map((value) => (
        <ChannelChip key={value} value={value} size={size} />
      ))}
    </Stack>
  );
};

/**
 * Subscription status (`list_subscriptions.status`) — consent state, so it does
 * carry severity. Always a labelled chip, never a bare colour (§3).
 */
export const SubscriptionStatusChip = ({
  value,
  size = "small",
}: {
  value?: SubscriptionStatus | string | null;
  size?: "small" | "medium";
}) => {
  const option = subscriptionStatusOption(value);
  if (!option) return <span aria-hidden="true">—</span>;

  return (
    <Tooltip title={option.help}>
      <Chip color={option.color} size={size} label={option.label} />
    </Tooltip>
  );
};
