import { useId } from "react";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import type { ReactNode } from "react";

/**
 * The destructive-action confirmation from UI_Guidelines §4.4.
 *
 * Every delete/remove in this module routes through here — a `useDelete` wired
 * straight to a click is a bug, and `window.confirm` is never the answer. The
 * title is the real question, the body names the item or the exact count and
 * ends "This action cannot be undone", and the primary button carries the verb.
 */
export type ConfirmDialogProps = {
  open: boolean;
  /** Question ending in `?` — e.g. "Delete contact?" */
  title: string;
  /** Names the specific item or count, and the consequence. */
  body: ReactNode;
  /** Verb-first label — "Delete contact", never "OK". */
  confirmLabel: string;
  confirmIcon?: ReactNode;
  /** In-flight label — UI_Guidelines §4.11 wants the button to say what it's doing. */
  submittingLabel?: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export const ConfirmDialog = ({
  open,
  title,
  body,
  confirmLabel,
  confirmIcon,
  submittingLabel = "Deleting…",
  isSubmitting = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) => {
  const titleId = useId();

  return (
    <Dialog
      open={open}
      onClose={isSubmitting ? undefined : onCancel}
      maxWidth="xs"
      fullWidth
      aria-labelledby={titleId}
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{body}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={onConfirm}
          disabled={isSubmitting}
          startIcon={
            isSubmitting ? (
              <CircularProgress size={16} color="inherit" />
            ) : (
              confirmIcon
            )
          }
        >
          {isSubmitting ? submittingLabel : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
