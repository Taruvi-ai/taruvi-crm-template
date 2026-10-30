/**
 * Create / edit form for a contact.
 *
 * Same dynamic rendering as the record page: every input comes from
 * `field_definitions` (module = `contact`) grouped by `field_groups`, so an
 * admin who adds, renames, hides, requires or reorders a field sees it here
 * with no code change.
 *
 * Write rules:
 *   - never send `id` or `created_at` (both DB-supplied)
 *   - stamp `updated_at` on every update via `withUpdatedAt()` — no DB trigger
 *   - `email` is NOT NULL and unique; the duplicate is surfaced in
 *     plain language rather than as a constraint name
 *
 * The page is deliberately split in two — see `ContactFormBody` for why.
 */

import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { flushSync } from "react-dom";
import { Link as RouterLink } from "react-router";
import { useForm, useWarnAboutChange } from "@refinedev/core";
import { Create, Edit } from "@refinedev/mui";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { EmptyState } from "./EmptyState";
import { FieldControl } from "./FieldControl";
import {
  buildValuesPayload,
  coerceFieldValue,
  contactDisplayName,
  emptyValueFor,
  isEmptyValue,
  readFieldValue,
} from "./fieldValues";
import { contactErrorMessage, isDuplicateEmailError } from "./errors";
import { useContactFields } from "./useContactFields";
import type { Contact, FieldDefinition, ResolvedFieldGroup } from "./types";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isEmailField = (field: FieldDefinition) =>
  field.storage === "column" && field.column_name === "email";

const validateField = (
  field: FieldDefinition,
  value: unknown,
): string | undefined => {
  if (field.is_required && field.field_type !== "checkbox" && isEmptyValue(value)) {
    return `${field.label} is required.`;
  }
  if (isEmailField(field)) {
    const email = String(value ?? "").trim();
    if (email === "") return "Email is required — it identifies the contact.";
    if (!EMAIL_PATTERN.test(email)) {
      return "Enter a valid email address, e.g. jane@acme.com";
    }
  }
  return undefined;
};

/**
 * One field's row, memoised.
 *
 * A contact carries ~109 rendered fields and every value lives in one `values`
 * map, so without this boundary a single keystroke re-rendered all 109 MUI
 * controls (plus the network-backed account/owner pickers). The memo holds
 * because every prop is either a primitive or a stable reference: `field` comes
 * from the memoised field layout, and `onChangeField` / `onBlurField` are
 * `useCallback`s with no deps. The per-field closures are created *inside* the
 * memo, so they only change when this row itself re-renders.
 */
const ContactFieldRow = memo(
  ({
    field,
    value,
    error,
    onChangeField,
    onBlurField,
  }: {
    field: FieldDefinition;
    value: unknown;
    error: string | undefined;
    onChangeField: (field: FieldDefinition, value: unknown) => void;
    onBlurField: (field: FieldDefinition) => void;
  }) => (
    <Box id={`contact-field-${field.id}`}>
      <FieldControl
        field={field}
        value={value}
        onChange={(next) => onChangeField(field, next)}
        onBlur={() => onBlurField(field)}
        error={error}
      />
    </Box>
  ),
);
ContactFieldRow.displayName = "ContactFieldRow";

/** What the page shell's footer button reaches into the body for. */
export type ContactFormHandle = { submit: () => void };

type ContactFormBodyProps = {
  action: "create" | "edit";
  /**
   * Every group, in `position` order — **layout only**. Repeatable groups are
   * rendered as a one-line note here, never as inputs.
   */
  groups: ResolvedFieldGroup[];
  /**
   * **`flatFields` — the flat-only flatten. Never `fields`.**
   *
   * This array drives `validateField`, the seed loop, the coercion loop and
   * `buildValuesPayload`. Widening it to include repeatable-group fields breaks
   * the page two ways at once:
   *
   * 1. An `is_required` field inside a repeatable group makes contact creation
   *    **permanently unsatisfiable** — validation demands a value and the form
   *    renders no control that could supply one.
   * 2. `buildValuesPayload` would write those fields straight back into
   *    `contacts.custom_fields`, resurrecting the flat storage that repeatable
   *    groups exist to retire — silently, with no error.
   */
  fields: FieldDefinition[];
  fieldsLoading: boolean;
  fieldsError: boolean;
  refetch: () => void;
  record: Contact | undefined;
  onFinish: (values: unknown) => Promise<unknown>;
  redirect: (to: "list") => void;
  ref: Ref<ContactFormHandle>;
};

/**
 * Everything that changes as the user types.
 *
 * Kept apart from the page shell on purpose: `values` used to live next to the
 * `<Create>` / `<Edit>` wrapper, so every keystroke re-rendered Refine's page
 * chrome — breadcrumb, card, header and footer buttons — on top of the fields.
 * With the state down here the wrapper renders once and a keystroke touches only
 * this subtree (and, thanks to `ContactFieldRow`, only the edited row within it).
 *
 * The shell still owns the footer buttons so the page keeps Refine's standard
 * layout; it triggers a save through the imperative handle below.
 */
