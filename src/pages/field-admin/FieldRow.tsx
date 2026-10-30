import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import DragIndicatorRoundedIcon from "@mui/icons-material/DragIndicatorRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";

import {
  type FieldDefinition,
  SYSTEM_DELETE_REASON,
  canDeleteField,
  fieldTypeLabel,
} from "./types";

export type FieldRowProps = {
  field: FieldDefinition;
  containerId: string;
  reorderEnabled: boolean;
  /** Why reordering is off, shown on the disabled handle. */
  reorderDisabledReason: string;
  isFirst: boolean;
  isLast: boolean;
  onEdit: (field: FieldDefinition) => void;
  onDelete: (field: FieldDefinition) => void;
  onToggleEnabled: (field: FieldDefinition, nextEnabled: boolean) => void;
  onMove: (field: FieldDefinition, delta: -1 | 1) => void;
  onCopyMergeTag: (field: FieldDefinition) => void;
};

export const FieldRow = ({
  field,
  containerId,
  reorderEnabled,
  reorderDisabledReason,
  isFirst,
  isLast,
  onEdit,
  onDelete,
  onToggleEnabled,
  onMove,
  onCopyMergeTag,
}: FieldRowProps) => {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const menuOpen = Boolean(menuAnchor);
  const closeMenu = () => setMenuAnchor(null);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: field.id,
    disabled: !reorderEnabled,
    data: { type: "field", containerId },
  });

  const deletable = canDeleteField(field);

  return (
    <TableRow
      ref={setNodeRef}
      sx={{
        transform: CSS.Translate.toString(transform),
        transition,
        position: "relative",
        zIndex: isDragging ? 2 : "auto",
        bgcolor: isDragging ? "action.selected" : undefined,
        outline: isDragging ? "2px dashed" : "none",
        outlineColor: "primary.main",
        outlineOffset: "-2px",
      }}
    >
      <TableCell sx={{ width: 48 }}>
        <Tooltip title={reorderEnabled ? "Drag to reorder" : reorderDisabledReason}>
          {/* span keeps the tooltip reachable while the button is disabled */}
          <Box component="span" sx={{ display: "inline-flex" }}>
            <IconButton
              size="small"
              aria-label={`Reorder ${field.label}`}
              disabled={!reorderEnabled}
              sx={{ cursor: reorderEnabled ? "grab" : "not-allowed" }}
              {...attributes}
              {...listeners}
            >
              <DragIndicatorRoundedIcon fontSize="small" />
            </IconButton>
          </Box>
        </Tooltip>
      </TableCell>

      <TableCell>
        <Stack spacing={0.5} sx={{ minWidth: 0 }}>
          <Typography
            variant="body2"
            noWrap
            sx={{ fontWeight: 600 }}
            title={field.label}
          >
            {field.label}
          </Typography>
          <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", rowGap: 0.5 }}>
            <Chip
              size="small"
              variant={field.source === "system" ? "tagBlue" : "tagGreen"}
              label={field.source === "system" ? "System" : "Custom"}
            />
            {field.is_required ? (
              <Chip size="small" variant="outlined" color="primary" label="Required" />
            ) : null}
            {!field.is_enabled ? (
              <Chip size="small" variant="outlined" label="Hidden" />
            ) : null}
          </Stack>
        </Stack>
      </TableCell>

      <TableCell sx={{ width: 150, display: { xs: "none", md: "table-cell" } }}>
        <Typography variant="body2" noWrap>
          {fieldTypeLabel(field.field_type)}
        </Typography>
      </TableCell>

      <TableCell sx={{ width: 220, display: { xs: "none", lg: "table-cell" } }}>
        {field.merge_tag ? (
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minWidth: 0 }}>
            <Typography
              component="code"
              variant="body2"
              noWrap
              sx={{ fontFamily: "monospace" }}
              title={field.merge_tag}
            >
              {field.merge_tag}
            </Typography>
            <IconButton
              size="small"
              aria-label={`Copy merge tag for ${field.label}`}
              onClick={() => onCopyMergeTag(field)}
            >
              <ContentCopyRoundedIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Stack>
        ) : (
          <Tooltip title="Excluded from merge tags — this field holds sensitive data.">
            <Typography variant="body2" color="text.secondary">
              —
            </Typography>
          </Tooltip>
        )}
      </TableCell>

      <TableCell sx={{ width: 110 }}>
        <Switch
          size="small"
          checked={field.is_enabled}
          onChange={(e) => onToggleEnabled(field, e.target.checked)}
          slotProps={{
            input: {
              "aria-label": `${field.is_enabled ? "Hide" : "Show"} ${field.label} on every record`,
            },
          }}
        />
      </TableCell>

      <TableCell align="right" sx={{ width: 64 }}>
        <IconButton
          size="small"
          aria-label={`Actions for ${field.label}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(e) => setMenuAnchor(e.currentTarget)}
        >
          <MoreVertRoundedIcon fontSize="small" />
        </IconButton>
        <Menu anchorEl={menuAnchor} open={menuOpen} onClose={closeMenu}>
          <MenuItem
            onClick={() => {
              closeMenu();
              onEdit(field);
            }}
          >
            <ListItemIcon>
              <EditRoundedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary="Edit field"
              secondary={
                field.source === "system"
                  ? "Rename, group, require or hide"
                  : "Also moves it between groups"
              }
            />
          </MenuItem>

          <MenuItem
            disabled={!reorderEnabled || isFirst}
            onClick={() => {
              closeMenu();
              onMove(field, -1);
            }}
          >
            <ListItemIcon>
              <ArrowUpwardRoundedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary="Move up" />
          </MenuItem>

          <MenuItem
            disabled={!reorderEnabled || isLast}
            onClick={() => {
              closeMenu();
              onMove(field, 1);
            }}
          >
            <ListItemIcon>
              <ArrowDownwardRoundedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary="Move down" />
          </MenuItem>

          {/*
            The reason lives in visible secondary text rather than a tooltip on
            a wrapper: a `<span>` between `<Menu>` and `<MenuItem>` breaks
            MenuList's arrow-key navigation, and a tooltip is not an accessible
            name anyway.
          */}
          <MenuItem
            disabled={!deletable}
            onClick={() => {
              closeMenu();
              onDelete(field);
            }}
            sx={{ color: deletable ? "error.main" : undefined }}
          >
            <ListItemIcon>
              <DeleteRoundedIcon
                fontSize="small"
                color={deletable ? "error" : "disabled"}
              />
            </ListItemIcon>
            <ListItemText
              primary="Delete field"
              secondary={deletable ? undefined : SYSTEM_DELETE_REASON}
              slotProps={{
                secondary: { sx: { whiteSpace: "normal", maxWidth: 260 } },
              }}
            />
          </MenuItem>
        </Menu>
      </TableCell>
    </TableRow>
  );
};
