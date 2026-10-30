import { useId, useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormHelperText from "@mui/material/FormHelperText";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FilterAltOffRoundedIcon from "@mui/icons-material/FilterAltOffRounded";
import RuleRoundedIcon from "@mui/icons-material/RuleRounded";
import type { LookupOption } from "../../hooks/useLookup";
import { taruviTokens } from "../../theme/themeOptions";
import {
  appendToGroup,
  countConditions,
  isGroup,
  issuesFor,
  newCondition,
  newGroup,
  patchCondition,
  pathKey,
  removeNodeAt,
  setGroupOp,
  updateNodeAt,
  type CriteriaIssue,
  type CriteriaPath,
} from "./criteria";
import { operatorArity, operatorLabel, operatorsForField } from "./operators";
import type { CatalogField, FieldCatalog } from "./useFieldCatalog";
import {
  OBJECT_LABELS,
  type ConditionNode,
  type ConditionObject,
  type CriteriaNode,
  type FieldType,
  type GroupNode,
  type Quantifier,
  type SegmentModule,
  type SegmentOperator,
} from "./types";

/**
 * The segment condition builder — a "Segment Conditions" tree styled to the
 * Taruvi design system.
 *
 * It reads and writes exactly the segment criteria shape (see `types.ts`): a root group with
 * `op` + `conditions`, where a condition is
 * `{object, field, operator, value, quantifier?}` and a nested group is another
 * `{op, conditions}`. Nesting is unbounded.
 *
 * Deliberate parity choices:
 * - The **object picker** (Contact / Deal / Account) sits first on every row,
 *   because cross-object filtering is the whole reason their segments work —
 *   "Auto No Home" filters contacts by *deal* fields.
 * - The **quantifier** appears only when the row reaches outside the segment's
 *   own module, where it is required, and defaults to `exists`.
 * - The AND/OR join belongs to the *group*, so the first connector in a group
 *   is the control and later connectors echo it as text. Two controls that
 *   silently write the same value would imply per-row joins the format cannot
 *   store.
 */

const CROSS_OBJECT_HINT: Record<Quantifier, string> = {
  exists: "has at least one",
  not_exists: "has no",
};

const QUANTIFIER_OPTIONS: { value: Quantifier; label: string }[] = [
  { value: "exists", label: "has at least one" },
  { value: "not_exists", label: "has none" },
];

const OBJECT_OPTIONS: ConditionObject[] = ["contact", "deal", "account"];

type BuilderContext = {
  module: SegmentModule;
  catalog: FieldCatalog;
  issues: CriteriaIssue[];
  showErrors: boolean;
  onChange: (next: GroupNode) => void;
  root: GroupNode;
  /** Distinguishes the include tree from the exclude tree in generated ids. */
  idBase: string;
};

const inputTypeFor = (fieldType: FieldType | undefined): string => {
  switch (fieldType) {
    case "date":
      return "date";
    case "datetime":
      return "datetime-local";
    case "number":
    case "money":
      return "number";
    default:
      return "text";
  }
};

/**
 * The picker's second line — `location_city · repeats per location`.
 *
 * A repeatable field is also `storage="jsonb"`, but "custom field" would tell
 * the user its values sit in `custom_fields`, which is exactly where they are
 * not. The repeats note is strictly more informative, so it replaces rather
 * than joins — and it lands on the one control where the field is chosen, next
 * to the "Locations (repeats)" section header.
 */
const subtitleSuffix = (option: CatalogField): string => {
  if (option.isRepeatable) return ` · repeats per ${option.instanceNoun.toLowerCase()}`;
  return option.storage === "jsonb" ? " · custom field" : "";
};

/** The operand as a hint should read it back: quoted, and joined per arity. */
const hintValue = (condition: ConditionNode): string => {
  const quote = (value: unknown) => `"${String(value)}"`;

  switch (operatorArity(condition.operator)) {
    case "none":
      return "";
    case "list": {
      const list = Array.isArray(condition.value) ? condition.value : [];
      return list.length > 0 ? ` ${list.map(quote).join(", ")}` : "";
    }
    case "two": {
      const pair = Array.isArray(condition.value) ? condition.value : [];
      return pair[0] === undefined || pair[1] === undefined
        ? ""
        : ` ${quote(pair[0])} and ${quote(pair[1])}`;
    }
    default:
      return condition.value === undefined || condition.value === ""
        ? ""
        : ` ${quote(condition.value)}`;
  }
};

const choicesFor = (definition: CatalogField | undefined): string[] =>
  Array.isArray(definition?.options?.choices) ? definition.options.choices : [];

/** A fresh, type-appropriate value when the operator's arity changes. */
const blankValueFor = (operator: SegmentOperator): unknown => {
  switch (operatorArity(operator)) {
    case "none":
      return undefined;
    case "two":
      return ["", ""];
    case "list":
      return [];
    default:
      return "";
  }
};

type ValueEditorProps = {
  condition: ConditionNode;
  definition: CatalogField | undefined;
  catalog: FieldCatalog;
  error: string | undefined;
  onChange: (value: unknown) => void;
};

/**
 * The value control for a reference field (deal status, industry, owner, …).
 *
 * Not free-text: the stored value is a row id, so only real rows can be picked.
 * The choices are the *active* rows; a condition saved against a row that has
 * since been deactivated still shows its name rather than a bare uuid.
 */
const ReferenceValueEditor = ({
  condition,
  definition,
  catalog,
  options,
  error,
  onChange,
}: ValueEditorProps & { options: LookupOption[] }) => {
  const optionFor = (id: unknown): LookupOption | null => {
    if (id == null || id === "") return null;
    const key = String(id);
    return (
      options.find((option) => option.id === key) ?? {
        id: key,
        label: catalog.valueLabel(definition, key),
      }
    );
  };

  const shared = {
    size: "small" as const,
    options,
    getOptionLabel: (option: LookupOption) => option.label,
    isOptionEqualToValue: (option: LookupOption, selected: LookupOption) =>
      option.id === selected.id,
    sx: { flex: "2 1 240px", minWidth: 0 },
  };

  if (operatorArity(condition.operator) === "list") {
    const list = Array.isArray(condition.value) ? condition.value : [];
    const selected = list
      .map(optionFor)
      .filter((option): option is LookupOption => option !== null);

    return (
      <Autocomplete<LookupOption, true>
        {...shared}
        multiple
        value={selected}
        onChange={(_event, next) => onChange(next.map((option) => option.id))}
        renderValue={(values, getItemProps) =>
          values.map((option, index) => {
            const { key, ...itemProps } = getItemProps({ index });
            return <Chip key={key} size="small" label={option.label} {...itemProps} />;
          })
        }
        renderInput={(params) => (
          <TextField
            {...params}
            label="Values"
            placeholder="Choose one or more"
            error={Boolean(error)}
            helperText={error}
          />
        )}
      />
    );
  }

  return (
    <Autocomplete<LookupOption>
      {...shared}
      value={optionFor(condition.value)}
      onChange={(_event, next) => onChange(next?.id ?? "")}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Value"
          error={Boolean(error)}
          helperText={error}
        />
      )}
    />
  );
};

