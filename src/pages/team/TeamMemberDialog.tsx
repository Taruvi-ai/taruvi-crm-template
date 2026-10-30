import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useCreate, useUpdate, type HttpError } from "@refinedev/core";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";

import {
  TEAM_MEMBERS_RESOURCE,
  teamMemberLabel,
  type TeamMember,
} from "../../hooks/useTeamMembers";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { DUPLICATE_EMAIL_MESSAGE, isUniqueViolation } from "./errors";

type FormValues = {
  first_name: string;
  last_name: string;
  email: string;
  job_title: string;
  phone: string;
  is_active: boolean;
};

type FieldName = "first_name" | "email";
type FieldErrors = Partial<Record<FieldName, string>>;

const EMPTY: FormValues = {
  first_name: "",
  last_name: "",
  email: "",
  job_title: "",
  phone: "",
  is_active: true,
};

// Deliberately loose — the server owns the real format check; this only
// catches obvious typos before a round-trip.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const toValues = (member: TeamMember | null): FormValues =>
  member
    ? {
        first_name: member.first_name ?? "",
        last_name: member.last_name ?? "",
        email: member.email ?? "",
        job_title: member.job_title ?? "",
        phone: member.phone ?? "",
        is_active: member.is_active !== false,
      }
    : EMPTY;

const validateField = (name: FieldName, values: FormValues): string | undefined => {
  if (name === "first_name") {
    return values.first_name.trim() ? undefined : "Enter a first name";
  }
  const email = values.email.trim();
  if (!email) return "Enter an email address";
  if (!EMAIL_PATTERN.test(email)) return "Enter an email like jane@company.com";
  return undefined;
};

