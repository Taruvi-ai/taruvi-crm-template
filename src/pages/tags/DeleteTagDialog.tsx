import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import type { Tag } from "./types";

export type DeleteTagDialogProps = {
  open: boolean;
  tag: Tag | null;
  /** Contacts currently carrying the tag, or `null` when the count is unknown. */
  usageCount: number | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Destructive-action confirmation (`UI_Guidelines.md` §4.4).
 *
 * The cascade is named, not implied: `contact_tags` rows are removed with the
 * tag (join-table parents cascade), so the body states
 * how many contacts lose the tag before the user commits.
 */
export const DeleteTagDialog = ({
  open,
  tag,
  usageCount,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteTagDialogProps) => {
  const name = tag?.name ?? "";

  const cascade =
    usageCount === null
      ? "If any contacts carry it, it will be removed from them."
      : usageCount === 0
        ? "No contacts carry this tag."
        : `It will be removed from ${usageCount} ${usageCount === 1 ? "contact" : "contacts"}.`;

  return (
    <Dialog
      open={open}
      onClose={isDeleting ? undefined : onCancel}
      maxWidth="xs"
      fullWidth
      aria-labelledby="delete-tag-title"
    >
      <DialogTitle id="delete-tag-title">Delete tag?</DialogTitle>
      <DialogContent>
        <DialogContentText>
          Are you sure you want to delete <strong>&ldquo;{name}&rdquo;</strong>?{" "}
          {cascade} This action cannot be undone.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onCancel} disabled={isDeleting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          onClick={onConfirm}
          disabled={isDeleting}
          startIcon={
            isDeleting ? (
              <CircularProgress size={16} color="inherit" />
            ) : (
              <DeleteRoundedIcon />
            )
          }
        >
          {isDeleting ? "Deleting…" : "Delete tag"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
