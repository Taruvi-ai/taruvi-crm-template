/**
 * Field administration — shared types, enum vocabularies and key derivation.
 *
 * Names and enum values are verified against the live `field_definitions` / `field_groups` schemas. They are DB
 * `CHECK` constraints — sending anything else is a 400, not a silent write.
 */

export type FieldModule = "account" | "contact" | "deal";

export type FieldSource = "system" | "custom";

export type FieldStorage = "column" | "jsonb";

export type FieldType =
  | "text"
  | "textarea"
  | "date"
  | "datetime"
  | "dropdown"
  | "listbox"
  | "radio"
  | "checkbox"
  | "hidden"
  | "money"
  | "number";

/** `options` jsonb — `{"choices": [...]}` for dropdown / listbox / radio. */
export type FieldOptions = { choices?: string[] } | null;

export type FieldDefinition = {
  id: string;
  group_id: string | null;
  module: FieldModule;
  field_key: string;
  source: FieldSource;
  storage: FieldStorage;
  column_name: string | null;
  label: string;
  merge_tag: string | null;
  field_type: FieldType;
  options: FieldOptions;
  is_enabled: boolean;
  is_required: boolean;
  is_deletable: boolean;
  position: number;
  created_at?: string;
  updated_at?: string;
};

export type FieldGroup = {
  id: string;
  module: FieldModule;
  name: string;
  position: number;
  /**
   * The single authoritative switch for repeatable groups.
   * `true` means the group describes the shape of **one instance** and the record
   * holds 0..n of them in `field_group_entries` — there is no third `storage`
   * value on `field_definitions`, so nothing else needs consulting.
   */
  is_repeatable: boolean;
  /** Singular noun for one instance (`Location`). NULL on non-repeatable groups. */
  item_label: string | null;
  /** NULL = unlimited. Nothing enforces it server-side yet. */
  max_entries: number | null;
  created_at?: string;
  updated_at?: string;
};

/**
 * Best-effort singular of a group name — `Locations` → `Location`,
 * `Companies` → `Company`, `Addresses` → `Address`.
 *
 * Only ever a **default** for `item_label`, never a substitute for it: the user
 * can overwrite the suggestion, because English plurals don't reduce to a rule
 * and the label is user-visible on every card ("Location 2") and button
 * ("Add Location"). Casing and any interior spacing are preserved.
 */
export const singularise = (name: string): string => {
  const trimmed = name.trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();

  // Boxes → Box · Buses → Bus · Churches → Church · Addresses → Address
  if (/(?:s|x|z|ch|sh)es$/.test(lower)) return trimmed.slice(0, -2);
  // Companies → Company · Flies → Fly. The length guard is what keeps the short
  // `-ie` plurals out of it: Ties/Pies/Lies are four letters and fall through to
  // the plain `-s` rule below, which gets them right.
  if (lower.length > 4 && /[^aeiou]ies$/.test(lower))
    return `${trimmed.slice(0, -3)}y`;
  // Already singular despite the trailing s — Address, Status, Analysis.
  if (/(?:ss|us|is)$/.test(lower)) return trimmed;
  if (/s$/.test(lower)) return trimmed.slice(0, -1);
  return trimmed;
};

/** `item_label` is `text(60)`. */
export const ITEM_LABEL_MAX_LENGTH = 60;

/** Tab order matches the screen being replaced — Accounts | Contacts | Deals. */
export const FIELD_MODULES: ReadonlyArray<{
  value: FieldModule;
  label: string;
  /** Singular noun used in empty states and dialog copy. */
  noun: string;
}> = [
  { value: "account", label: "Accounts", noun: "account" },
  { value: "contact", label: "Contacts", noun: "contact" },
  { value: "deal", label: "Deals", noun: "deal" },
];

export const FIELD_TYPES: ReadonlyArray<{ value: FieldType; label: string }> = [
  { value: "text", label: "Text input" },
  { value: "textarea", label: "Text area" },
  { value: "number", label: "Number" },
  { value: "money", label: "Money" },
  { value: "date", label: "Date" },
  { value: "datetime", label: "Date & time" },
  { value: "dropdown", label: "Dropdown" },
  { value: "listbox", label: "List box" },
  { value: "radio", label: "Radio buttons" },
  { value: "checkbox", label: "Checkbox" },
  { value: "hidden", label: "Hidden field" },
];

/** Types whose `options.choices` the user maintains. */
export const CHOICE_FIELD_TYPES: ReadonlyArray<FieldType> = [
  "dropdown",
  "listbox",
  "radio",
];

export const isChoiceType = (type: FieldType) =>
  CHOICE_FIELD_TYPES.includes(type);

const FIELD_TYPE_LABELS = new Map(FIELD_TYPES.map((t) => [t.value, t.label]));

export const fieldTypeLabel = (type: FieldType | string) =>
  FIELD_TYPE_LABELS.get(type as FieldType) ?? type;

export const moduleLabel = (module: FieldModule) =>
  FIELD_MODULES.find((m) => m.value === module)?.label ?? module;

export const moduleNoun = (module: FieldModule) =>
  FIELD_MODULES.find((m) => m.value === module)?.noun ?? module;

export const isFieldModule = (value: string | null): value is FieldModule =>
  value === "account" || value === "contact" || value === "deal";

/**
 * Container id for fields with `group_id = NULL`. Never sent to the server —
 * it is translated back to `null` before any write.
 */
export const UNGROUPED = "__ungrouped__";

export const containerToGroupId = (containerId: string): string | null =>
  containerId === UNGROUPED ? null : containerId;

/**
 * snake_case of the label — mirrors the backend seed:
 * `Location 1 City` → `location_1_city`, `R & D Budget` → `r_and_d_budget`,
 * `If Yes, How Many?` → `if_yes_how_many`, `BirthDate` → `birth_date`.
 */
export const toFieldKey = (label: string): string =>
  label
    .replace(/&/g, " and ")
    // split camelCase / PascalCase before lowercasing, so `BirthDate` doesn't
    // collapse to `birthdate`
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

/** `%UPPER_SNAKE%` of the field key. */
export const toMergeTag = (fieldKey: string): string =>
  fieldKey ? `%${fieldKey.toUpperCase()}%` : "";

export const getChoices = (options: FieldOptions): string[] =>
  Array.isArray(options?.choices)
    ? options.choices.filter((c): c is string => typeof c === "string")
    : [];

/** A system field is a real column — its shape is not an admin's to change. */
export const isSystemField = (field: FieldDefinition) =>
  field.source === "system";

/**
 * Delete is gated on the backend flag, not on `source`, so a future system
 * field that is genuinely removable still works.
 */
export const canDeleteField = (field: FieldDefinition) =>
  field.is_deletable && field.source === "custom";

export const SYSTEM_DELETE_REASON =
  "System fields map to a real column on the record and can't be deleted. You can rename, hide, require or reorder them.";

/**
 * The one sentence behind all four repeatable/system guards.
 *
 * A system field *is* a real column — there is exactly one per record, so there
 * is nothing for it to repeat. Letting one into a repeatable group would mean
 * writing its value into `field_group_entry_values` where nothing reads it: the
 * record keeps showing the column, the entries silently hold a second, divergent
 * copy, and no error is ever raised. Hence: blocked in the group dialog, the
 * field dialog's group picker, drag-and-drop, and the write path itself.
 */
export const SYSTEM_REPEATABLE_REASON =
  "A system field maps to one real column on the record, so there's only ever one of it — it can't live in a group that holds multiple entries.";
