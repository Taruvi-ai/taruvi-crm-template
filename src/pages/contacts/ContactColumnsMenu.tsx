/**
 * The gear menu that makes the contacts list columns user-configurable.
 *
 * The choice is per-browser rather than per-user because there is no
 * user-preferences table; `localStorage` keeps it across visits,
 * which is what the list-page judgment note in UI_Guidelines §4.1 asks for.
 */

import { useState } from "react";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";

export type ColumnChoice = {
  field: string;
  label: string;
  /** Name and Email always stay — a row with neither is unusable. */
  locked?: boolean;
};

export type ContactColumnsMenuProps = {
  choices: ColumnChoice[];
  visible: Record<string, boolean>;
  onToggle: (field: string) => void;
  onReset: () => void;
};

export const ContactColumnsMenu = ({
  choices,
  visible,
  onToggle,
  onReset,
}: ContactColumnsMenuProps) => {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = Boolean(anchor);

  return (
    <>
      <Tooltip title="Choose columns">
        <IconButton
          aria-label="Choose columns"
          aria-haspopup="true"
          aria-expanded={open}
          aria-controls={open ? "contacts-column-menu" : undefined}
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <SettingsRoundedIcon />
        </IconButton>
      </Tooltip>

      <Menu
        id="contacts-column-menu"
        anchorEl={anchor}
        open={open}
        onClose={() => setAnchor(null)}
      >
        {choices.map((choice) => (
          <MenuItem
            key={choice.field}
            onClick={() => onToggle(choice.field)}
            disabled={choice.locked}
          >
            <Checkbox
              checked={choice.locked ? true : Boolean(visible[choice.field])}
              disabled={choice.locked}
              tabIndex={-1}
              disableRipple
              inputProps={{ "aria-label": `Show the ${choice.label} column` }}
            />
            <ListItemText
              primary={choice.label}
              secondary={choice.locked ? "Always shown" : undefined}
            />
          </MenuItem>
        ))}
        <Divider />
        <MenuItem disableRipple sx={{ justifyContent: "flex-end" }}>
          <Button
            size="small"
            variant="text"
            onClick={() => {
              onReset();
              setAnchor(null);
            }}
          >
            Reset to default
          </Button>
        </MenuItem>
      </Menu>
    </>
  );
};
