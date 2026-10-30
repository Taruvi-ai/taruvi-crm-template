import { useMemo, useRef, useState } from "react";
import { useForm } from "@refinedev/react-hook-form";
import { Create, Edit } from "@refinedev/mui";
import { useBack, type HttpError } from "@refinedev/core";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { ConditionBuilder } from "./ConditionBuilder";
import {
  countConditions,
  emptyGroup,
  normalizeCriteria,
  parseCriteria,
  validateCriteria,
} from "./criteria";
import { useFieldCatalog } from "./useFieldCatalog";
import { OBJECT_LABELS, type GroupNode, type SegmentModule, type SegmentRecord } from "./types";

/**
 * Create / edit form for a segment. One component for both actions — the two
 * differ only in the Refine wrapper, the submit label and whether `updated_at`
 * is stamped on the payload.
 */

type SegmentFormValues = {
  name: string;
  description: string;
  module: SegmentModule;
  filter_criteria: GroupNode | null;
  exclusion_criteria: GroupNode | null;
};

/**
 * Segments select contacts (`segments.module` defaults to
 * `contact`). The column accepts `account` and `deal`, so the field is rendered
 * read-only rather than removed: an existing non-contact segment still shows
 * what it selects, and nothing in this form can create one that no compiler
 * would evaluate.
 */
const PHASE_1_MODULE: SegmentModule = "contact";

const sectionTitleSx = {
  fontFamily: "Quicksand",
  fontWeight: 600,
  fontSize: 13,
  letterSpacing: "0.05em",
  textTransform: "none" as const,
  color: "text.secondary",
  mt: 4,
  mb: 1.75,
};

const looksLikeDuplicateName = (error: unknown): boolean => {
  // `segments(name)` is the only unique constraint, so a 409 is a duplicate
  // name. The Taruvi SDK puts the Postgres text in `detail`, not `message`.
  if ((error as HttpError | undefined)?.statusCode === 409) return true;
  const candidate = error as (Partial<HttpError> & { detail?: unknown }) | undefined;
  const message = [
    candidate?.message ?? (error as Error | undefined)?.toString() ?? "",
    typeof candidate?.detail === "string" ? candidate.detail : "",
  ]
    .join(" ")
    .toLowerCase();

  return (
    message.includes("unique") ||
    message.includes("duplicate") ||
    message.includes("already exists")
  );
};

export type SegmentFormProps = {
  mode: "create" | "edit";
};