const ValueEditor = (props: ValueEditorProps) => {
  const { condition, definition, catalog, error, onChange } = props;
  const arity = operatorArity(condition.operator);
  const referenceOptions = catalog.referenceOptionsFor(definition);
  const fieldType = definition?.field_type;
  const choices = choicesFor(definition);
  const inputType = inputTypeFor(fieldType);

  if (arity === "none") {
    return (
      <Box sx={{ flex: "2 1 220px", minWidth: 0, alignSelf: "center" }}>
        <Typography variant="body2" color="text.secondary">
          No value needed
        </Typography>
      </Box>
    );
  }

  if (referenceOptions && (arity === "one" || arity === "list")) {
    return <ReferenceValueEditor {...props} options={referenceOptions} />;
  }

  if (arity === "two") {
    const pair = Array.isArray(condition.value) ? condition.value : ["", ""];

    return (
      <Box sx={{ flex: "2 1 260px", minWidth: 0 }}>
        <Box sx={{ display: "flex", gap: 1 }}>
          <TextField
            size="small"
            fullWidth
            label="From"
            type={inputType}
            value={pair[0] ?? ""}
            error={Boolean(error)}
            slotProps={{ inputLabel: { shrink: true } }}
            onChange={(event) => onChange([event.target.value, pair[1] ?? ""])}
          />
          <TextField
            size="small"
            fullWidth
            label="To"
            type={inputType}
            value={pair[1] ?? ""}
            error={Boolean(error)}
            slotProps={{ inputLabel: { shrink: true } }}
            onChange={(event) => onChange([pair[0] ?? "", event.target.value])}
          />
        </Box>
        {error ? <FormHelperText error>{error}</FormHelperText> : null}
      </Box>
    );
  }

  if (arity === "list") {
    const list = Array.isArray(condition.value) ? (condition.value as string[]) : [];

    return (
      <Autocomplete<string, true, false, true>
        multiple
        freeSolo
        size="small"
        options={choices}
        value={list}
        onChange={(_event, next) => onChange(next)}
        sx={{ flex: "2 1 240px", minWidth: 0 }}
        renderValue={(values, getItemProps) =>
          values.map((option, index) => {
            const { key, ...itemProps } = getItemProps({ index });
            return <Chip key={key} size="small" label={option} {...itemProps} />;
          })
        }
        renderInput={(params) => (
          <TextField
            {...params}
            label="Values"
            placeholder="Type a value, press Enter"
            error={Boolean(error)}
            helperText={error}
          />
        )}
      />
    );
  }

  if (fieldType === "checkbox") {
    return (
      <TextField
        select
        size="small"
        label="Value"
        sx={{ flex: "2 1 220px", minWidth: 0 }}
        value={condition.value === true || condition.value === "true" ? "true" : "false"}
        error={Boolean(error)}
        helperText={error}
        onChange={(event) => onChange(event.target.value === "true")}
      >
        <MenuItem value="true">Checked</MenuItem>
        <MenuItem value="false">Not checked</MenuItem>
      </TextField>
    );
  }

  if (choices.length > 0) {
    return (
      <Autocomplete<string, false, false, true>
        freeSolo
        size="small"
        options={choices}
        value={typeof condition.value === "string" ? condition.value : ""}
        inputValue={typeof condition.value === "string" ? condition.value : ""}
        onChange={(_event, next) => onChange(next ?? "")}
        onInputChange={(_event, next) => onChange(next)}
        sx={{ flex: "2 1 220px", minWidth: 0 }}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Value"
            error={Boolean(error)}
            helperText={error ?? "Choose an option or type your own"}
          />
        )}
      />
    );
  }

  return (
    <TextField
      size="small"
      label="Value"
      type={inputType}
      sx={{ flex: "2 1 220px", minWidth: 0 }}
      value={typeof condition.value === "string" || typeof condition.value === "number" ? condition.value : ""}
      error={Boolean(error)}
      helperText={error}
      slotProps={inputType === "text" ? undefined : { inputLabel: { shrink: true } }}
      onChange={(event) => onChange(event.target.value)}
    />
  );
};