const ContactFormBody = ({
  action,
  groups,
  fields,
  fieldsLoading,
  fieldsError,
  refetch,
  record,
  onFinish,
  redirect,
  ref,
}: ContactFormBodyProps) => {
  const { setWarnWhen } = useWarnAboutChange();

  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [dirty, setDirty] = useState(false);
  const seeded = useRef(false);

  /*
   * `setValue` / `blurField` are handed to ~109 memoised rows, so they have to
   * keep a stable identity or the memo never holds. They read the latest
   * `values` / `touched` through refs instead of through their closure.
   */
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const touchedRef = useRef(touched);
  touchedRef.current = touched;

  /* Seed once the field layout (and, when editing, the record) has arrived. */
  useEffect(() => {
    if (seeded.current || fields.length === 0) return;
    if (action === "edit" && !record) return;

    const next: Record<string, unknown> = {};
    for (const field of fields) {
      const stored = action === "edit" ? readFieldValue(record, field) : undefined;
      next[field.id] = stored === undefined || stored === null
        ? emptyValueFor(field.field_type)
        : stored;
    }
    setValues(next);
    seeded.current = true;
  }, [action, fields, record]);

  useEffect(() => {
    setWarnWhen?.(dirty);
    return () => setWarnWhen?.(false);
  }, [dirty, setWarnWhen]);

  const setValue = useCallback((field: FieldDefinition, value: unknown) => {
    setDirty(true);
    setValues((prev) => ({ ...prev, [field.id]: value }));
    if (touchedRef.current[field.id]) {
      setErrors((prev) => ({ ...prev, [field.id]: validateField(field, value) }));
    }
  }, []);

  const blurField = useCallback((field: FieldDefinition) => {
    setTouched((prev) => (prev[field.id] ? prev : { ...prev, [field.id]: true }));
    setErrors((prev) => ({
      ...prev,
      [field.id]: validateField(field, valuesRef.current[field.id]),
    }));
  }, []);

  const submit = async () => {
    const nextErrors: Record<string, string | undefined> = {};
    for (const field of fields) {
      nextErrors[field.id] = validateField(field, values[field.id]);
    }
    setErrors(nextErrors);
    setTouched(
      Object.fromEntries(fields.map((field) => [field.id, true])),
    );

    const firstInvalid = fields.find((field) => nextErrors[field.id]);
    if (firstInvalid) {
      setSubmitError(
        "Some fields need attention before this contact can be saved.",
      );
      document
        .getElementById(`contact-field-${firstInvalid.id}`)
        ?.querySelector<HTMLElement>("input, textarea, select")
        ?.focus();
      return;
    }

    setSubmitError(undefined);

    const coerced: Record<string, unknown> = {};
    for (const field of fields) {
      coerced[field.id] = coerceFieldValue(field.field_type, values[field.id]);
    }

    // `id` and `created_at` are DB-supplied and never sent.
    const payload = buildValuesPayload(
      fields,
      coerced,
      action === "edit" ? (record?.custom_fields ?? {}) : {},
    );

    try {
      await onFinish(
        (action === "create"
          ? { ...payload, email_status: record?.email_status ?? "active" }
          : withUpdatedAt(payload)) as never,
      );
      // Flushed synchronously: `UnsavedChangesDialog` only stops intercepting
      // navigation after a re-render, so a batched update would still pop
      // "Unsaved Changes" over the redirect.
      flushSync(() => {
        setDirty(false);
        setWarnWhen?.(false);
      });
      redirect("list");
    } catch (error) {
      setSubmitError(
        contactErrorMessage(
          error,
          action === "create"
            ? "Could not create this contact. Check the fields and try again."
            : "Could not save your changes. Check the fields and try again.",
        ),
      );
      if (isDuplicateEmailError(error)) {
        const emailField = fields.find(isEmailField);
        if (emailField) {
          setErrors((prev) => ({
            ...prev,
            [emailField.id]: "This email is already used by another contact.",
          }));
          document
            .getElementById(`contact-field-${emailField.id}`)
            ?.querySelector<HTMLElement>("input")
            ?.focus();
        }
      }
    }
  };

  // Re-created every render on purpose: `submit` closes over the current
  // `values`, and the shell only ever reads it at click time.
  useImperativeHandle(ref, () => ({ submit: () => void submit() }));

  // Cheap to re-run per keystroke — the expensive part, the ~109 controls, sits
  // behind `ContactFieldRow`'s memo and only the edited row actually re-renders.
  const renderFields = () => {
    if (fieldsError) {
      return (
        <EmptyState
          variant="error"
          heading="Unable to load the field layout"
          body="The contact field layout couldn't be fetched."
          action={
            <Button variant="contained" onClick={() => refetch()}>
              Try again
            </Button>
          }
        />
      );
    }

    if (fieldsLoading || (action === "edit" && !record)) {
      return (
        <Box aria-busy="true">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} variant="rounded" height={56} sx={{ mb: 2 }} />
          ))}
        </Box>
      );
    }

    if (groups.length === 0) {
      return (
        <EmptyState
          variant="no-data"
          heading="No contact fields are set up yet"
          body="An admin configures which fields appear here under Manage Fields."
        />
      );
    }

    return groups.map((group, groupIndex) => {
      const name = group.group?.name ?? "Ungrouped fields";

      /*
       * Repeatable groups are show-page-only, by design.
       *
       * Every child editor in this repo — Tags, Lists, Tasks, Notes,
       * DealContacts — is show-page-only, and no client flow anywhere creates a
       * parent and then its children. Buffering instances here and
       * flushing them after `onFinish` would introduce this codebase's first
       * partial-write failure mode, with no transaction and no safe
       * compensating action.
       *
       * The group still occupies its position in the layout so the form's
       * shape matches the record page and the group doesn't look deleted.
       */
      if (group.group?.is_repeatable) {
        return (
          <Box key={group.group.id}>
            <Typography
              variant="subtitle2"
              component="h2"
              sx={{
                textTransform: "none",
                letterSpacing: "0.05em",
                color: "text.secondary",
                mt: groupIndex === 0 ? 0 : 4,
                mb: 1.75,
              }}
            >
              {name}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {action === "create"
                ? `${name} — added on the contact's record once it's created.`
                : `${name} — added on the contact's record.`}
            </Typography>
          </Box>
        );
      }

      return (
        <Box key={group.group?.id ?? `ungrouped-${groupIndex}`}>
          <Typography
            variant="subtitle2"
            component="h2"
            sx={{
              textTransform: "none",
              letterSpacing: "0.05em",
              color: "text.secondary",
              mt: groupIndex === 0 ? 0 : 4,
              mb: 1.75,
            }}
          >
            {name}
          </Typography>

          <Stack spacing={2}>
            {group.fields.map((field) => (
              <ContactFieldRow
                key={field.id}
                field={field}
                value={values[field.id]}
                error={touched[field.id] ? errors[field.id] : undefined}
                onChangeField={setValue}
                onBlurField={blurField}
              />
            ))}
          </Stack>
        </Box>
      );
    });
  };

  return (
    <>
      {submitError ? (
        <Alert severity="error" role="alert" sx={{ mb: 2 }}>
          {submitError}
        </Alert>
      ) : null}

      {/*
        A contact carries ~109 fields, so tagging every optional one would be
        pure noise. The required ones are the informative signal — this legend
        gives the `*` its meaning in text, which is what UI_Guidelines §4.3
        actually asks for ("required marked in text, not asterisk-color alone").
      */}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Fields marked <Box component="span" sx={{ color: "error.main" }}>*</Box>{" "}
        are required. Everything else is optional.
      </Typography>

      <Box
        component="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {renderFields()}
      </Box>
    </>
  );
};

