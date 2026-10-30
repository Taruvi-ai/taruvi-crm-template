import {
  useState,
  type KeyboardEventHandler,
  type MouseEvent,
  type PointerEventHandler,
} from "react";
import { Link as RouterLink } from "react-router";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import DragIndicatorRoundedIcon from "@mui/icons-material/DragIndicatorRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import { dealEditPath, dealShowPath, EM_DASH } from "../constants";
import type { Deal, PipelineStage } from "../types";
import { formatMoney, initialsOf, type TaskDueState } from "../utils";
import { TaskDueBadge } from "./TaskDueBadge";

export type DealCardProps = {
  deal: Deal;
  contactLabel: string;
  ownerLabel: string;
  task: TaskDueState;
  /** Stages of the current pipeline — the keyboard/tap alternative to dragging. */
  stages: PipelineStage[];
  currentStageId: string | null;
  isMoving?: boolean;
  onMoveToStage: (deal: Deal, stageId: string) => void;
  onDelete: (deal: Deal) => void;
  /** `false` inside the drag preview, which must not register its own sortable. */
  sortable?: boolean;
};

/**
 * One deal on the board (UI_Guidelines §4.9). Card face carries what the team
 * scans for: title, value, primary contact, owner and task urgency.
 *
 * Pointer and keyboard dragging are split on purpose:
 *
 * - **Pointer** listeners sit on the whole `Card`. Users grab the card, not a
 *   6px handle — and in the tool this replaces the whole card drags. Handle-only
 *   dragging read as "the board is broken".
 * - **Keyboard** listeners stay on the handle button, which is the only element
 *   carrying dnd-kit's `attributes` (`role="button"`, `tabIndex`,
 *   `aria-roledescription`). Putting those on the `Card` would make a focusable
 *   button wrap a link and a menu button — nested interactive controls.
 *
 * Splitting them this way also avoids double-activating the sensor, which is
 * what spreading the same `listeners` onto both elements would do.
 *
 * The title `Link` is `draggable={false}`: an anchor is natively draggable, so
 * grabbing the title started an HTML5 *link* drag (a ghost showing the deal URL)
 * that pre-empted dnd-kit entirely and left the card stuck in its column.
 */
export const DealCard = ({
  deal,
  contactLabel,
  ownerLabel,
  task,
  stages,
  currentStageId,
  isMoving = false,
  onMoveToStage,
  onDelete,
  sortable = true,
}: DealCardProps) => {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: deal.id,
    // The drag overlay renders from this payload, so it carries the resolved
    // labels rather than re-querying mid-drag.
    data: {
      type: "deal",
      deal,
      stageId: currentStageId,
      contactLabel,
      ownerLabel,
      task,
    },
    disabled: !sortable,
  });

  /**
   * dnd-kit types its listener map as `Record<string, Function>`, which React's
   * typed handler props reject. Narrow once here rather than casting at each
   * use site.
   */
  const dragListeners = listeners as
    | {
        onPointerDown?: PointerEventHandler<HTMLDivElement>;
        onKeyDown?: KeyboardEventHandler<HTMLButtonElement>;
      }
    | undefined;

  const openMenu = (event: MouseEvent<HTMLElement>) =>
    setMenuAnchor(event.currentTarget);
  const closeMenu = () => setMenuAnchor(null);

  const title = deal.title || "Untitled deal";
  const otherStages = stages.filter((stage) => stage.id !== currentStageId);

  return (
    <Card
      ref={sortable ? setNodeRef : undefined}
      style={
        sortable
          ? { transform: CSS.Translate.toString(transform), transition }
          : undefined
      }
      sx={{
        p: 1.5,
        opacity: isDragging || isMoving ? 0.45 : 1,
        cursor: sortable ? (isDragging ? "grabbing" : "grab") : "default",
        // Without this the browser claims vertical-pan gestures and a touch drag
        // scrolls the column instead of lifting the card.
        touchAction: sortable ? "none" : undefined,
      }}
      // Pointer drag only — see the note above. `attributes` stay on the handle.
      onPointerDown={sortable ? dragListeners?.onPointerDown : undefined}
      aria-busy={isMoving || undefined}
    >
      <Stack direction="row" alignItems="flex-start" spacing={0.5}>
        {sortable ? (
          <IconButton
            size="small"
            aria-label={`Drag ${title} to another stage`}
            sx={{ mt: -0.5, ml: -0.75, cursor: "grab", touchAction: "none" }}
            {...attributes}
            onKeyDown={dragListeners?.onKeyDown}
          >
            <DragIndicatorRoundedIcon fontSize="small" />
          </IconButton>
        ) : null}

        <Typography
          variant="subtitle2"
          component="h3"
          sx={{ flex: 1, lineHeight: 1.35 }}
        >
          <Link component={RouterLink} to={dealShowPath(deal.id)} draggable={false}>
            {title}
          </Link>
        </Typography>

        {sortable ? (
          <IconButton
            size="small"
            aria-label={`Actions for ${title}`}
            aria-haspopup="menu"
            aria-expanded={menuAnchor ? true : undefined}
            onClick={openMenu}
            sx={{ mt: -0.5, mr: -0.75 }}
          >
            <MoreVertRoundedIcon fontSize="small" />
          </IconButton>
        ) : null}
      </Stack>

      <Typography
        variant="subtitle1"
        component="p"
        sx={{ mt: 0.75, fontWeight: 700 }}
      >
        {formatMoney(deal.amount)}
      </Typography>

      <Stack spacing={0.25} sx={{ mt: 0.75 }}>
        <Typography variant="body2" color="text.secondary" noWrap>
          {`Contact: ${contactLabel}`}
        </Typography>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Avatar sx={{ width: 22, height: 22, fontSize: 10 }} aria-hidden="true">
            {ownerLabel === EM_DASH ? "?" : initialsOf(ownerLabel)}
          </Avatar>
          <Typography variant="body2" color="text.secondary" noWrap>
            {ownerLabel === EM_DASH ? "Unassigned" : ownerLabel}
          </Typography>
        </Stack>
      </Stack>

      <Box sx={{ mt: 1 }}>
        <TaskDueBadge state={task} />
      </Box>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={closeMenu}
        slotProps={{ list: { dense: true } }}
      >
        <MenuItem component={RouterLink} to={dealShowPath(deal.id)}>
          <ListItemIcon>
            <OpenInNewRoundedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Open deal</ListItemText>
        </MenuItem>
        <MenuItem component={RouterLink} to={dealEditPath(deal.id)}>
          <ListItemIcon>
            <EditRoundedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Edit deal</ListItemText>
        </MenuItem>

        {otherStages.length > 0 ? <Divider /> : null}
        {otherStages.length > 0 ? (
          <Typography
            variant="caption"
            component="p"
            sx={{ px: 2, py: 0.5, color: "text.secondary" }}
          >
            Move to stage
          </Typography>
        ) : null}
        {otherStages.map((stage) => (
          <MenuItem
            key={stage.id}
            onClick={() => {
              closeMenu();
              onMoveToStage(deal, stage.id);
            }}
          >
            <ListItemText inset>{stage.name}</ListItemText>
          </MenuItem>
        ))}

        <Divider />
        <MenuItem
          onClick={() => {
            closeMenu();
            onDelete(deal);
          }}
        >
          <ListItemIcon>
            <DeleteRoundedIcon fontSize="small" color="error" />
          </ListItemIcon>
          <ListItemText sx={{ color: "error.main" }}>Delete deal</ListItemText>
        </MenuItem>
      </Menu>
    </Card>
  );
};