type ConditionRowProps = {
  condition: ConditionNode;
  path: CriteriaPath;
  index: number;
  ctx: BuilderContext;
};

const ConditionRow = ({ condition, path, index, ctx }: ConditionRowProps) => {
  const { module, catalog, issues, showErrors, root, onChange } = ctx;

  const rowIssues = showErrors ? issuesFor(issues, path) : [];
  const issueFor = (target: CriteriaIssue["target"]) =>
    rowIssues.find((issue) => issue.target === target)?.message;

  const definition = condition.field
    ? catalog.lookup(condition.object, condition.field)
    : undefined;
  const fields = catalog.fieldsFor(condition.object);
  const allowedOperators = operatorsForField(definition);
  const crossObject = condition.object !== module;

  const patch = (next: Partial<ConditionNode>) => {
    onChange(
      updateNodeAt(root, path, (node) =>
        isGroup(node) ? node : patchCondition(node, next, module),
      ),
    );
  };

  const handleObjectChange = (object: ConditionObject) => {
    // The field list is per-object, so the old field can't survive the switch.
    patch({
      object,
      field: "",
      operator: "eq",
      value: "",
      quantifier: object === module ? undefined : (condition.quantifier ?? "exists"),
    });
  };

  const handleFieldChange = (next: CatalogField | null) => {
    if (!next) {
      patch({ field: "", value: "" });
      return;
    }

    const operators = operatorsForField(next);
    const operator = operators.includes(condition.operator) ? condition.operator : operators[0];

    patch({
      field: next.field_key,
      operator,
      value: blankValueFor(operator),
    });
  };

  const handleOperatorChange = (operator: SegmentOperator) => {
    const sameShape = operatorArity(operator) === operatorArity(condition.operator);
    patch({ operator, value: sameShape ? condition.value : blankValueFor(operator) });
  };

  /**
   * The plain-English reading of the row, stated where the mistake would
   * otherwise be made.
   *
   * For a repeatable field the row is a traversal, and "City contains Austin"
   * looks identical to a plain field condition while meaning something quite
   * different: it is satisfied by *any one* of the contact's locations. Saying
   * so here is what stops a user from reading a count as "their Austin office"
   * when it is really "one of their locations is in Austin" — the same confusion that,
   * left unstated, makes a same-group And feel like it should work.
   */
  const rowHint = ((): string | null => {
    if (!definition) return null;

    if (crossObject) {
      return `Matches ${module}s that ${CROSS_OBJECT_HINT[condition.quantifier ?? "exists"]} related ${OBJECT_LABELS[condition.object].toLowerCase()} where ${definition.label} ${operatorLabel(condition.operator, definition.field_type)}.`;
    }

    if (definition.isRepeatable) {
      const one = definition.instanceNoun.toLowerCase();
      return `Matches ${module}s with at least one ${one} where ${definition.label} ${operatorLabel(condition.operator, definition.field_type)}${hintValue(condition)}. A ${module} with several ${one}s matches if any one of them does.`;
    }

    return null;
  })();

  return (
    <Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "flex-start" }}>
        <TextField
          select
          size="small"
          label="Object"
          value={condition.object}
          sx={{ flex: "1 1 130px", minWidth: 0 }}
          onChange={(event) => handleObjectChange(event.target.value as ConditionObject)}
        >
          {OBJECT_OPTIONS.map((object) => (
            <MenuItem key={object} value={object}>
              {OBJECT_LABELS[object]}
            </MenuItem>
          ))}
        </TextField>

        {crossObject ? (
          <TextField
            select
            size="small"
            label="Related record"
            value={condition.quantifier ?? "exists"}
            error={Boolean(issueFor("quantifier"))}
            helperText={issueFor("quantifier")}
            sx={{ flex: "1 1 160px", minWidth: 0 }}
            onChange={(event) => patch({ quantifier: event.target.value as Quantifier })}
          >
            {QUANTIFIER_OPTIONS.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>
        ) : null}

        <Autocomplete<CatalogField>
          size="small"
          options={fields}
          value={definition ?? null}
          groupBy={(option) => option.groupName}
          getOptionLabel={(option) => option.label}
          isOptionEqualToValue={(option, selected) => option.field_key === selected.field_key}
          onChange={(_event, next) => handleFieldChange(next)}
          sx={{ flex: "2 1 220px", minWidth: 0 }}
          renderOption={(props, option) => {
            const { key, ...optionProps } = props;
            return (
              <li key={key} {...optionProps}>
                <Box>
                  <Typography variant="body2">{option.label}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {option.field_key}
                    {subtitleSuffix(option)}
                  </Typography>
                </Box>
              </li>
            );
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Field"
              error={Boolean(issueFor("field"))}
              helperText={issueFor("field")}
            />
          )}
        />

        <TextField
          select
          size="small"
          label="Comparison"
          value={condition.operator}
          error={Boolean(issueFor("operator"))}
          helperText={issueFor("operator")}
          sx={{ flex: "1 1 180px", minWidth: 0 }}
          onChange={(event) => handleOperatorChange(event.target.value as SegmentOperator)}
        >
          {allowedOperators.map((operator) => (
            <MenuItem key={operator} value={operator}>
              {operatorLabel(operator, definition?.field_type)}
            </MenuItem>
          ))}
        </TextField>

        <ValueEditor
          condition={condition}
          definition={definition}
          catalog={catalog}
          error={issueFor("value")}
          onChange={(value) => patch({ value })}
        />

        <IconButton
          aria-label={`Remove condition ${index + 1}`}
          onClick={() => onChange(removeNodeAt(root, path))}
          sx={{ mt: 0.25 }}
        >
          <DeleteOutlineRoundedIcon />
        </IconButton>
      </Box>

      {rowHint ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
          {rowHint}
        </Typography>
      ) : null}
    </Box>
  );
};

