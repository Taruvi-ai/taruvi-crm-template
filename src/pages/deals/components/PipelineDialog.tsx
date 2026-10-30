import { useEffect, useId, useRef, useState } from "react";
import { useCreate, useUpdate } from "@refinedev/core";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { withUpdatedAt } from "../../../utils/withUpdatedAt";
import { PIPELINES_RESOURCE } from "../constants";
import type { Pipeline } from "../types";

export type PipelineDialogProps = {
  open: boolean;
  /** `null` creates a pipeline; a pipeline renames it. */
  pipeline: Pipeline | null;
  nextPosition: number;
  onClose: () => void;
  /** Fires with the new pipeline's id so the board can switch straight to it. */
  onSaved?: (pipelineId?: string) => void;
};

export const PipelineDialog = ({
  open,
  pipeline,
  nextPosition,
  onClose,
  onSaved,
}: PipelineDialogProps) => {
  const titleId = useId();
  const isEdit = Boolean(pipeline);

  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>();

  /**
   * Blur alone can't mean "the user left this field empty".
   *
   * MUI's Modal focus trap pulls focus to the dialog paper right after the
   * input's `autoFocus` claims it, and that hand-off fires `onBlur` on a field
   * nobody has touched — so the dialog opened already showing
   * "Enter a name for this pipeline" in red. Validate on blur only once the
   * field has actually been edited.
   */
  const [touched, setTouched] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const { mutate: createPipeline, mutation: createMutation } = useCreate();
  const { mutate: updatePipeline, mutation: updateMutation } = useUpdate();
  const isSaving = createMutation.isPending || updateMutation.isPending;

  useEffect(() => {
    if (!open) return;
    setName(pipeline?.name ?? "");
    setError(undefined);
    setTouched(false);
  }, [open, pipeline]);

  const validate = (): string | undefined =>
    name.trim() ? undefined : "Enter a name for this pipeline";

  const handleSubmit = () => {
    const found = validate();
    setError(found);
    if (found) return;

    if (pipeline) {
      updatePipeline(
        {
          resource: PIPELINES_RESOURCE,
          id: pipeline.id,
          values: withUpdatedAt({ name: name.trim() }),
        },
        {
          onSuccess: () => {
            onSaved?.(pipeline.id);
            onClose();
          },
        },
      );
      return;
    }

    createPipeline(
      {
        resource: PIPELINES_RESOURCE,
        values: { name: name.trim(), position: nextPosition },
      },
      {
        onSuccess: (data) => {
          const created = data?.data as Pipeline | undefined;
          onSaved?.(created?.id);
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
      // `autoFocus` on the field loses a race with the Modal's focus trap, which
      // left focus on the dialog paper. Claim it once the transition has settled.
      slotProps={{ transition: { onEntered: () => nameRef.current?.focus() } }}
    >
      <DialogTitle id={titleId}>
        {isEdit ? "Rename this pipeline" : "Add a pipeline"}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            label="Pipeline name"
            value={name}
            required
            fullWidth
            inputRef={nameRef}
            error={Boolean(error)}
            helperText={error ?? "e.g. New Business"}
            onChange={(event) => {
              setTouched(true);
              setName(event.target.value);
            }}
            onBlur={() => {
              if (touched) setError(validate());
            }}
          />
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
              : "Save pipeline"
            : isSaving
              ? "Adding…"
              : "Add pipeline"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
