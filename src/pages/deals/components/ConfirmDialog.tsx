import { useId, type ReactNode } from "react";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";

export type ConfirmDialogProps = {
  open: boolean;
  /** The real question, ending in `?` — never "Confirm". */
  title: string;
  /** Names the item and its consequence; ends "This action cannot be undone." */
  children: ReactNode;
  confirmLabel: string;
  isPending?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * The one destructive-action dialog for the Deals module (UI_Guidelines §4.4).
 * Every delete in this directory routes through it — `useDelete` is never wired
 * straight to a click.
 */
export const ConfirmDialog = ({
  open,
  title,
  children,
  confirmLabel,
  isPending = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) => {
  const titleId = useId();

  return (
    <Dialog
      open={open}
      onClose={isPending ? undefined : onCancel}
      maxWidth="xs"
      fullWidth
      aria-labelledby={titleId}
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText component="div">{children}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onCancel} disabled={isPending}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={onConfirm}
          disabled={isPending}
          startIcon={
            isPending ? (
              <CircularProgress size={16} color="inherit" />
            ) : (
              <DeleteRoundedIcon />
            )
          }
        >
          {isPending ? "Deleting…" : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