type GroupEditorProps = {
  group: GroupNode;
  path: CriteriaPath;
  ctx: BuilderContext;
};

const GroupEditor = ({ group, path, ctx }: GroupEditorProps) => {
  const { module, root, onChange, issues, showErrors } = ctx;
  const isRoot = path.length === 0;
  const groupIssue = showErrors
    ? issuesFor(issues, path).find((issue) => issue.target === "group")?.message
    : undefined;

  const children = group.conditions.map((child: CriteriaNode, index: number) => {
    const childPath = [...path, index];

    return (
      <Box key={pathKey(childPath)}>
        {index > 0 ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, my: 1.5 }}>
            {index === 1 ? (
              <ToggleButtonGroup
                exclusive
                size="small"
                value={group.op}
                aria-label="Combine the conditions in this group"
                onChange={(_event, next) => {
                  if (next) onChange(setGroupOp(root, path, next));
                }}
              >
                <ToggleButton value="AND">And</ToggleButton>
                <ToggleButton value="OR">Or</ToggleButton>
              </ToggleButtonGroup>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 700 }}>
                {group.op === "AND" ? "And" : "Or"}
              </Typography>
            )}
            <Box sx={{ flex: 1, borderTop: `1px solid ${taruviTokens.surface.borderLight}` }} />
          </Box>
        ) : null}

        {isGroup(child) ? (
          <GroupEditor group={child} path={childPath} ctx={ctx} />
        ) : (
          <ConditionRow condition={child} path={childPath} index={index} ctx={ctx} />
        )}
      </Box>
    );
  });

  const actions = (
    <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
      <Button
        size="small"
        variant="outlined"
        startIcon={<AddRoundedIcon />}
        onClick={() => onChange(appendToGroup(root, path, newCondition(module)))}
      >
        Add another condition
      </Button>
      <Button
        size="small"
        variant="text"
        startIcon={<AccountTreeRoundedIcon />}
        onClick={() => onChange(appendToGroup(root, path, newGroup(module)))}
      >
        Add condition group
      </Button>
    </Stack>
  );

  if (isRoot) {
    return (
      <Box>
        {children}
        {groupIssue ? (
          <FormHelperText error role="alert">
            {groupIssue}
          </FormHelperText>
        ) : null}
        <Box sx={{ mt: group.conditions.length > 0 ? 2 : 0 }}>{actions}</Box>
      </Box>
    );
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        borderLeft: `3px solid ${taruviTokens.button.primaryDefault}`,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          mb: 1.5,
        }}
      >
        <Chip variant="tagBlue" size="small" label="Condition group" />
        <IconButton
          aria-label="Remove condition group"
          size="small"
          onClick={() => onChange(removeNodeAt(root, path))}
        >
          <DeleteOutlineRoundedIcon />
        </IconButton>
      </Box>

      {children}

      {groupIssue ? (
        <FormHelperText error role="alert">
          {groupIssue}
        </FormHelperText>
      ) : null}

      <Box sx={{ mt: 2 }}>{actions}</Box>
    </Paper>
  );
};