export const SegmentForm = ({ mode }: SegmentFormProps) => {
  const catalog = useFieldCatalog();
  const goBack = useBack();
  const [showErrors, setShowErrors] = useState(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const {
    refineCore: { onFinish, formLoading, query },
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SegmentRecord, HttpError, SegmentFormValues>({
    mode: "onBlur",
    defaultValues: {
      name: "",
      description: "",
      module: PHASE_1_MODULE,
      filter_criteria: emptyGroup(),
      exclusion_criteria: emptyGroup(),
    },
    refineCoreProps: {
      resource: "segments",
      action: mode,
      redirect: "show",
    },
  });

  const record = query?.data?.data as SegmentRecord | undefined;
  const module: SegmentModule = record?.module ?? PHASE_1_MODULE;

  const rawFilter = watch("filter_criteria");
  const rawExclusion = watch("exclusion_criteria");

  /*
   * Parsed on every render rather than memoised on `rawFilter`.
   *
   * Refine syncs the fetched record into the form field by field, and for a
   * nested value it calls `setValue("filter_criteria.conditions", …)` — which
   * react-hook-form applies by **mutating the object in place**. The reference
   * `watch()` returns is therefore the very same object the `emptyGroup()`
   * default created, so `useMemo(…, [rawFilter])` never saw its dependency
   * change and kept handing back the empty tree it parsed on the first render.
   *
   * The visible effect was that a saved segment opened with "No conditions yet"
   * — and since the editor then held an empty tree, saving again would have
   * written that emptiness back over the stored definition.
   *
   * Parsing unconditionally is cheap (a shallow walk of a handful of rows) and
   * cannot go stale. Don't reintroduce a memo keyed on the watched object.
   */
  const filterTree = parseCriteria(rawFilter);
  const exclusionTree = parseCriteria(rawExclusion);

  const filterIssues = useMemo(
    () => validateCriteria(filterTree, module, catalog.lookup),
    [filterTree, module, catalog.lookup],
  );
  const exclusionIssues = useMemo(
    () => validateCriteria(exclusionTree, module, catalog.lookup),
    [exclusionTree, module, catalog.lookup],
  );

  const criteriaIssues = [...filterIssues, ...exclusionIssues];

  const submit = handleSubmit(async (values) => {
    setShowErrors(true);

    if (criteriaIssues.length > 0) {
      errorSummaryRef.current?.focus();
      return;
    }

    const payload = {
      name: values.name.trim(),
      description: values.description?.trim() ? values.description.trim() : null,
      module,
      filter_criteria: normalizeCriteria(filterTree),
      exclusion_criteria: normalizeCriteria(exclusionTree),
    };

    try {
      // Never `id` or `created_at`: the payload is built explicitly
      // rather than spreading form values, so neither can leak in.
      await onFinish(
        mode === "create"
          ? (payload as unknown as SegmentFormValues)
          : (withUpdatedAt(payload) as unknown as SegmentFormValues),
      );
    } catch (error) {
      if (looksLikeDuplicateName(error)) {
        setError("name", {
          type: "server",
          message: "A segment with this name already exists. Choose a different name.",
        });
        return;
      }
      // Anything else has already been surfaced by the notification provider.
    }
  });

  const busy = isSubmitting || formLoading;
  const saveLabel = mode === "create" ? "Create segment" : "Save changes";

  const footerButtons = (
    <Box sx={{ display: "flex", gap: 1.25, justifyContent: "flex-end", width: "100%" }}>
      <Button variant="outlined" onClick={goBack} disabled={busy}>
        Cancel
      </Button>
      <Button
        variant="contained"
        onClick={submit}
        disabled={busy}
        startIcon={
          busy ? <CircularProgress size={16} color="inherit" /> : <SaveRoundedIcon />
        }
      >
        {busy ? "Saving…" : saveLabel}
      </Button>
    </Box>
  );

  const body = (
    <Box component="form" noValidate onSubmit={submit}>
      {showErrors && criteriaIssues.length > 0 ? (
        <Alert
          severity="error"
          role="alert"
          tabIndex={-1}
          ref={errorSummaryRef}
          sx={{ mb: 3 }}
        >
          <AlertTitle>This segment can&apos;t be saved yet</AlertTitle>
          {criteriaIssues.length === 1
            ? criteriaIssues[0].message
            : `${criteriaIssues.length} conditions need attention — each one is marked below.`}
        </Alert>
      ) : null}

      <TextField
        {...register("name", {
          required: "Enter a name so this segment can be found in the list.",
          // `segments.name` is `maxLength: 200` in the datatable schema.
          maxLength: { value: 200, message: "Use 200 characters or fewer." },
        })}
        label="Segment name"
        required
        fullWidth
        autoComplete="off"
        placeholder="e.g. Auto No Home"
        error={Boolean(errors.name)}
        helperText={errors.name?.message}
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ mb: 2 }}
      />

      <TextField
        {...register("description")}
        label="Description (Optional)"
        fullWidth
        multiline
        minRows={2}
        placeholder="e.g. Referral leads in technology"
        helperText="Shown in the segments list so colleagues know what this selects."
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ mb: 2 }}
      />

      <TextField
        label="Selects"
        value={`${OBJECT_LABELS[module]}s`}
        fullWidth
        disabled
        helperText="Segments select contacts. Conditions can still read deal and account fields."
        slotProps={{ inputLabel: { shrink: true } }}
      />

      <Typography component="h2" sx={sectionTitleSx}>
        Definition
      </Typography>

      <ConditionBuilder
        idBase="include"
        title="Segment conditions"
        description={`${OBJECT_LABELS[module]}s must match these conditions to be in the segment.`}
        value={filterTree}
        module={module}
        catalog={catalog}
        issues={filterIssues}
        showErrors={showErrors}
        onChange={(next) =>
          setValue("filter_criteria", next, { shouldDirty: true, shouldTouch: true })
        }
      />

      <ConditionBuilder
        idBase="exclude"
        title="Exclusions"
        description={`Optional. ${OBJECT_LABELS[module]}s matching these are removed from the segment, even when they match the conditions above.`}
        value={exclusionTree}
        module={module}
        catalog={catalog}
        issues={exclusionIssues}
        showErrors={showErrors}
        onChange={(next) =>
          setValue("exclusion_criteria", next, { shouldDirty: true, shouldTouch: true })
        }
      />

      <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
        {countConditions(filterTree)} condition
        {countConditions(filterTree) === 1 ? "" : "s"} ·{" "}
        {countConditions(exclusionTree)} exclusion
        {countConditions(exclusionTree) === 1 ? "" : "s"}
      </Typography>
    </Box>
  );

  if (mode === "create") {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <Create
          title={
            <Typography variant="h2" component="h1">
              New segment
            </Typography>
          }
          isLoading={busy}
          footerButtons={footerButtons}
        >
          {body}
        </Create>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Edit
        title={
          <Typography variant="h2" component="h1">
            {record?.name ? `Edit ${record.name}` : "Edit segment"}
          </Typography>
        }
        isLoading={formLoading}
        canDelete={false}
        footerButtons={footerButtons}
      >
        {body}
      </Edit>
    </Box>
  );
};
