import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Panel, PanelEmpty, PanelError, PanelSkeleton } from "./Panel";
import { formatDate } from "./format";
import { useRecentActivity } from "./hooks";
import type { ActivityType, DashboardActivity } from "./types";

const TYPE_LABEL: Record<ActivityType, string> = {
  call: "Call",
  note: "Note",
  task: "Task",
  email: "Email",
  sms: "SMS",
  meeting: "Meeting",
};

const RECORD_LABEL: Record<DashboardActivity["record_type"], string> = {
  account: "Account",
  contact: "Contact",
  deal: "Deal",
};

const subjectOf = (activity: DashboardActivity): string => {
  const trimmed = activity.subject?.trim();
  if (trimmed) return trimmed;
  return `${TYPE_LABEL[activity.type] ?? "Task"} logged`;
};

/**
 * The latest logged tasks.
 *
 * Activities and tasks are one concept with a type, so the
 * copy here says *Task* throughout. The resource, the table and every
 * identifier stay `activities` — renaming those is a destructive migration for
 * no functional gain.
 *
 * `activities.record_id` is polymorphic with no FK, so the
 * parent record's *name* would cost one lookup per row against three different
 * tables. The row states the record type instead and links nowhere — an honest
 * summary beats a link that might 404 or a fan-out of queries on a summary panel.
 */
export const ActivityFeed = () => {
  const { activities, isLoading, isError, refetch } = useRecentActivity();

  const renderBody = () => {
    if (isLoading) return <PanelSkeleton rows={4} />;

    if (isError) {
      return (
        <PanelError
          body="Recent tasks couldn't be fetched."
          onRetry={() => refetch()}
        />
      );
    }

    if (activities.length === 0) {
      return (
        <PanelEmpty
          heading="No tasks yet"
          body="Tasks, calls, notes and meetings logged against a contact, account or deal show up here."
        />
      );
    }

    return (
      <Stack component="ul" spacing={0} sx={{ listStyle: "none", m: 0, p: 0 }}>
        {activities.map((activity) => (
          <Box
            component="li"
            key={activity.id}
            sx={{
              py: 1.25,
              borderTop: "1px solid",
              borderColor: "divider",
              "&:first-of-type": { borderTop: "none", pt: 0 },
            }}
          >
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {subjectOf(activity)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {TYPE_LABEL[activity.type] ?? "Task"} ·{" "}
              {RECORD_LABEL[activity.record_type] ?? "Record"}
              {activity.created_at ? ` · ${formatDate(activity.created_at)}` : ""}
            </Typography>
          </Box>
        ))}
      </Stack>
    );
  };

  return <Panel title="Recent tasks">{renderBody()}</Panel>;
};
