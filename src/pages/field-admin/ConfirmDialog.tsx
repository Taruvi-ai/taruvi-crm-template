import type { ReactNode } from "react";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";

/**
 * The confirmation dialog every destructive / globally-visible action in this
 * module routes through — `UI_Guidelines.md` §4.4.
 *
 * The title must be the real question ending in `?`; the body must name the
 * specific item and its consequence. Both are supplied by the caller so the copy
 * stays specific rather than generic.
 */
export type ConfirmDialogProps = {
  open: boolean;
  /** Real question, e.g. "Delete Contract Value?" */
  title: string;
  /** Names the item / count, the consequence, and (if irreversible) says so. */
  children: ReactNode;
  /** Verb-led label, e.g. "Delete field". Never "OK" or "Yes". */
  confirmLabel: string;
  confirmColor?: "error" | "primary" | "warning";
  confirmIcon?: ReactNode;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export const ConfirmDialog = ({
  open,
  title,
  children,
  confirmLabel,
  confirmColor = "error",
  confirmIcon,
  cancelLabel = "Cancel",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) => (
  <Dialog
    open={open}
    onClose={loading ? undefined : onCancel}
    maxWidth="xs"
    fullWidth
    aria-labelledby="field-admin-confirm-title"
  >
    <DialogTitle id="field-admin-confirm-title">{title}</DialogTitle>
    <DialogContent>{children}</DialogContent>
    <DialogActions>
      <Button variant="outlined" onClick={onCancel} disabled={loading}>
        {cancelLabel}
      </Button>
      <Button
        variant="contained"
        color={confirmColor}
        onClick={onConfirm}
        disabled={loading}
        startIcon={
          loading ? (
            <CircularProgress size={16} color="inherit" />
          ) : (
            confirmIcon ?? undefined
          )
        }
      >
        {confirmLabel}
      </Button>
    </DialogActions>
  </Dialog>
);
