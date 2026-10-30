import { useEffect, useId, useRef, useState } from "react";
import { useCreate, useUpdate } from "@refinedev/core";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormGroup from "@mui/material/FormGroup";
import FormLabel from "@mui/material/FormLabel";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { withUpdatedAt } from "../../../utils/withUpdatedAt";
import {
  DEFAULT_STAGE_COLOR,
  PIPELINE_STAGES_RESOURCE,
  STAGE_COLOR_PRESETS,
} from "../constants";
import type { PipelineStage } from "../types";
import { safeHex } from "../utils";

export type StageDialogProps = {
  open: boolean;
  /** `null` creates a stage; a stage edits it. */
  stage: PipelineStage | null;
  pipelineId: string | null;
  /** `max(position) + 1` — new stages land at the right-hand end. */
  nextPosition: number;
  onClose: () => void;
  onSaved?: () => void;
};

type Errors = { name?: string; winProbability?: string };

export const StageDialog = ({
  open,
  stage,
  pipelineId,
  nextPosition,
  onClose,
  onSaved,
}: StageDialogProps) => {
  const titleId = useId();
  const isEdit = Boolean(stage);

  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(DEFAULT_STAGE_COLOR);
  const [winProbability, setWinProbability] = useState("0");
  const [isWon, setIsWon] = useState(false);
  const [isLost, setIsLost] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  /**
   * See `PipelineDialog` — MUI's focus trap fires `onBlur` on the autofocused
   * field before anyone types, so blur only validates once the field is touched.
   */
  const [nameTouched, setNameTouched] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const { mutate: createStage, mutation: createMutation } = useCreate();
  const { mutate: updateStage, mutation: updateMutation } = useUpdate();
  const isSaving = createMutation.isPending || updateMutation.isPending;

  useEffect(() => {
    if (!open) return;
    setName(stage?.name ?? "");
    setColor(safeHex(stage?.color, DEFAULT_STAGE_COLOR));
    setWinProbability(String(stage?.win_probability ?? 0));
    setIsWon(Boolean(stage?.is_won));
    setIsLost(Boolean(stage?.is_lost));
    setErrors({});
    setNameTouched(false);
  }, [open, stage]);

  const validate = (): Errors => {
    const next: Errors = {};
    if (!name.trim()) {
      next.name = "Enter a name for this stage";
    }
    const probability = Number(winProbability);
    if (
      winProbability !== "" &&
      (!Number.isFinite(probability) || probability < 0 || probability > 100)
    ) {
      next.winProbability = "Enter a whole number between 0 and 100";
    }
    return next;
  };

  const handleSubmit = () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const shared = {
      name: name.trim(),
      color,
      win_probability: winProbability === "" ? 0 : Number(winProbability),
      is_won: isWon,
      is_lost: isLost,
    };

    if (stage) {
      updateStage(
        {
          resource: PIPELINE_STAGES_RESOURCE,
          id: stage.id,
          values: withUpdatedAt(shared),
        },
        {
          onSuccess: () => {
            onSaved?.();
            onClose();
          },
        },
      );
      return;
    }

    if (!pipelineId) return;

    createStage(
      {
        resource: PIPELINE_STAGES_RESOURCE,
        values: {
          ...shared,
          pipeline_id: pipelineId,
          position: nextPosition,
        },
      },
      {
        onSuccess: () => {
          onSaved?.();
          onClose();
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={isSaving ? undefined : onClose}
      maxWidth="xs"
      fullWidth
      aria-labelledby={titleId}
      slotProps={{ transition: { onEntered: () => nameRef.current?.focus() } }}
    >
      <DialogTitle id={titleId}>
        {isEdit ? "Edit this stage" : "Add a stage"}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            label="Stage name"
            value={name}
            required
            fullWidth
            inputRef={nameRef}
            error={Boolean(errors.name)}
            helperText={errors.name ?? "e.g. Proposal Sent"}
            onChange={(event) => {
              setNameTouched(true);
              setName(event.target.value);
            }}
            onBlur={() => {
              if (!nameTouched) return;
              setErrors((prev) => ({ ...prev, name: validate().name }));
            }}
          />

          <Box>
            <TextField
              label="Column colour"
              type="color"
              value={color}
              fullWidth
              slotProps={{ inputLabel: { shrink: true } }}
              helperText="Tints the column header band on the board"
              onChange={(event) => setColor(event.target.value)}
            />
            <Stack direction="row" spacing={0.5} sx={{ mt: 1, flexWrap: "wrap" }}>
              {STAGE_COLOR_PRESETS.map((preset) => (
                <IconButton
                  key={preset.value}
                  size="small"
                  aria-label={`Use ${preset.label}`}
                  aria-pressed={color.toLowerCase() === preset.value.toLowerCase()}
                  onClick={() => setColor(preset.value)}
                >
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      bgcolor: preset.value,
                      border: "2px solid",
                      borderColor:
                        color.toLowerCase() === preset.value.toLowerCase()
                          ? "text.primary"
                          : "transparent",
                    }}
                  />
                </IconButton>
              ))}
            </Stack>
          </Box>

          <TextField
            label="Win probability (Optional)"
            type="number"
            value={winProbability}
            fullWidth
            slotProps={{ htmlInput: { min: 0, max: 100, inputMode: "numeric" } }}
            error={Boolean(errors.winProbability)}
            helperText={errors.winProbability ?? "0–100%"}
            onChange={(event) => setWinProbability(event.target.value)}
            onBlur={() =>
              setErrors((prev) => ({
                ...prev,
                winProbability: validate().winProbability,
              }))
            }
          />

          <FormControl component="fieldset">
            <FormLabel component="legend">Stage outcome (Optional)</FormLabel>
            <FormGroup>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={isWon}
                    onChange={(event) => {
                      setIsWon(event.target.checked);
                      if (event.target.checked) setIsLost(false);
                    }}
                  />
                }
                label="Deals here count as won"
              />
              <FormControlLabel
                control={
                  <Checkbox
                    checked={isLost}
                    onChange={(event) => {
                      setIsLost(event.target.checked);
                      if (event.target.checked) setIsWon(false);
                    }}
                  />
                }
                label="Deals here count as lost"
              />
            </FormGroup>
          </FormControl>

          {!isEdit ? (
            <Typography variant="caption" color="text.secondary">
              The stage is added at the end of the board. Reorder it from the
              stage menu.
            </Typography>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={isSaving}
          startIcon={
            isSaving ? <CircularProgress size={16} color="inherit" /> : undefined
          }
        >
          {isEdit
            ? isSaving
              ? "Saving…"
              : "Save stage"
            : isSaving
              ? "Adding…"
              : "Add stage"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
