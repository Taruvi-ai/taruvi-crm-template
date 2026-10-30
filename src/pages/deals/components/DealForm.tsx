import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useBack, useForm, useWarnAboutChange } from "@refinedev/core";
import type { HttpError } from "@refinedev/core";
import { Create, Edit } from "@refinedev/mui";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useDealStatuses, useLookup } from "../../../hooks/useLookup";
import { DEALS_RESOURCE } from "../constants";
import { useDealFieldSchema } from "../hooks/useDealFieldSchema";
import { useOwnerDirectory } from "../hooks/useOwnerDirectory";
import { usePipelineStages, usePipelines } from "../hooks/usePipelineData";
import type { Deal, FieldDefinition } from "../types";
import {
  inputIdOf,
  keyOf,
  outcomeForStage,
  readFieldValue,
  statusIdForOutcome,
  toNumber,
} from "../utils";
import { fromDateTimeInputValue } from "../../../utils/datetime";
import { withUpdatedAt } from "../../../utils/withUpdatedAt";
import { DealFieldInput } from "./DealFieldInput";

/**
 * Pure so both the blur handler (which reads the latest value through a ref) and
 * submit validation can call it without either closing over `values`.
 */
const errorForValue = (
  definition: FieldDefinition,
  value: unknown,
): string | undefined => {
  if (
    definition.is_required &&
    (value === "" || value === null || value === undefined)
  ) {
    return `Enter ${definition.label.toLowerCase()}`;
  }
  if (
    (definition.field_type === "number" || definition.field_type === "money") &&
    value !== "" &&
    value !== null &&
    value !== undefined &&
    toNumber(value) === null
  ) {
    return "Enter a number";
  }
  return undefined;
};

type DealFormBodyProps = {
  action: "create" | "edit";
  record: Deal | undefined;
  onFinish: (values: Record<string, unknown>) => Promise<unknown>;
  formLoading: boolean;
};

/**
 * Everything on the deal form that changes as the user types.
 *
 * The control for each field comes from `field_definitions.field_type`, its
 * destination from `storage` (a real column, or a key inside
 * `deals.custom_fields`), and its choices from `options.choices` — or, for
 * status and lead source, from the `deal_statuses` / `lead_sources` pick lists.
 * Nothing about the deal fields is hardcoded.
 *
 * Kept apart from the page shell on purpose: `values` used to sit next to the
 * `<Create>` / `<Edit>` wrapper, so every keystroke re-rendered Refine's page
 * chrome — breadcrumb, card and header — on top of the fields. With the state
 * down here the wrapper renders once and a keystroke touches only this subtree
 * (and, thanks to `DealFieldInput`, only the edited field within it).
 */
