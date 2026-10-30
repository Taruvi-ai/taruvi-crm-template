import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import DriveFileRenameOutlineRoundedIcon from "@mui/icons-material/DriveFileRenameOutlineRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { useState } from "react";

import { FieldRow } from "./FieldRow";
import type { FieldDefinition, FieldGroup } from "./types";
import { UNGROUPED } from "./types";

/** Local copy so this module doesn't reach for a shared helper outside its dir. */
const visuallyHidden = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
} as const;

export type FieldGroupSectionProps = {
  containerId: string;
  /** `null` for the trailing "Ungrouped" section. */
  group: FieldGroup | null;
  fields: FieldDefinition[];
  expanded: boolean;
  onToggleExpanded: (containerId: string) => void;
  reorderEnabled: boolean;
  reorderDisabledReason: string;
  isFirstGroup: boolean;
  isLastGroup: boolean;
  /**
   * Stored `field_group_entries` for this group; `undefined` while unknown or
   * never queried (a group that has never been repeatable cannot have any).
   */
  entryCount?: number;
  onAddField: (containerId: string) => void;
  onEditGroup: (group: FieldGroup) => void;
  onMoveGroup: (group: FieldGroup, delta: -1 | 1) => void;
  onDeleteGroup: (group: FieldGroup) => void;
  onEditField: (field: FieldDefinition) => void;
  onDeleteField: (field: FieldDefinition) => void;
  onToggleFieldEnabled: (field: FieldDefinition, nextEnabled: boolean) => void;
  onMoveField: (field: FieldDefinition, delta: -1 | 1) => void;
  onCopyMergeTag: (field: FieldDefinition) => void;
};

