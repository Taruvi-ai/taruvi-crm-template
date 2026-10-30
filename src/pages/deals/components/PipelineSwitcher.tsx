import { useState, type MouseEvent } from "react";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import DriveFileRenameOutlineRoundedIcon from "@mui/icons-material/DriveFileRenameOutlineRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import { NO_PIPELINE } from "../constants";
import type { Pipeline } from "../types";

export type PipelineSwitcherProps = {
  pipelines: Pipeline[];
  /** `null` when counts are unavailable — the label then omits them. */
  countFor: (pipelineId: string | null) => number | null;
  /** A pipeline id, or `NO_PIPELINE` for the deals with no pipeline. */
  value: string;
  onChange: (value: string) => void;
  onAddPipeline: () => void;
  onRenamePipeline: (pipeline: Pipeline) => void;
  onDeletePipeline: (pipeline: Pipeline) => void;
  selectedPipeline: Pipeline | null;
  disabled?: boolean;
  /**
   * Whether the signed-in role may build pipelines. Pipelines are
   * configuration, not records, so a user picks between them and works the
   * board but never adds, renames or deletes one.
   */
  canCreate?: boolean;
  canModify?: boolean;
};

const withCount = (label: string, count: number | null): string =>
  count === null ? label : `${label} (${count})`;

/**
 * Pipeline picker for the board — every `pipelines` row with its deal count,
 * plus the bucket of deals that belong to no pipeline (`pipeline_id` is
 * nullable, so those deals exist and must stay reachable).
 */
export const PipelineSwitcher = ({
  pipelines,
  countFor,
  value,
  onChange,
  onAddPipeline,
  onRenamePipeline,
  onDeletePipeline,
  selectedPipeline,
  disabled = false,
  canCreate = true,
  canModify = true,
}: PipelineSwitcherProps) => {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const unassignedCount = countFor(null);

  // A stale `?pipeline=` from a deleted pipeline would put the Select out of
  // range; fall back to no selection instead.
  const known =
    value === NO_PIPELINE ||
    pipelines.some((pipeline) => pipeline.id === value);

  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <TextField
        select
        size="small"
        label="Pipeline"
        value={known ? value : ""}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled || (pipelines.length === 0 && !unassignedCount)}
        sx={{ minWidth: 240 }}
      >
        {pipelines.map((pipeline) => (
          <MenuItem key={pipeline.id} value={pipeline.id}>
            {withCount(pipeline.name, countFor(pipeline.id))}
          </MenuItem>
        ))}
        {unassignedCount ? (
          <MenuItem value={NO_PIPELINE}>
            {withCount("No pipeline", unassignedCount)}
          </MenuItem>
        ) : null}
      </TextField>

      {selectedPipeline && canModify ? (
        <>
          <IconButton
            size="small"
            aria-label={`Pipeline actions for ${selectedPipeline.name}`}
            aria-haspopup="menu"
            aria-expanded={menuAnchor ? true : undefined}
            onClick={(event: MouseEvent<HTMLElement>) =>
              setMenuAnchor(event.currentTarget)
            }
          >
            <MoreVertRoundedIcon fontSize="small" />
          </IconButton>
          <Menu
            anchorEl={menuAnchor}
            open={Boolean(menuAnchor)}
            onClose={() => setMenuAnchor(null)}
            slotProps={{ list: { dense: true } }}
          >
            <MenuItem
              onClick={() => {
                setMenuAnchor(null);
                onRenamePipeline(selectedPipeline);
              }}
            >
              <ListItemIcon>
                <DriveFileRenameOutlineRoundedIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Rename this pipeline</ListItemText>
            </MenuItem>
            <MenuItem
              onClick={() => {
                setMenuAnchor(null);
                onDeletePipeline(selectedPipeline);
              }}
            >
              <ListItemIcon>
                <DeleteRoundedIcon fontSize="small" color="error" />
              </ListItemIcon>
              <ListItemText sx={{ color: "error.main" }}>
                Delete this pipeline
              </ListItemText>
            </MenuItem>
          </Menu>
        </>
      ) : null}

      {canCreate ? (
        <Button
          variant="outlined"
          size="small"
          startIcon={<AddRoundedIcon />}
          onClick={onAddPipeline}
        >
          Add a pipeline
        </Button>
      ) : null}
    </Stack>
  );
};
