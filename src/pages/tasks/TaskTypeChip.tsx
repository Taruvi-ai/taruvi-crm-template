/**
 * The type chip — one per row in the Tasks list, and the read-only type on a
 * system-written record.
 *
 * A chip rather than plain text because §4.7 says a categorical column is a
 * chip, and the pastel `tag*` rotation rather than a status colour because a
 * type is a *category*, not a severity (UI_Guidelines §2). Colour never carries
 * the meaning alone: the chip always spells the type out.
 *
 * `email` and `sms` get an accessible name that says where they came from, so
 * the "you didn't write this" fact isn't left to a hover.
 */

import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";

import {
  SYSTEM_TYPE_EXPLANATION,
  TASK_TYPE_CHIP_VARIANT,
  isSystemTaskType,
  isTaskType,
  taskTypeLabel,
} from "./taskTypes";

export type TaskTypeChipProps = {
  /** A raw `activities.type`. An unrecognised value still renders, legibly. */
  type: string;
  size?: "small" | "medium";
};

export const TaskTypeChip = ({ type, size = "small" }: TaskTypeChipProps) => {
  const label = taskTypeLabel(type);
  const system = isSystemTaskType(type);

  return (
    <Tooltip title={system ? SYSTEM_TYPE_EXPLANATION : label}>
      <Chip
        size={size}
        // An unknown type falls back to a neutral outline rather than borrowing
        // another type's colour.
        variant={isTaskType(type) ? TASK_TYPE_CHIP_VARIANT[type] : "outlined"}
        label={label}
        aria-label={system ? `${label}, logged automatically` : label}
      />
    </Tooltip>
  );
};
