/**
 * One instance of a repeatable field group, as a card.
 *
 * **A card, not a sub-accordion.** The group already sits inside an Accordion on
 * the record page; nesting a second one would add a heading level, hide the
 * values behind two clicks, and make the reorder target ambiguous (is the handle
 * moving the row or the section?). A `Paper variant="outlined"` per instance
 * reads as a stack and keeps every value one click from visible.
 *
 * The header is `h4` because the group's `AccordionSummary` is `h3` — skipping
 * from `h3` to `h5`, or repeating `h3`, breaks the outline for a screen-reader
 * user navigating by heading (WCAG 2.4.6 / 1.3.1).
 *
 * Reorder is up/down `IconButton`s, disabled at the ends — the same affordance
 * the group reorder already uses in `FieldGroupSection.tsx:184-199`. No dnd-kit
 * here: two to four cards in one container does not justify a pointer-sensor
 * dependency, and arrows are keyboard-accessible for free.
 */

import { useEffect, useRef, type ReactNode } from "react";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";

export type EntryCardProps = {
  /** `{itemLabel} {n}` — "Location 2". */
  title: string;
  /** `entrySummary()` output — "Austin Texas USA". Empty renders nothing. */
  summary?: string;
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  /** True while a reorder is in flight anywhere in this group. */
  reorderDisabled?: boolean;
  onRemove: () => void;
  isRemoving?: boolean;
  /**
   * Set on the instance the user just added: scrolls it into view and focuses
   * its first control. Without this a new instance paints as an empty card
   * below the fold and reads as a broken Add button.
   */
  autoFocusOnMount?: boolean;
  children: ReactNode;
};

export const EntryCard = ({
  title,
  summary,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  reorderDisabled,
  onRemove,
  isRemoving,
  autoFocusOnMount,
  children,
}: EntryCardProps) => {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoFocusOnMount) return;
    const card = cardRef.current;
    if (!card) return;

    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    card
      .querySelector<HTMLElement>(
        "[data-entry-body] button, [data-entry-body] input, [data-entry-body] textarea, [data-entry-body] select",
      )
      ?.focus();
  }, [autoFocusOnMount]);

  return (
    <Paper ref={cardRef} variant="outlined" sx={{ p: 2 }}>
      <Stack
        direction="row"
        alignItems="flex-start"
        justifyContent="space-between"
        spacing={1}
        sx={{ mb: 1 }}
      >
        <div>
          <Typography variant="subtitle2" component="h4">
            {title}
          </Typography>
          {summary ? (
            <Typography variant="body2" color="text.secondary">
              {summary}
            </Typography>
          ) : null}
        </div>

        <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
          <Tooltip title={`Move ${title} up`}>
            <span>
              <IconButton
                size="small"
                aria-label={`Move ${title} up`}
                disabled={isFirst || reorderDisabled || isRemoving}
                onClick={onMoveUp}
              >
                <ArrowUpwardRoundedIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={`Move ${title} down`}>
            <span>
              <IconButton
                size="small"
                aria-label={`Move ${title} down`}
                disabled={isLast || reorderDisabled || isRemoving}
                onClick={onMoveDown}
              >
                <ArrowDownwardRoundedIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={`Remove ${title}`}>
            <span>
              <IconButton
                size="small"
                color="error"
                aria-label={`Remove ${title}`}
                disabled={isRemoving}
                onClick={onRemove}
              >
                {isRemoving ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  <DeleteOutlineRoundedIcon fontSize="small" />
                )}
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Stack>

      <div data-entry-body>{children}</div>
    </Paper>
  );
};