export type ContactFormProps = {
  action: "create" | "edit";
};

/**
 * The page shell: Refine's `<Create>` / `<Edit>` chrome and the footer buttons.
 *
 * Holds no per-keystroke state, so typing never re-renders any of this.
 */
export const ContactForm = ({ action }: ContactFormProps) => {
  /*
   * `flatFields`, never `fields` — see `ContactFormBodyProps.fields`. `groups`
   * stays the full list because it is used for *layout*: a repeatable group
   * keeps its position and renders an explanatory note instead of inputs.
   */
  const {
    groups,
    flatFields,
    isLoading: fieldsLoading,
    isError: fieldsError,
    refetch,
  } = useContactFields();

  const { onFinish, query, formLoading, mutation, redirect } = useForm<Contact>({
    resource: "contacts",
    action,
    redirect: false,
    // The form shows its own error (banner + field message, via
    // `contactErrorMessage`); Refine's default toast would repeat it as a raw
    // "Data integrity error … status code: 409".
    errorNotification: false,
  });

  const record = query?.data?.data;
  const body = useRef<ContactFormHandle>(null);

  const Wrapper = action === "create" ? Create : Edit;
  const heading = action === "create" ? "New contact" : `Edit ${contactDisplayName(record)}`;
  const submitLabel = action === "create" ? "Create contact" : "Save changes";
  const isSubmitting = formLoading || mutation.isPending;

  const footerButtons = (
    <Stack direction="row" spacing={1.25} justifyContent="flex-end" sx={{ mt: 3 }}>
      <Button variant="outlined" component={RouterLink} to="/contacts">
        Cancel
      </Button>
      <Button
        variant="contained"
        onClick={() => body.current?.submit()}
        disabled={isSubmitting}
        startIcon={
          isSubmitting ? <CircularProgress size={16} color="inherit" /> : undefined
        }
      >
        {isSubmitting ? "Saving…" : submitLabel}
      </Button>
    </Stack>
  );

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Wrapper
        title={
          <Typography variant="h2" component="h1">
            {heading}
          </Typography>
        }
        footerButtons={footerButtons}
        isLoading={false}
      >
        <ContactFormBody
          ref={body}
          action={action}
          groups={groups}
          fields={flatFields}
          fieldsLoading={fieldsLoading}
          fieldsError={fieldsError}
          refetch={refetch}
          record={record}
          onFinish={onFinish as (values: unknown) => Promise<unknown>}
          redirect={redirect as (to: "list") => void}
        />
      </Wrapper>
    </Box>
  );
};