export type ConditionBuilderProps = {
  /** Section heading, e.g. "Segment conditions". */
  title: string;
  /** One-line explanation shown under the heading. */
  description: string;
  value: GroupNode;
  onChange: (next: GroupNode) => void;
  module: SegmentModule;
  catalog: FieldCatalog;
  issues: CriteriaIssue[];
  showErrors: boolean;
  /** Distinguishes the include tree from the exclude tree for ids. */
  idBase: string;
};

export const ConditionBuilder = ({
  title,
  description,
  value,
  onChange,
  module,
  catalog,
  issues,
  showErrors,
  idBase,
}: ConditionBuilderProps) => {
  const headingId = `${useId()}-${idBase}-heading`;
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const total = countConditions(value);
  const ctx: BuilderContext = {
    module,
    catalog,
    issues,
    showErrors,
    onChange,
    root: value,
    idBase,
  };

  return (
    <Box component="section" aria-labelledby={headingId} sx={{ mt: 4 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 2,
          flexWrap: "wrap",
        }}
      >
        <Box>
          <Typography
            id={headingId}
            component="h2"
            sx={{
              fontFamily: "Quicksand",
              fontWeight: 600,
              fontSize: 13,
              letterSpacing: "0.05em",
              textTransform: "none",
              color: "text.secondary",
            }}
          >
            {title}
            {total > 0 ? ` (${total})` : ""}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {description}
          </Typography>
        </Box>

        <Button
          size="small"
          variant="text"
          startIcon={<FilterAltOffRoundedIcon />}
          disabled={total === 0}
          onClick={() => setConfirmClearOpen(true)}
        >
          Clear all conditions
        </Button>
      </Box>

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, mt: 1.75 }}>
        {catalog.isLoading ? (
          <Box aria-busy="true">
            <Skeleton variant="rounded" height={56} sx={{ mb: 1.5 }} />
            <Skeleton variant="rounded" height={56} width="70%" />
          </Box>
        ) : catalog.isError ? (
          <Box role="alert" sx={{ py: 3, textAlign: "center", color: "text.secondary" }}>
            <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
              Unable to load fields
            </Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              The field list this builder needs could not be fetched, so conditions cannot be
              edited right now.
            </Typography>
            <Button variant="contained" onClick={() => catalog.refetch()}>
              Try again
            </Button>
          </Box>
        ) : value.conditions.length === 0 ? (
          <Box role="status" sx={{ py: 4, textAlign: "center", color: "text.secondary" }}>
            <RuleRoundedIcon aria-hidden="true" sx={{ fontSize: 40, mb: 1.5, display: "block", mx: "auto" }} />
            <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
              No conditions yet
            </Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              A segment with no conditions matches every {module}. Add a condition to narrow it
              down.
            </Typography>
            <Button
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={() => onChange(appendToGroup(value, [], newCondition(module)))}
            >
              Add your first condition
            </Button>
          </Box>
        ) : (
          <GroupEditor group={value} path={[]} ctx={ctx} />
        )}
      </Paper>

      <Dialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        maxWidth="xs"
        fullWidth
        aria-labelledby={`${headingId}-clear-title`}
      >
        <DialogTitle id={`${headingId}-clear-title`}>
          Clear all {total} condition{total === 1 ? "" : "s"}?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            This removes every condition and condition group from{" "}
            <strong>{title.toLowerCase()}</strong>, including any nested groups. This action
            cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={() => setConfirmClearOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            startIcon={<FilterAltOffRoundedIcon />}
            onClick={() => {
              onChange({ op: value.op, conditions: [] });
              setConfirmClearOpen(false);
            }}
          >
            Clear conditions
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