const blankToNull = (value: string) => {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

export type TeamMemberDialogProps = {
  open: boolean;
  /** `null` = create. */
  member: TeamMember | null;
  onClose: () => void;
};

/**
 * Create / edit a team member in place (the list is the page; a full-page form
 * for six fields would be a detour). `UI_Guidelines.md` §4.3: labels above,
 * validate on blur, entered data survives a failed save, submit names the
 * outcome and disables while in flight.
 */
export const TeamMemberDialog = ({ open, member, onClose }: TeamMemberDialogProps) => {
  const titleId = useId();
  const isEdit = Boolean(member);

  const [values, setValues] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const firstNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  // Reset whenever the dialog opens for a (different) record.
  useEffect(() => {
    if (!open) return;
    setValues(toValues(member));
    setErrors({});
    setFormError(null);
  }, [open, member]);

  const { mutate: createMember, mutation: createMutation } = useCreate<TeamMember>();
  const { mutate: updateMember, mutation: updateMutation } = useUpdate<TeamMember>();
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const setField = <K extends keyof FormValues>(name: K, value: FormValues[K]) => {
    setValues((previous) => ({ ...previous, [name]: value }));
    // Clear a stale error as soon as the user edits the field; it is re-checked
    // on blur, not per keystroke.
    if (name === "first_name" || name === "email") {
      setErrors((previous) => ({ ...previous, [name]: undefined }));
    }
  };

  const blur = (name: FieldName) =>
    setErrors((previous) => ({ ...previous, [name]: validateField(name, values) }));

  const handleSaveError = (error: HttpError) => {
    if (isUniqueViolation(error)) {
      setErrors((previous) => ({ ...previous, email: DUPLICATE_EMAIL_MESSAGE }));
      emailRef.current?.focus();
      return;
    }
    setFormError("The team member could not be saved. Check the fields and try again.");
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const nextErrors: FieldErrors = {
      first_name: validateField("first_name", values),
      email: validateField("email", values),
    };
    setErrors(nextErrors);
    setFormError(null);

    if (nextErrors.first_name) {
      firstNameRef.current?.focus();
      return;
    }
    if (nextErrors.email) {
      emailRef.current?.focus();
      return;
    }

    const payload = {
      first_name: values.first_name.trim(),
      last_name: blankToNull(values.last_name),
      // Stored lower-case: "me" is matched to the login email
      // case-insensitively, and this keeps the unique index honest too.
      email: values.email.trim().toLowerCase(),
      job_title: blankToNull(values.job_title),
      phone: blankToNull(values.phone),
      is_active: values.is_active,
    };
    const name = teamMemberLabel({ id: "", ...payload });

    // Duplicate email is answered inline on the field, so it suppresses the
    // toast; anything else goes through the notification provider.
    const errorNotification = (error?: HttpError) =>
      isUniqueViolation(error)
        ? false
        : {
            message: `${name} could not be saved. Try again.`,
            type: "error" as const,
          };

    if (member) {
      updateMember(
        {
          resource: TEAM_MEMBERS_RESOURCE,
          id: member.id,
          values: withUpdatedAt(payload),
          successNotification: { message: `${name} updated`, type: "success" },
          errorNotification,
        },
        { onSuccess: onClose, onError: handleSaveError },
      );
    } else {
      createMember(
        {
          resource: TEAM_MEMBERS_RESOURCE,
          values: payload,
          successNotification: { message: `${name} added to the team`, type: "success" },
          errorNotification,
        },
        { onSuccess: onClose, onError: handleSaveError },
      );
    }
  };


  return (
    <Dialog
      open={open}
      onClose={isSaving ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby={titleId}
    >
      <Box component="form" noValidate onSubmit={submit}>
        <DialogTitle id={titleId}>
          {isEdit ? `Edit ${teamMemberLabel(member)}` : "New team member"}
        </DialogTitle>
        <DialogContent>
          <Stack sx={{ gap: 2, pt: 1 }}>
            {formError ? (
              <Alert severity="error" role="alert">
                {formError}
              </Alert>
            ) : null}

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                gap: 2,
              }}
            >
              <TextField
                inputRef={firstNameRef}
                label="First name"
                required
                autoFocus
                autoComplete="given-name"
                value={values.first_name}
                onChange={(event) => setField("first_name", event.target.value)}
                onBlur={() => blur("first_name")}
                error={Boolean(errors.first_name)}
                helperText={errors.first_name}
                slotProps={{ htmlInput: { maxLength: 150 } }}
              />
              <TextField
                label="Last name (Optional)"
                autoComplete="family-name"
                value={values.last_name}
                onChange={(event) => setField("last_name", event.target.value)}
                slotProps={{ htmlInput: { maxLength: 150 } }}
              />
            </Box>

            <TextField
              inputRef={emailRef}
              label="Email"
              type="email"
              required
              autoComplete="email"
              placeholder="e.g. jane@company.com"
              value={values.email}
              onChange={(event) => setField("email", event.target.value)}
              onBlur={() => blur("email")}
              error={Boolean(errors.email)}
              helperText={
                errors.email ??
                "Use the same email they sign in with so “My tasks” works for them."
              }
              slotProps={{ htmlInput: { maxLength: 320 } }}
            />

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                gap: 2,
              }}
            >
              <TextField
                label="Job title (Optional)"
                autoComplete="organization-title"
                value={values.job_title}
                onChange={(event) => setField("job_title", event.target.value)}
                slotProps={{ htmlInput: { maxLength: 150 } }}
              />
              <TextField
                label="Phone (Optional)"
                type="tel"
                autoComplete="tel"
                value={values.phone}
                onChange={(event) => setField("phone", event.target.value)}
                slotProps={{ htmlInput: { maxLength: 50 } }}
              />
            </Box>

            <FormControlLabel
              control={
                <Switch
                  checked={values.is_active}
                  onChange={(event) => setField("is_active", event.target.checked)}
                />
              }
              label={
                values.is_active
                  ? "Active — can own records and be assigned tasks"
                  : "Inactive — keeps existing records but is hidden from pickers"
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSaving}
            startIcon={isSaving ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            {isSaving ? "Saving…" : isEdit ? "Save changes" : "Add team member"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
};