const DealFormBody = ({
  action,
  record,
  onFinish,
  formLoading,
}: DealFormBodyProps) => {
  const back = useBack();
  const { setWarnWhen } = useWarnAboutChange();
  const schema = useDealFieldSchema();
  const owners = useOwnerDirectory();
  const statuses = useDealStatuses();
  const leadSources = useLookup("lead_sources");
  const { pipelines } = usePipelines();

  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [initialised, setInitialised] = useState(action === "create");

  /*
   * A new deal starts on the first active "open" status (§G.2). The statuses
   * load after the form mounts, so this fills the field once they arrive — only
   * while it is still empty, so it never overwrites a choice.
   */
  const { defaultOpenId } = statuses;
  useEffect(() => {
    if (action !== "create" || !defaultOpenId) return;
    setValues((previous) =>
      previous["col:status_id"]
        ? previous
        : { ...previous, "col:status_id": defaultOpenId },
    );
  }, [action, defaultOpenId]);

  const pipelineId = (values["col:pipeline_id"] as string) || null;
  const { stages } = usePipelineStages(pipelineId);

  useEffect(() => {
    if (initialised || !record || schema.isLoading) return;
    const next: Record<string, unknown> = {};
    schema.definitions.forEach((definition) => {
      const raw = readFieldValue(record, definition);
      next[keyOf(definition)] = raw === null || raw === undefined ? "" : raw;
    });
    setValues(next);
    setInitialised(true);
  }, [initialised, record, schema.isLoading, schema.definitions]);

  /*
   * `setValue` / `markBlurred` are handed to every memoised field row, so they
   * have to keep a stable identity or the memo never holds and each keystroke
   * re-renders the whole form again. They reach the latest `values` / `stages`
   * through refs instead of through their closure.
   */
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const stagesRef = useRef(stages);
  stagesRef.current = stages;
  const statusesRef = useRef(statuses);
  statusesRef.current = statuses;

  const setValue = useCallback((definition: FieldDefinition, value: unknown) => {
    setWarnWhen?.(true);
    setValues((previous) => {
      const next = { ...previous, [keyOf(definition)]: value };
      // A stage belongs to one pipeline; keep the pair coherent.
      if (definition.column_name === "pipeline_id") {
        next["col:stage_id"] = "";
      }
      /**
       * Choosing a stage marked won/lost settles the deal, the same rule the
       * board applies on drop (`outcomeForStage` → `statusIdForOutcome`): a
       * status that already has the stage's outcome is kept, otherwise it
       * becomes the first active status with that outcome.
       *
       * It is written into the visible Status field rather than forced at
       * submit, so the user sees the change and the dropdown stays the final
       * word — edit Status after the stage and the manual choice sticks.
       * Changing the *pipeline* deliberately doesn't re-derive: it only clears
       * the stage, and silently resetting a status nobody touched would be the
       * surprise this whole change is meant to remove.
       */
      if (definition.column_name === "stage_id") {
        const stage =
          stagesRef.current.find((candidate) => candidate.id === value) ?? null;
        next["col:status_id"] =
          statusIdForOutcome(
            (previous["col:status_id"] as string) || null,
            outcomeForStage(stage),
            statusesRef.current,
          ) ?? "";
      }
      return next;
    });
  }, [setWarnWhen]);

  const markBlurred = useCallback((definition: FieldDefinition) => {
    const key = keyOf(definition);
    setErrors((previous) => {
      const message = errorForValue(definition, valuesRef.current[key]);
      if (message === previous[key]) return previous;
      const next = { ...previous };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  }, []);

  const validate = (): Record<string, string> => {
    const found: Record<string, string> = {};
    schema.definitions.forEach((definition) => {
      const message = errorForValue(definition, values[keyOf(definition)]);
      if (message) found[keyOf(definition)] = message;
    });
    return found;
  };

  const coerce = (definition: FieldDefinition, raw: unknown): unknown => {
    if (definition.field_type === "checkbox") return Boolean(raw);
    if (raw === "" || raw === undefined) {
      // NOT NULL columns keep their documented defaults rather than a null.
      if (definition.column_name === "amount") return 0;
      // Statuses may still be loading when an untouched form is submitted.
      if (definition.column_name === "status_id") {
        return statusesRef.current.defaultOpenId ?? null;
      }
      return null;
    }
    if (definition.field_type === "number" || definition.field_type === "money") {
      return toNumber(raw);
    }
    if (definition.field_type === "datetime") {
      // The control hands back local wall clock; the column is UTC.
      return fromDateTimeInputValue(raw);
    }
    return raw;
  };

  const buildPayload = (): Record<string, unknown> => {
    const columns: Record<string, unknown> = {};
    const custom: Record<string, unknown> = { ...(record?.custom_fields ?? {}) };

    schema.definitions.forEach((definition) => {
      const value = coerce(definition, values[keyOf(definition)]);
      if (definition.storage === "column" && definition.column_name) {
        columns[definition.column_name] = value;
      } else if (value !== null || definition.field_key in custom) {
        // Don't write a wall of nulls into `custom_fields` for untouched
        // optional deal fields; only keys that carry a value, or already
        // existed on the record, are sent.
        custom[definition.field_key] = value;
      }
    });

    // `id` and `created_at` are database-supplied — never sent.
    return { ...columns, custom_fields: custom };
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);

    const firstKey = Object.keys(found)[0];
    if (firstKey) {
      const definition = schema.definitions.find(
        (candidate) => keyOf(candidate) === firstKey,
      );
      if (definition) {
        document.getElementById(inputIdOf(definition))?.focus();
      }
      return;
    }

    const payload = buildPayload();
    setWarnWhen?.(false);
    void onFinish(
      action === "create" ? payload : withUpdatedAt(payload),
    );
  };

  const errorCount = Object.keys(errors).length;

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      noValidate
      sx={{ maxWidth: 640 }}
    >
      {errorCount > 0 ? (
        <Alert severity="error" role="alert" sx={{ mb: 3 }}>
          {`${errorCount} field${errorCount === 1 ? "" : "s"} need${
            errorCount === 1 ? "s" : ""
          } attention before this deal can be saved.`}
        </Alert>
      ) : null}

      {schema.isLoading ? (
        <Stack spacing={2} aria-busy="true">
          <Skeleton variant="rounded" height={56} />
          <Skeleton variant="rounded" height={56} />
          <Skeleton variant="rounded" height={56} />
        </Stack>
      ) : null}

      {schema.sections.map((section) => (
        <Box key={section.id} sx={{ mb: 4 }}>
          <Typography
            variant="subtitle2"
            component="h2"
            sx={{
              textTransform: "none",
              letterSpacing: "0.05em",
              color: "text.secondary",
              mt: 4,
              mb: 1.75,
            }}
          >
            {section.name}
          </Typography>
          <Stack spacing={2}>
            {section.fields.map((definition) => (
              <Box key={definition.id}>
                <DealFieldInput
                  definition={definition}
                  value={values[keyOf(definition)] ?? ""}
                  error={errors[keyOf(definition)]}
                  pipelines={pipelines}
                  stages={stages}
                  pipelineId={pipelineId}
                  ownerOptions={owners.options}
                  ownersLoading={owners.isLoading}
                  statuses={statuses}
                  leadSources={leadSources}
                  onChange={setValue}
                  onBlur={markBlurred}
                />
              </Box>
            ))}
          </Stack>
        </Box>
      ))}

      <Stack
        direction="row"
        spacing={1.25}
        justifyContent="flex-end"
        sx={{ mt: 3 }}
      >
        <Button
          variant="outlined"
          onClick={() => back()}
          disabled={formLoading}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={formLoading}
          startIcon={
            formLoading ? (
              <CircularProgress size={16} color="inherit" />
            ) : undefined
          }
        >
          {action === "create"
            ? formLoading
              ? "Creating…"
              : "Create deal"
            : formLoading
              ? "Saving…"
              : "Save deal"}
        </Button>
      </Stack>
    </Box>
  );
};

/**
 * The page shell: Refine's `<Create>` / `<Edit>` chrome. Holds no per-keystroke
 * state, so typing never re-renders any of it.
 */
export const DealForm = ({ action }: { action: "create" | "edit" }) => {
  const { onFinish, query, formLoading } = useForm<
    Deal,
    HttpError,
    Record<string, unknown>
  >({
    resource: DEALS_RESOURCE,
    action,
    redirect: "show",
  });
  const record = query?.data?.data;

  const body = (
    <DealFormBody
      action={action}
      record={record}
      onFinish={onFinish as (values: Record<string, unknown>) => Promise<unknown>}
      formLoading={formLoading}
    />
  );

  if (action === "create") {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <Create
          title={
            <Typography variant="h2" component="h1">
              New deal
            </Typography>
          }
          footerButtons={<></>}
        >
          {body}
        </Create>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Edit
        isLoading={query?.isLoading ?? false}
        canDelete={false}
        title={
          <Typography variant="h2" component="h1">
            {`Edit ${record?.title ?? "deal"}`}
          </Typography>
        }
        footerButtons={<></>}
      >
        {body}
      </Edit>
    </Box>
  );
};
