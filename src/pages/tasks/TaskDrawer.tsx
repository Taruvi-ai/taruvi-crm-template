/**
 * Create / edit a task, in a right-hand drawer over the list.
 *
 * It is a **route**, not a piece of list state: `/tasks/create` and
 * `/tasks/edit/:id` render here through the list page's `<Outlet />`, so the
 * list stays mounted underneath (filters and page position survive), the
 * browser back button closes the drawer, and a task edit screen is linkable
 * (UI_Guidelines §4.12).
 *
 * Four contract rules are enforced here rather than discovered at the API:
 *
 * 1. `id`, `created_at` and `updated_at` are never sent on create — all three
 *    are DB-generated. `updated_at` *is* sent on every update, because there is
 *    no auto-update trigger.
 * 2. A task sends **neither** `record_type` nor `record_id`, or **both**. A type
 *    chosen without a record is blocked by validation, not by a 400.
 * 3. `due_at` is written as a UTC instant via `fromDateTimeInputValue` — the
 *    column is naive UTC, and hand-formatting a local value silently shifts it.
 * 4. **`type` is sent explicitly on every create.** The column defaults to
 *    `note`, so an omitted `type` does not fail — it writes a *note* and says
 *    nothing. Every task created without this line would be mistyped, and the
 *    only symptom is a Type column that reads wrong days later.
 *
 * ## One form, two uses
 *
 * A task is forward-looking; a logged call is backward-looking. Same row — the
 * difference is whether `completed_at` is set at creation, which is what the
 * "this already happened" switch does. `call` and `meeting` open with it on,
 * `task` opens with it off, and the user overrides either way.
 *
 * `note` is the type that drops controls rather than gaining them: it is
 * neither scheduled nor assigned, so due date and assignee are **hidden** and
 * written null, and it has no completion at all. Hiding beats disabling — a
 * greyed-out field still reads as something you failed to fill in.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useParams } from "react-router";
import {
  useCreate,
  useOne,
  useUpdate,
  useWarnAboutChange,
} from "@refinedev/core";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import MenuItem from "@mui/material/MenuItem";
import Switch from "@mui/material/Switch";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";

import {
  fromDateTimeInputValue,
  toDateTimeInputValue,
} from "../../utils/datetime";
import { useCurrentTeamMemberId } from "../../hooks/useTeamMembers";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { OwnerAutocomplete } from "../accounts/OwnerAutocomplete";
import { RelatedRecordField } from "./RelatedRecordField";
import { TaskTypeChip } from "./TaskTypeChip";
import {
  DEFAULT_TASK_TYPE,
  PICKABLE_TASK_TYPES,
  SYSTEM_TYPE_EXPLANATION,
  TASKS_RESOURCE,
  TASK_TYPE_HINT,
  TASK_TYPE_ICON,
  TASK_TYPE_LABEL,
  TASK_TYPE_PLACEHOLDER,
  isPickableTaskType,
  isSystemTaskType,
  isTaskType,
  taskTypeIsCompletable,
  taskTypeIsScheduled,
  taskTypeLabel,
  taskTypeLogsByDefault,
  type RelatedRecordType,
  type RevealedCreate,
  type TaskRecord,
  type TaskType,
} from "./types";

const SUBJECT_MAX = 500;

type TaskFormState = {
  type: TaskType;
  subject: string;
  body: string;
  /** `datetime-local` wall clock, converted to UTC on save. */
  dueAt: string;
  ownerId: string | null;
  recordType: RelatedRecordType | null;
  recordId: string | null;
  /** "This already happened" — sets `completed_at` at creation. */
  logged: boolean;
};

const EMPTY_FORM: TaskFormState = {
  type: DEFAULT_TASK_TYPE,
  subject: "",
  body: "",
  dueAt: "",
  ownerId: null,
  recordType: null,
  recordId: null,
  logged: taskTypeLogsByDefault(DEFAULT_TASK_TYPE),
};

