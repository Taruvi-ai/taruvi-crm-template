/**
 * Inline composer for the record Tasks panel.
 *
 * One form, two uses. A task is forward-looking — assignee, due
 * date, completion. A logged call or meeting is backward-looking: the same row,
 * created already-completed, with `due_at` doubling as *when it happened*
 * exactly as Salesforce's `ActivityDate` does. The "already happened" switch is
 * what picks between them, pre-set per type and always overridable.
 *
 * Only four types are offered: `task`, `call`, `note`, `meeting`.
 * `email` and `sms` are written by other systems through the API, never by
 * hand — they stay fully visible in the panel and its filter,
 * they are simply not creatable here.
 *
 * A **note has no due date and no assignee**, so those two controls are
 * removed for that type rather than rendered dead.
 */

import { useId, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";

import { OwnerAutocomplete } from "../../pages/accounts/OwnerAutocomplete";
import { fromDateTimeInputValue } from "../../utils/datetime";
import type { CreateTaskInput } from "./useRecordTasks";
import {
  COMPOSABLE_TYPES,
  SUBMIT_LABEL,
  TYPE_LABEL,
  type TaskRecordType,
  type TaskType,
} from "./types";

/** Types that carry a schedule, an assignee and a completion state. */
const SCHEDULABLE = new Set<TaskType>(["task", "call", "meeting"]);

/** Past-tense types default to "log it as done"; a task defaults to open. */
const DEFAULT_COMPLETED = new Set<TaskType>(["call", "meeting"]);

const SUBJECT_LABEL: Record<string, string> = {
  task: "Task",
  call: "Call summary",
  note: "Note title (Optional)",
  meeting: "Meeting summary",
};

const SUBJECT_PLACEHOLDER: Record<string, string> = {
  task: "e.g. Send the pricing proposal",
  call: "e.g. Discussed implementation timeline",
  note: "e.g. Prefers email over phone",
  meeting: "e.g. Quarterly business review",
};

const BODY_LABEL: Record<string, string> = {
  task: "Description (Optional)",
  call: "Notes (Optional)",
  note: "Note",
  meeting: "Notes (Optional)",
};

const DUE_LABEL: Record<string, string> = {
  task: "Due date (Optional)",
  call: "When it happened (Optional)",
  meeting: "When it happened (Optional)",
};

const COMPLETED_LABEL: Record<string, string> = {
  task: "Already done",
  call: "Already happened",
  meeting: "Already happened",
};

export type TaskComposerProps = {
  recordType: TaskRecordType;
  recordId: string;
  isSubmitting: boolean;
  onSubmit: (input: CreateTaskInput, onDone: () => void) => void;
};

export const TaskComposer = ({
  recordType,
  recordId,
  isSubmitting,
  onSubmit,
}: TaskComposerProps) => {
  const headingId = useId();
  const [type, setType] = useState<TaskType>("task");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [dueAt, setDueAt] = useState("");
  const [completed, setCompleted] = useState(false);
  const [touched, setTouched] = useState<{ subject: boolean; body: boolean }>({
    subject: false,
    body: false,
  });

  const schedulable = SCHEDULABLE.has(type);

  /**
   * A note is a record of something already written down, so its text is the
   * required field and its title is optional. Every other type is the mirror.
   */
  const subjectRequired = type !== "note";
  const bodyRequired = type === "note";

  const subjectError = useMemo(() => {
    if (!subjectRequired || !touched.subject) return undefined;
    return subject.trim() === ""
      ? `Say what the ${TYPE_LABEL[type].toLowerCase()} is about.`
      : undefined;
  }, [subjectRequired, touched.subject, subject, type]);

  const bodyError = useMemo(() => {
    if (!bodyRequired || !touched.body) return undefined;
    return body.trim() === "" ? "Write the note before saving." : undefined;
  }, [bodyRequired, touched.body, body]);

  const reset = () => {
    setSubject("");
    setBody("");
    setOwnerId(null);
    setDueAt("");
    setType("task");
    setCompleted(false);
    setTouched({ subject: false, body: false });
  };

  const changeType = (next: TaskType) => {
    setType(next);
    setCompleted(DEFAULT_COMPLETED.has(next));
    // A note carries neither, so anything typed into them is dropped rather
    // than written invisibly.
    if (next === "note") {
      setOwnerId(null);
      setDueAt("");
    }
  };

  const submit = () => {
    setTouched({ subject: true, body: true });
    if (subjectRequired && subject.trim() === "") return;
    if (bodyRequired && body.trim() === "") return;

    onSubmit(
      {
        recordType,
        recordId,
        type,
        // A note without its own title still needs a subject the timeline can
        // print; the old Notes panel wrote the same literal.
        subject: subject.trim() || TYPE_LABEL[type],
        body: body.trim() || null,
        ownerId: schedulable ? ownerId : null,
        // Midday local, so converting to a UTC instant can never roll the
        // calendar day backwards for anyone west of Greenwich.
        dueAt: schedulable && dueAt ? fromDateTimeInputValue(`${dueAt}T12:00`) : null,
        completed: schedulable && completed,
      },
      reset,
    );
  };

  return (
    <Box
      component="form"
      aria-labelledby={headingId}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Typography
        id={headingId}
        variant="subtitle2"
        component="h3"
        sx={{ mb: 1.5 }}
      >
        Add to this record
      </Typography>

      <Stack spacing={2}>
        <TextField
          select
          size="small"
          label="Type"
          value={type}
          onChange={(event) => changeType(event.target.value as TaskType)}
          slotProps={{ inputLabel: { shrink: true } }}
        >
          {COMPOSABLE_TYPES.map((option) => (
            <MenuItem key={option} value={option}>
              {TYPE_LABEL[option]}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          size="small"
          label={SUBJECT_LABEL[type]}
          required={subjectRequired}
          placeholder={SUBJECT_PLACEHOLDER[type]}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          onBlur={() => setTouched((state) => ({ ...state, subject: true }))}
          error={Boolean(subjectError)}
          helperText={subjectError}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { "aria-invalid": Boolean(subjectError) },
          }}
        />

        <TextField
          multiline
          minRows={2}
          size="small"
          label={BODY_LABEL[type]}
          required={bodyRequired}
          placeholder="e.g. Confirm the budget and decision maker before sending the proposal"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onBlur={() => setTouched((state) => ({ ...state, body: true }))}
          error={Boolean(bodyError)}
          helperText={bodyError}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { "aria-invalid": Boolean(bodyError) },
          }}
        />

        {schedulable ? (
          <>
            <OwnerAutocomplete
              size="small"
              label="Assignee (Optional)"
              value={ownerId}
              onChange={setOwnerId}
            />

            <TextField
              size="small"
              type="date"
              label={DUE_LABEL[type]}
              value={dueAt}
              onChange={(event) => setDueAt(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />

            <FormControlLabel
              control={
                <Checkbox
                  checked={completed}
                  onChange={(event) => setCompleted(event.target.checked)}
                />
              }
              label={COMPLETED_LABEL[type]}
            />
          </>
        ) : null}

        <Box>
          <Button
            type="submit"
            variant="contained"
            disabled={isSubmitting}
            startIcon={
              isSubmitting ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <AddRoundedIcon />
              )
            }
          >
            {isSubmitting ? "Saving…" : (SUBMIT_LABEL[type] ?? "Add task")}
          </Button>
        </Box>
      </Stack>
    </Box>
  );
};
