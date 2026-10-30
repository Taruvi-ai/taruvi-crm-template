import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";

/**
 * Delete confirmation — UI_Guidelines §4.4.
 *
 * Deleting an account cascades in the database, so the body names what else
 * goes with it rather than letting the user discover it afterwards.
 */
export type DeleteAccountDialogProps = {
  open: boolean;
  accountName: string;
  /** Related record counts, so the cascade is stated rather than implied. */
  contactCount?: number;
  dealCount?: number;
  isDeleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

const plural = (count: number, singular: string) =>
  `${count} ${singular}${count === 1 ? "" : "s"}`;

export const DeleteAccountDialog = ({
  open,
  accountName,
  contactCount,
  dealCount,
  isDeleting = false,
  onCancel,
  onConfirm,
}: DeleteAccountDialogProps) => {
  const related = [
    contactCount ? plural(contactCount, "contact") : null,
    dealCount ? plural(dealCount, "open deal") : null,
  ].filter(Boolean) as string[];

  return (
    <Dialog
      open={open}
      onClose={isDeleting ? undefined : onCancel}
      maxWidth="xs"
      fullWidth
      aria-labelledby="delete-account-title"
    >
      <DialogTitle id="delete-account-title">Delete this account?</DialogTitle>
      <DialogContent>
        <DialogContentText>
          Are you sure you want to delete <strong>“{accountName}”</strong>?
          {related.length > 0 ? (
            <>
              {" "}
              It is linked to {related.join(" and ")}, which will be unlinked from
              this account.
            </>
          ) : null}{" "}
          This action cannot be undone.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onCancel} disabled={isDeleting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          disabled={isDeleting}
          startIcon={
            isDeleting ? (
              <CircularProgress size={16} color="inherit" />
            ) : (
              <DeleteRoundedIcon />
            )
          }
          onClick={onConfirm}
        >
          {isDeleting ? "Deleting…" : "Delete account"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