const formOf = (task: TaskRecord): TaskFormState => ({
  // An unrecognised value would break the picker's `value` binding, so an
  // unknown type falls back rather than rendering a select with no match.
  type: isTaskType(task.type) ? task.type : DEFAULT_TASK_TYPE,
  subject: task.subject ?? "",
  body: task.body ?? "",
  dueAt: toDateTimeInputValue(task.due_at),
  ownerId: task.owner_id ? String(task.owner_id) : null,
  recordType: task.record_type ?? null,
  recordId: task.record_id ? String(task.record_id) : null,
  logged: Boolean(task.completed_at),
});

export type TaskDrawerProps = { mode: "create" | "edit" };

export const TaskDrawer = ({ mode }: TaskDrawerProps) => {
  const navigate = useNavigate();
  const params = useParams();
  const taskId = params.id ? String(params.id) : undefined;

  const titleId = useId();
  const subjectId = "task-subject-field";
  const loggedHelpId = useId();

  // The signed-in user's team member id — `owner_id` stores team member ids.
  const currentUserId = useCurrentTeamMemberId();
  const { setWarnWhen } = useWarnAboutChange();

  const [form, setForm] = useState<TaskFormState>(EMPTY_FORM);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitFailed, setSubmitFailed] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const baselineRef = useRef<string>(JSON.stringify(EMPTY_FORM));

  /* ------------------------------------------------------------- the record */

  const { result: record, query: recordQuery } = useOne<TaskRecord>({
    resource: TASKS_RESOURCE,
    id: taskId ?? "",
    queryOptions: { enabled: mode === "edit" && Boolean(taskId) },
    errorNotification: false,
  });

  /*
   * Activities and tasks are one concept, so this drawer edits any of the six
   * types — including `email` and `sms` rows, which must remain reachable rather than being bounced with "this isn't a task". Only a
   * value outside the vocabulary entirely is refused.
   */
  const isUnknownType = Boolean(record && !isTaskType(record.type));

  // Hydrate once per record. Re-running on every refetch would wipe whatever
  // the user had typed while the query revalidated in the background.
  const hydratedFor = useRef<string | null>(null);
  useEffect(() => {
    if (mode !== "edit" || !record?.id) return;
    if (hydratedFor.current === String(record.id)) return;
    hydratedFor.current = String(record.id);
    const next = formOf(record);
    baselineRef.current = JSON.stringify(next);
    setForm(next);
  }, [mode, record]);

  // New tasks default to the person creating them — the common case. A login
  // with no matching team member gets no default and the field stays empty.
  const ownerDefaulted = useRef(false);
  useEffect(() => {
    if (mode !== "create" || ownerDefaulted.current || !currentUserId) return;
    ownerDefaulted.current = true;
    setForm((previous) => {
      const next = { ...previous, ownerId: currentUserId };
      baselineRef.current = JSON.stringify(next);
      return next;
    });
  }, [mode, currentUserId]);

  /* ---------------------------------------------------------------- editing */

  const setField = useCallback(
    <K extends keyof TaskFormState>(key: K, value: TaskFormState[K]) => {
      setForm((previous) => ({ ...previous, [key]: value }));
    },
    [],
  );

  /*
   * Changing the type re-derives the logging default — until the user touches
   * the switch themselves, at which point their choice outranks every default
   * (the user can always override).
   *
   * Due date and assignee are deliberately **not** cleared when the type
   * becomes `note`. They are hidden, and the save writes them null; keeping the
   * values in state means switching to `note` and back doesn't destroy what was
   * already typed.
   */
  const loggedTouched = useRef(false);
  const changeType = useCallback((next: TaskType) => {
    setForm((previous) => ({
      ...previous,
      type: next,
      logged: loggedTouched.current
        ? previous.logged
        : taskTypeLogsByDefault(next),
    }));
  }, []);

  /** A note carries no due date and no assignee. */
  const scheduled = taskTypeIsScheduled(form.type);
  /** Only task / call / meeting have an open-or-done state at all. */
  const completable = taskTypeIsCompletable(form.type);
  /** System-type rows keep their type; a person never picks one. */
  const typeLocked = isSystemTaskType(form.type);
  /** Writing `completed_at` at creation is what "log" means. */
  const logCompleted = mode === "create" && completable && form.logged;
  const typeNoun = taskTypeLabel(form.type).toLowerCase();

  /** The button names the outcome, and the outcome depends on the type (§4.3). */
  const submitLabel =
    mode === "edit"
      ? `Save ${typeNoun}`
      : logCompleted
        ? `Log ${typeNoun}`
        : completable
          ? `Create ${typeNoun}`
          : `Save ${typeNoun}`;

  const isDirty = useMemo(
    () => JSON.stringify(form) !== baselineRef.current,
    [form],
  );

  // Routes back to the app's own `UnsavedChangesDialog`, so closing the drawer
  // with unsaved edits asks before discarding them.
  useEffect(() => {
    setWarnWhen?.(isDirty);
    return () => setWarnWhen?.(false);
  }, [isDirty, setWarnWhen]);

  const errors = useMemo(() => {
    const found: Partial<Record<keyof TaskFormState, string>> = {};
    const subject = form.subject.trim();
    if (subject === "") {
      found.subject = `Enter what this ${taskTypeLabel(form.type).toLowerCase()} is about, for example “Call about the proposal”.`;
    } else if (subject.length > SUBJECT_MAX) {
      found.subject = `Keep the title to ${SUBJECT_MAX} characters or fewer.`;
    }
    // Half a link is a 400 from the CHECK constraint, so it is stopped here.
    if (form.recordType && !form.recordId) {
      found.recordId = `Choose the ${form.recordType} this ${taskTypeLabel(form.type).toLowerCase()} is about, or set “Related to” back to standalone.`;
    }
    return found;
  }, [form]);

  const showError = (field: keyof TaskFormState) =>
    (touched[field] || submitFailed) && errors[field] ? errors[field] : undefined;

  /* ----------------------------------------------------------------- saving */

  const { mutateAsync: createTask, mutation: createState } =
    useCreate<TaskRecord>();
  const { mutateAsync: updateTask, mutation: updateState } =
    useUpdate<TaskRecord>();
  const isSaving = createState.isPending || updateState.isPending;

  /**
   * Clear the unsaved-changes guard *synchronously* before navigating.
   * `UnsavedChangesDialog` intercepts navigation while `warnWhen` is true and
   * only un-patches the router after React re-renders, so a plain
   * `setWarnWhen(false); navigate()` in the same tick still hits the guard and
   * pops "Unsaved Changes" over a task that was just saved.
   */
  const clearWarning = useCallback(() => {
    flushSync(() => setWarnWhen?.(false));
  }, [setWarnWhen]);

  const close = useCallback(() => {
    clearWarning();
    navigate("/tasks");
  }, [navigate, clearWarning]);

  const submit = async () => {
    setSubmitFailed(true);
    setSaveError(null);
    if (Object.keys(errors).length > 0) {
      const target = errors.subject ? subjectId : "task-related-record";
      window.document.getElementById(target)?.focus();
      return;
    }

    const linked = Boolean(form.recordType && form.recordId);
    // A note's due date and assignee are written null, not left at whatever the
    // controls held before the type was switched.
    const dueValue = scheduled ? fromDateTimeInputValue(form.dueAt) : null;
    const ownerValue = scheduled ? form.ownerId : null;
    const completedAt = logCompleted ? new Date().toISOString() : null;

    const shared = {
      subject: form.subject.trim(),
      body: form.body.trim() || null,
      due_at: dueValue,
      owner_id: ownerValue,
    };

    try {
      if (mode === "create") {
        await createTask({
          resource: TASKS_RESOURCE,
          // `id`, `created_at` and `updated_at` are DB-generated — never sent.
          // Both link columns or neither: a standalone task omits the pair.
          values: {
            // Explicit, always. The column defaults to `note`.
            type: form.type,
            ...shared,
            // Sent even when null, so "open" is a stated fact rather than an
            // omission somebody has to infer.
            completed_at: completedAt,
            ...(linked
              ? { record_type: form.recordType, record_id: form.recordId }
              : {}),
          },
          successNotification: () => ({
            message: logCompleted
              ? `${TASK_TYPE_LABEL[form.type]} logged`
              : `${TASK_TYPE_LABEL[form.type]} created`,
            description: logCompleted
              ? "Saved as already completed."
              : undefined,
            type: "success",
          }),
          errorNotification: false,
        });
      } else {
        if (!taskId) return;
        await updateTask({
          resource: TASKS_RESOURCE,
          id: taskId,
          // Clearing a link writes both columns null, which the CHECK allows.
          // `completed_at` is **not** here: completion is the list's Done
          // control, and re-sending it from a form that doesn't show it would
          // quietly reopen or re-close the row on every save.
          values: withUpdatedAt({
            type: form.type,
            ...shared,
            record_type: linked ? form.recordType : null,
            record_id: linked ? form.recordId : null,
          }),
          successNotification: () => ({
            message: `${TASK_TYPE_LABEL[form.type]} saved`,
            type: "success",
          }),
          errorNotification: false,
        });
      }
    } catch (error) {
      setSaveError(
        error instanceof Error && error.message
          ? error.message
          : "The task couldn't be saved. Check the fields and try again.",
      );
      return;
    }

    clearWarning();

    /*
     * Tell the list what was written so it can widen its view enough to show
     * it. Without this, logging a call while the default "my open tasks" view
     * is on saves the row and appears to do nothing.
     */
    const reveal: RevealedCreate = {
      type: form.type,
      completed: Boolean(completedAt),
      unassigned: !ownerValue,
    };
    navigate(
      "/tasks",
      mode === "create" ? { state: { taskCreated: reveal } } : undefined,
    );
  };

  /* ------------------------------------------------------------------ views */

  const loading = mode === "edit" && recordQuery.isLoading;

  const body = (() => {
    if (loading) {
      return (
        <Stack spacing={2} aria-busy="true" sx={{ p: 3 }}>
          <Skeleton variant="rounded" height={56} />
          <Skeleton variant="rounded" height={96} />
          <Skeleton variant="rounded" height={56} />
          <Skeleton variant="rounded" height={56} />
        </Stack>
      );
    }

    if (mode === "edit" && recordQuery.isError) {
      return (
        <Box sx={{ p: 3 }}>
          <Alert severity="error" role="alert">
            This task couldn&apos;t be loaded. It may have been deleted.
          </Alert>
          <Button sx={{ mt: 2 }} variant="outlined" onClick={close}>
            Back to tasks
          </Button>
        </Box>
      );
    }

    if (isUnknownType) {
      return (
        <Box sx={{ p: 3 }}>
          <Alert severity="warning" role="alert">
            This record has a type the app doesn&apos;t recognise, so it can&apos;t
            be edited here.
          </Alert>
          <Button sx={{ mt: 2 }} variant="outlined" onClick={close}>
            Back to tasks
          </Button>
        </Box>
      );
    }

    return (
      <Box
        component="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        sx={{ p: 3, display: "flex", flexDirection: "column", gap: 2 }}
      >
        {saveError ? (
          <Alert severity="error" role="alert">
            {saveError}
          </Alert>
        ) : null}

        {typeLocked ? (
          /*
            An `email` or `sms` row is a record of something that already
            went out. It is fully readable and editable here — narrowing the picker must never make these rows
            unreachable — but its type is not a thing a person re-picks, so it
            is shown rather than offered.
          */
          <Box>
            <Typography variant="caption" color="text.secondary" component="p">
              Type
            </Typography>
            <Box sx={{ mt: 0.5 }}>
              <TaskTypeChip type={form.type} />
            </Box>
            <FormHelperText>{SYSTEM_TYPE_EXPLANATION}</FormHelperText>
          </Box>
        ) : (
          <TextField
            select
            label="Type"
            required
            fullWidth
            size="small"
            value={form.type}
            onChange={(event) => {
              const next = event.target.value;
              if (isPickableTaskType(next)) changeType(next);
            }}
            helperText={
              isPickableTaskType(form.type)
                ? TASK_TYPE_HINT[form.type]
                : undefined
            }
            slotProps={{ inputLabel: { shrink: true } }}
          >
            {PICKABLE_TASK_TYPES.map((option) => {
              const Icon = TASK_TYPE_ICON[option];
              return (
                <MenuItem key={option} value={option}>
                  <ListItemIcon>
                    <Icon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText primary={TASK_TYPE_LABEL[option]} />
                </MenuItem>
              );
            })}
          </TextField>
        )}

        <TextField
          id={subjectId}
          label="Title"
          required
          fullWidth
          size="small"
          placeholder={
            isPickableTaskType(form.type)
              ? TASK_TYPE_PLACEHOLDER[form.type]
              : "e.g. Call about the proposal"
          }
          value={form.subject}
          onChange={(event) => setField("subject", event.target.value)}
          onBlur={() => setTouched((previous) => ({ ...previous, subject: true }))}
          error={Boolean(showError("subject"))}
          helperText={showError("subject")}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { maxLength: SUBJECT_MAX + 1 },
          }}
        />

        <TextField
          label="Description (Optional)"
          fullWidth
          multiline
          minRows={3}
          size="small"
          placeholder="e.g. Confirm the budget before the follow-up call"
          value={form.body}
          onChange={(event) => setField("body", event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />

        {mode === "create" && completable ? (
          <Box>
            <FormControlLabel
              control={
                <Switch
                  checked={form.logged}
                  inputProps={{ "aria-describedby": loggedHelpId }}
                  onChange={(event) => {
                    // Once touched, the user's choice survives every later
                    // type change — no default overrides it again.
                    loggedTouched.current = true;
                    setField("logged", event.target.checked);
                  }}
                />
              }
              label="This already happened"
            />
            <FormHelperText id={loggedHelpId}>
              {form.logged
                ? `Saves this ${typeNoun} as completed. It stays on the record as history.`
                : `Saves this ${typeNoun} as open, so it stays on the list until someone marks it done.`}
            </FormHelperText>
          </Box>
        ) : null}

        {scheduled ? (
          <TextField
            type="datetime-local"
            label={form.logged ? "When it happened (Optional)" : "Due (Optional)"}
            fullWidth
            size="small"
            value={form.dueAt}
            onChange={(event) => setField("dueAt", event.target.value)}
            helperText={
              form.logged
                ? "When this happened. It shows in the Due column."
                : "A task with no due date still stays on this list."
            }
            slotProps={{ inputLabel: { shrink: true } }}
          />
        ) : null}

        {scheduled ? (
          <OwnerAutocomplete
            size="small"
            label="Assignee (Optional)"
            value={form.ownerId}
            onChange={(ownerId) => setField("ownerId", ownerId)}
          />
        ) : null}

        <RelatedRecordField
          recordType={form.recordType}
          recordId={form.recordId}
          onChange={(next) =>
            setForm((previous) => ({
              ...previous,
              recordType: next.recordType,
              recordId: next.recordId,
            }))
          }
          error={showError("recordId")}
          onBlur={() => setTouched((previous) => ({ ...previous, recordId: true }))}
        />

        <Divider sx={{ mt: 1 }} />

        <Stack
          direction="row"
          spacing={1.25}
          justifyContent="flex-end"
          sx={{ mt: 1 }}
        >
          <Button variant="outlined" onClick={close} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSaving}
            startIcon={
              isSaving ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <SaveRoundedIcon />
              )
            }
          >
            {isSaving ? "Saving…" : submitLabel}
          </Button>
        </Stack>
      </Box>
    );
  })();

  return (
    <Drawer
      anchor="right"
      open
      onClose={close}
      slotProps={{
        paper: {
          role: "dialog",
          "aria-labelledby": titleId,
          sx: {
            width: { xs: "100%", sm: 520 },
            maxWidth: "100%",
            // The app's header is sticky above MUI's drawer, so start below it
            // rather than fighting the stacking order.
            top: "var(--nav-height, 56px)",
            height: "calc(100% - var(--nav-height, 56px))",
          },
        },
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ px: 3, pt: 3, pb: 1 }}
      >
        <Typography id={titleId} variant="h2" component="h2">
          {mode === "create" ? `New ${typeNoun}` : `Edit ${typeNoun}`}
        </Typography>
        <IconButton aria-label="Close" onClick={close}>
          <CloseRoundedIcon />
        </IconButton>
      </Stack>

      {body}
    </Drawer>
  );
};
