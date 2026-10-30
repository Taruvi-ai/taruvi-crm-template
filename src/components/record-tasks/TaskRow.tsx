/**
 * One row in the record Tasks panel.
 *
 * The row is the record's history *and* its task list, because those were
 * always the same `activities` rows. What changes per type is only
 * the leading control and the caption:
 *
 * - `task` / `call` / `meeting` get a completion checkbox and a due-date line.
 * - `note` gets its type icon and a "logged on" line — a note is neither
 *   scheduled nor assigned, so a checkbox there would be a dead control.
 * - `email` / `sms` get the same treatment plus an *Automated* marker: they are
 *   written by other systems through the API, so nobody should read them as
 *   something they can act on or create.
 */

import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import { formatDate, formatDateTime, isOverdue } from "./format";
import {
  TYPE_CHIP_VARIANT,
  TYPE_ICON,
  TYPE_LABEL,
  isCompletableType,
  isSystemType,
  type RecordTask,
} from "./types";

export type TaskRowProps = {
  task: RecordTask;
  /** Already resolved to a display name, or "Unassigned" / "Unknown user". */
  ownerName: string;
  /** Millisecond clock, passed in so a list of rows shares one reading. */
  now: number;
  disabled: boolean;
  onToggle: (task: RecordTask, complete: boolean) => void;
};

const captionFor = (task: RecordTask, ownerName: string): string => {
  const label = TYPE_LABEL[task.type] ?? "Task";

  if (!isCompletableType(task.type)) {
    const logged = `${label} logged ${formatDateTime(task.created_at)}`;
    return task.owner_id ? `${logged} · ${ownerName}` : logged;
  }

  if (task.completed_at) {
    return `Completed ${formatDateTime(task.completed_at)} · ${ownerName}`;
  }

  const when = task.due_at ? `Due ${formatDate(task.due_at)}` : "No due date";
  return `${when} · ${ownerName}`;
};

export const TaskRow = ({
  task,
  ownerName,
  now,
  disabled,
  onToggle,
}: TaskRowProps) => {
  const completable = isCompletableType(task.type);
  const done = Boolean(task.completed_at);
  const overdue = completable && !done && isOverdue(task.due_at, now);
  const Icon = TYPE_ICON[task.type] ?? TYPE_ICON.note;
  const title = task.subject?.trim() || `Untitled ${TYPE_LABEL[task.type] ?? "task"}`;

  return (
    <Stack component="li" direction="row" spacing={1} alignItems="flex-start">
      {completable ? (
        <Checkbox
          checked={done}
          disabled={disabled}
          onChange={(event) => onToggle(task, event.target.checked)}
          slotProps={{
            input: {
              "aria-label": `Mark “${title}” as ${done ? "not complete" : "complete"}`,
            },
          }}
        />
      ) : (
        <Box
          sx={{
            width: 42,
            display: "flex",
            justifyContent: "center",
            pt: 1.25,
          }}
        >
          <Icon fontSize="small" aria-hidden="true" color="action" />
        </Box>
      )}

      <Box sx={{ minWidth: 0, flex: 1, pt: completable ? 1 : 1.25 }}>
        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          sx={{ flexWrap: "wrap", rowGap: 0.5 }}
        >
          <Typography
            variant="body2"
            sx={{
              fontWeight: 600,
              textDecoration: done ? "line-through" : "none",
              color: done ? "text.secondary" : "text.primary",
            }}
          >
            {title}
          </Typography>
          <Chip
            size="small"
            variant={TYPE_CHIP_VARIANT[task.type] ?? "tagBlue"}
            label={TYPE_LABEL[task.type] ?? task.type}
          />
          {overdue ? <Chip size="small" color="error" label="Overdue" /> : null}
          {isSystemType(task.type) ? (
            <Chip size="small" variant="outlined" label="Automated" />
          ) : null}
        </Stack>

        {task.body ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ whiteSpace: "pre-wrap", mt: 0.25 }}
          >
            {task.body}
          </Typography>
        ) : null}

        <Typography
          variant="caption"
          color="text.secondary"
          component="p"
          sx={{ mt: 0.25 }}
        >
          {captionFor(task, ownerName)}
        </Typography>
      </Box>
    </Stack>
  );
};
