/**
 * The type filter — six values, four of which you can also create.
 *
 * This control is the whole reason the composer's picker narrowing is safe. `email` and
 * `sms` are dropped from the *composer* because no user writes one, and it
 * would be easy to drop them from here too by reusing the same list. That would
 * be a data-loss bug wearing a tidiness costume: other systems can write them
 * through the API, and a row nobody can filter to is a row nobody can find.
 *
 * So the list is {@link TASK_TYPES} — all six — and the two automation-written
 * ones are labelled as such **in text**, right where the choice is made. An icon
 * or a colour alone would leave a user reasonably expecting a "New text" button
 * somewhere.
 *
 * Selecting nothing means every type. That is deliberate: the filter never
 * silently subtracts a type the user didn't exclude.
 */

import Checkbox from "@mui/material/Checkbox";
import ListItemText from "@mui/material/ListItemText";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";

import {
  TASK_TYPES,
  TASK_TYPE_LABEL,
  isSystemTaskType,
  isTaskType,
  type TaskType,
} from "./taskTypes";

export type TaskTypeFilterProps = {
  value: TaskType[];
  onChange: (next: TaskType[]) => void;
};

export const TaskTypeFilter = ({ value, onChange }: TaskTypeFilterProps) => (
  <TextField
    select
    size="small"
    label="Type"
    value={value}
    onChange={(event) => {
      // A multiple `Select` hands back an array; the cast is the shape MUI
      // documents for `TextField select` + `multiple`.
      const raw = event.target.value as unknown;
      onChange((Array.isArray(raw) ? raw : [raw]).filter(isTaskType));
    }}
    sx={{ width: { xs: "100%", sm: 190 } }}
    slotProps={{
      inputLabel: { shrink: true },
      select: {
        multiple: true,
        displayEmpty: true,
        // Empty is "everything", never "nothing" — the summary has to say so,
        // or an unfiltered list reads as a broken one.
        renderValue: (selected) => {
          const list = (selected as TaskType[]) ?? [];
          if (list.length === 0) return "All types";
          if (list.length === TASK_TYPES.length) return "All types";
          return list.map((type) => TASK_TYPE_LABEL[type]).join(", ");
        },
      },
    }}
  >
    {TASK_TYPES.map((type) => (
      <MenuItem key={type} value={type}>
        {/*
          The checkbox is the standard multi-select affordance — without it,
          "selected" is a background tint, which is meaning carried by colour
          alone (§3). `tabIndex={-1}` keeps the MenuItem the single tab stop.
        */}
        <Checkbox checked={value.includes(type)} tabIndex={-1} disableRipple />
        <ListItemText
          primary={TASK_TYPE_LABEL[type]}
          secondary={isSystemTaskType(type) ? "Logged automatically" : undefined}
        />
      </MenuItem>
    ))}
  </TextField>
);
