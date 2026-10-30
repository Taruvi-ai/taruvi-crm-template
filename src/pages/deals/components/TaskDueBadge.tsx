import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import type { TaskDueState } from "../utils";

const CHIP_COLOR: Record<
  TaskDueState["urgency"],
  "error" | "warning" | "info" | "default"
> = {
  overdue: "error",
  today: "warning",
  soon: "info",
  later: "default",
  none: "default",
};

/**
 * Task urgency on a deal card, derived from `activities`
 * (`record_type='deal'`, `type='task'`, `due_at`).
 *
 * Colour is a second channel only — the chip always spells out the state
 * ("Overdue Mar 03", "Due today", "No task"), so urgency survives for anyone who
 * can't separate the hues (§3).
 */
export const TaskDueBadge = ({ state }: { state: TaskDueState }) => {
  const chip = (
    <Chip
      size="small"
      label={state.label}
      color={CHIP_COLOR[state.urgency]}
      variant={state.urgency === "none" ? "outlined" : "filled"}
    />
  );

  return state.urgency === "none" ? (
    chip
  ) : (
    <Tooltip title={state.description}>{chip}</Tooltip>
  );
};