export const FieldGroupSection = ({
  containerId,
  group,
  fields,
  expanded,
  onToggleExpanded,
  reorderEnabled,
  reorderDisabledReason,
  isFirstGroup,
  isLastGroup,
  entryCount,
  onAddField,
  onEditGroup,
  onMoveGroup,
  onDeleteGroup,
  onEditField,
  onDeleteField,
  onToggleFieldEnabled,
  onMoveField,
  onCopyMergeTag,
}: FieldGroupSectionProps) => {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const menuOpen = Boolean(menuAnchor);
  const closeMenu = () => setMenuAnchor(null);

  const isUngrouped = containerId === UNGROUPED;
  const title = group?.name ?? "Ungrouped";
  const panelId = `field-group-panel-${containerId}`;

  const isRepeatable = Boolean(group?.is_repeatable);
  const savedEntries = entryCount ?? 0;
  const itemNoun = group?.item_label?.trim() || "entry";

  /**
   * Deleting the group cascades `field_group_entries` — and, through them, every
   * stored value — away in one silent DB-side sweep. So delete is gated on the
   * live count, not on the flag: a group whose flag was turned *off* still owns
   * its entries, and that is exactly the case where the loss would be invisible.
   */
  const deleteBlockedReason =
    savedEntries > 0
      ? `“${title}” holds ${savedEntries} saved ${savedEntries === 1 ? "entry" : "entries"} across your records. Deleting the group would delete ${savedEntries === 1 ? "it" : "them"} too — remove ${savedEntries === 1 ? "it" : "them"} from the records that use ${savedEntries === 1 ? "it" : "them"} first.`
      : null;

  // Makes an *empty* group a valid drop target — a SortableContext with no items
  // has nothing for the collision detector to hit.
  const { setNodeRef, isOver } = useDroppable({
    id: containerId,
    data: { type: "container", containerId },
  });

  return (
    <Accordion
      expanded={expanded}
      onChange={() => onToggleExpanded(containerId)}
      slots={{ heading: "h2" }}
      sx={{ mb: 1.5 }}
    >
      <AccordionSummary
        expandIcon={<ExpandMoreRoundedIcon />}
        aria-controls={panelId}
        id={`${panelId}-header`}
      >
        <Stack
          direction="row"
          spacing={1.5}
          alignItems="center"
          sx={{ width: "100%", pr: 1, minWidth: 0 }}
        >
          <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
          <Chip
            size="small"
            variant="outlined"
            label={`${fields.length} ${fields.length === 1 ? "field" : "fields"}`}
          />
          {isRepeatable ? (
            <Chip
              size="small"
              color="primary"
              variant="outlined"
              label={
                group?.item_label
                  ? `Multiple entries · ${group.item_label}`
                  : "Multiple entries"
              }
            />
          ) : null}
          {/*
            Flag off but entries still stored: the group looks ordinary while
            real data hangs off it, invisible on every record. Say so rather than
            let it sit as a silent orphan.
          */}
          {!isRepeatable && savedEntries > 0 ? (
            <Tooltip
              title={`Multiple entries is turned off, so these ${savedEntries === 1 ? "values are" : "values are"} hidden on every record. Turn it back on to show them again — nothing was deleted.`}
            >
              <Chip
                size="small"
                color="warning"
                variant="outlined"
                icon={<WarningAmberRoundedIcon fontSize="small" />}
                label={`${savedEntries} hidden ${savedEntries === 1 ? "entry" : "entries"}`}
              />
            </Tooltip>
          ) : null}
          <Box sx={{ flex: 1 }} />
          <Button
            size="small"
            variant="text"
            startIcon={<AddRoundedIcon />}
            sx={{ display: { xs: "none", sm: "inline-flex" } }}
            onClick={(e) => {
              e.stopPropagation();
              onAddField(containerId);
            }}
            onFocus={(e) => e.stopPropagation()}
          >
            Add field
          </Button>
          {group ? (
            <>
              <IconButton
                size="small"
                aria-label={`Actions for the ${title} group`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuAnchor(e.currentTarget);
                }}
                onFocus={(e) => e.stopPropagation()}
              >
                <MoreVertRoundedIcon fontSize="small" />
              </IconButton>
              <Menu
                anchorEl={menuAnchor}
                open={menuOpen}
                onClose={closeMenu}
                onClick={(e) => e.stopPropagation()}
              >
                <MenuItem
                  onClick={() => {
                    closeMenu();
                    onEditGroup(group);
                  }}
                >
                  <ListItemIcon>
                    <DriveFileRenameOutlineRoundedIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary="Edit group" />
                </MenuItem>
                <MenuItem
                  disabled={isFirstGroup}
                  onClick={() => {
                    closeMenu();
                    onMoveGroup(group, -1);
                  }}
                >
                  <ListItemIcon>
                    <ArrowUpwardRoundedIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary="Move group up" />
                </MenuItem>
                <MenuItem
                  disabled={isLastGroup}
                  onClick={() => {
                    closeMenu();
                    onMoveGroup(group, 1);
                  }}
                >
                  <ListItemIcon>
                    <ArrowDownwardRoundedIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary="Move group down" />
                </MenuItem>
                <Tooltip title={deleteBlockedReason ?? ""} placement="left">
                  {/* A disabled MenuItem swallows pointer events, so the tooltip
                      needs a live wrapper. The reason is *also* in the item's
                      secondary text so it isn't hover-only for screen readers. */}
                  <span>
                    <MenuItem
                      disabled={Boolean(deleteBlockedReason)}
                      onClick={() => {
                        closeMenu();
                        onDeleteGroup(group);
                      }}
                      sx={{ color: deleteBlockedReason ? undefined : "error.main" }}
                    >
                      <ListItemIcon>
                        <DeleteRoundedIcon
                          fontSize="small"
                          color={deleteBlockedReason ? "disabled" : "error"}
                        />
                      </ListItemIcon>
                      <ListItemText
                        primary="Delete group"
                        secondary={
                          deleteBlockedReason
                            ? `${savedEntries} saved ${savedEntries === 1 ? `${itemNoun.toLowerCase()} entry` : "entries"} must be removed first`
                            : undefined
                        }
                        slotProps={{
                          secondary: { sx: { whiteSpace: "normal", maxWidth: 260 } },
                        }}
                      />
                    </MenuItem>
                  </span>
                </Tooltip>
              </Menu>
            </>
          ) : null}
        </Stack>
      </AccordionSummary>

      <AccordionDetails id={panelId} sx={{ p: 0 }}>
        {isUngrouped ? (
          <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 1.5 }}>
            These fields aren&apos;t in a group yet. They render after every group
            on the record — drag them into a group, or set one from Edit field.
          </Typography>
        ) : null}

        <TableContainer
          ref={setNodeRef}
          sx={{
            overflowX: "auto",
            bgcolor: isOver ? "action.hover" : undefined,
            transition: "background-color 120ms ease",
          }}
        >
          <Table size="small" aria-label={`${title} fields`}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 48 }}>
                  <Box component="span" sx={visuallyHidden}>
                    Reorder
                  </Box>
                </TableCell>
                <TableCell>Field</TableCell>
                <TableCell sx={{ width: 150, display: { xs: "none", md: "table-cell" } }}>
                  Type
                </TableCell>
                <TableCell sx={{ width: 220, display: { xs: "none", lg: "table-cell" } }}>
                  Merge tag
                </TableCell>
                <TableCell sx={{ width: 110 }}>Visible</TableCell>
                <TableCell align="right" sx={{ width: 64 }}>
                  <Box component="span" sx={visuallyHidden}>
                    Actions
                  </Box>
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <SortableContext
                items={fields.map((f) => f.id)}
                strategy={verticalListSortingStrategy}
              >
                {fields.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <Typography variant="body2" color="text.secondary">
                        No fields in this group yet — drag one here, or use{" "}
                        <strong>Add field</strong>.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  fields.map((field, index) => (
                    <FieldRow
                      key={field.id}
                      field={field}
                      containerId={containerId}
                      reorderEnabled={reorderEnabled}
                      reorderDisabledReason={reorderDisabledReason}
                      isFirst={index === 0}
                      isLast={index === fields.length - 1}
                      onEdit={onEditField}
                      onDelete={onDeleteField}
                      onToggleEnabled={onToggleFieldEnabled}
                      onMove={onMoveField}
                      onCopyMergeTag={onCopyMergeTag}
                    />
                  ))
                )}
              </SortableContext>
            </TableBody>
          </Table>
        </TableContainer>

        <Box sx={{ display: { xs: "flex", sm: "none" }, p: 1.5 }}>
          <Button
            size="small"
            variant="outlined"
            fullWidth
            startIcon={<AddRoundedIcon />}
            onClick={() => onAddField(containerId)}
          >
            Add field to {title}
          </Button>
        </Box>
      </AccordionDetails>
    </Accordion>
  );
};
