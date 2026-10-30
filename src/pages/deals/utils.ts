import { EM_DASH } from "./constants";
import { parseServerDate } from "../../utils/datetime";
import { formatNumberValue } from "../../utils/fieldValues";
import type {
  Contact,
  Deal,
  DealOutcome,
  FieldDefinition,
  PipelineStage,
} from "./types";

/* ------------------------------------------------------------ stage outcome */

/**
 * The deal outcome a stage implies.
 *
 * `pipeline_stages.is_won` / `is_lost` are what the stage dialog's "Deals here
 * count as won / lost" checkboxes write. They used to be write-only — nothing
 * read them — so a deal sitting in a stage marked *won* still reported as
 * open, and every won/lost total in the app read zero while the deal value stayed
 * in open pipeline.
 *
 * `won` beats `lost` when a stage somehow carries both. The stage dialog already
 * makes the checkboxes mutually exclusive, so this is unreachable from the UI —
 * but the columns are two independent booleans at the database level, and a
 * stated precedence beats a silent coin-flip if a row ever arrives that way.
 */
export const outcomeForStage = (
  stage: PipelineStage | null | undefined,
): DealOutcome => {
  if (!stage) return "open";
  if (stage.is_won) return "won";
  if (stage.is_lost) return "lost";
  return "open";
};

/**
 * The `status_id` a deal should carry to have `outcome`.
 *
 * A status that already has the right outcome is kept — someone who picked
 * "Won – paid" doesn't get bumped back to plain "Won" by a stage move. Otherwise
 * it is the first active status with that outcome (§G.2). If there is none (no
 * statuses loaded, or an admin removed every status of that outcome) the
 * current one stays rather than being blanked.
 */
export const statusIdForOutcome = (
  currentId: string | null | undefined,
  outcome: DealOutcome,
  statuses: {
    outcomeOf: (id?: string | null) => DealOutcome | undefined;
    firstActiveIdFor: (outcome: DealOutcome) => string | undefined;
  },
): string | null => {
  const current = currentId || null;
  if (current && statuses.outcomeOf(current) === outcome) return current;
  return statuses.firstActiveIdFor(outcome) ?? current;
};

/* ------------------------------------------------------------------ numbers */

export const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const moneyWhole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const moneyPrecise = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const plainNumber = new Intl.NumberFormat("en-US");

/**
 * `$5,000` on the board (dense), `$5,000.00` on the record (exact).
 * `deals.amount` is numeric default 0, so 0 formats as `$0` rather than a dash.
 */
export const formatMoney = (
  value: unknown,
  { precise = false }: { precise?: boolean } = {},
): string => {
  const amount = toNumber(value);
  if (amount === null) return EM_DASH;
  return precise ? moneyPrecise.format(amount) : moneyWhole.format(amount);
};

export const formatNumber = (value: unknown): string => {
  const parsed = toNumber(value);
  return parsed === null ? EM_DASH : plainNumber.format(parsed);
};

/* -------------------------------------------------------------------- dates */

/**
 * Server timestamps arrive with no zone designator and are UTC; date-only
 * strings (`2026-03-09`) stay plain calendar dates so a contract start date never
 * drifts by a day. Both rules live in `src/utils/datetime.ts`.
 */
export const parseDate = (value: unknown): Date | null => parseServerDate(value);

const longDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
});

const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const dateTime = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** `MMM DD, YYYY` — one date format across the module (UI_Guidelines §4.7). */
export const formatDate = (value: unknown): string => {
  const parsed = parseDate(value);
  return parsed ? longDate.format(parsed) : EM_DASH;
};

export const formatDateTime = (value: unknown): string => {
  const parsed = parseDate(value);
  return parsed ? dateTime.format(parsed) : EM_DASH;
};

export const formatShortDate = (value: unknown): string => {
  const parsed = parseDate(value);
  return parsed ? shortDate.format(parsed) : EM_DASH;
};

/** Value for `<input type="date">` — local calendar day, not UTC. */
export const toDateInputValue = (value: unknown): string => {
  const parsed = parseDate(value);
  if (!parsed) return "";
  const month = `${parsed.getMonth() + 1}`.padStart(2, "0");
  const day = `${parsed.getDate()}`.padStart(2, "0");
  return `${parsed.getFullYear()}-${month}-${day}`;
};

/** Value for `<input type="datetime-local">`. */
export const toDateTimeInputValue = (value: unknown): string => {
  const parsed = parseDate(value);
  if (!parsed) return "";
  const hours = `${parsed.getHours()}`.padStart(2, "0");
  const minutes = `${parsed.getMinutes()}`.padStart(2, "0");
  return `${toDateInputValue(parsed)}T${hours}:${minutes}`;
};

/* --------------------------------------------------------------- task badge */

export type TaskUrgency = "overdue" | "today" | "soon" | "later" | "none";

export type TaskDueState = {
  urgency: TaskUrgency;
  /** Always carries text — colour never conveys urgency on its own (§3). */
  label: string;
  /** Long-form description for the card's accessible name. */
  description: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (input: Date): number => {
  const copy = new Date(input.getFullYear(), input.getMonth(), input.getDate());
  return copy.getTime();
};

/**
 * The card's task badge. `dueAt` is the earliest due date among the deal's open
 * tasks (`activities` where `record_type='deal'`, `type='task'`).
 */
export const describeTaskDue = (
  dueAt: string | null | undefined,
  hasOpenTask: boolean,
  now: number,
): TaskDueState => {
  if (!hasOpenTask) {
    return {
      urgency: "none",
      label: "No task",
      description: "No open task",
    };
  }

  const due = parseDate(dueAt);
  if (!due) {
    return {
      urgency: "later",
      label: "Task, no due date",
      description: "Has an open task with no due date",
    };
  }

  const today = startOfDay(new Date(now));
  const dueDay = startOfDay(due);
  const days = Math.round((dueDay - today) / DAY_MS);
  const readable = formatShortDate(due);

  if (days < 0) {
    const magnitude = Math.abs(days);
    return {
      urgency: "overdue",
      label: `Overdue ${readable}`,
      description: `Task overdue by ${magnitude} day${magnitude === 1 ? "" : "s"}, due ${formatDate(due)}`,
    };
  }
  if (days === 0) {
    return {
      urgency: "today",
      label: "Due today",
      description: `Task due today, ${formatDate(due)}`,
    };
  }
  if (days <= 7) {
    return {
      urgency: "soon",
      label: `Due ${readable}`,
      description: `Task due in ${days} day${days === 1 ? "" : "s"}, ${formatDate(due)}`,
    };
  }
  return {
    urgency: "later",
    label: `Due ${readable}`,
    description: `Task due ${formatDate(due)}`,
  };
};

/* ------------------------------------------------------------------- people */

export const contactName = (contact: Contact | undefined): string => {
  if (!contact) return EM_DASH;
  const full = [contact.first_name, contact.last_name]
    .filter((part) => Boolean(part && part.trim()))
    .join(" ")
    .trim();
  return full || contact.email || EM_DASH;
};

export const initialsOf = (name: string): string => {
  const parts = name
    .split(/\s+/)
    .filter((part) => part && part !== EM_DASH)
    .slice(0, 2);
  if (parts.length === 0) return "?";
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
};

/* ------------------------------------------------------- field definitions */

/**
 * `field_definitions.options` is seeded as `{ "choices": [...] }`. Tolerate the
 * other shapes an admin UI might write rather than silently rendering an empty
 * dropdown.
 */
export const fieldChoices = (definition: FieldDefinition): string[] => {
  const read = (input: unknown): string[] => {
    if (!input) return [];
    if (typeof input === "string") {
      const trimmed = input.trim();
      if (!trimmed || trimmed === "null") return [];
      try {
        return read(JSON.parse(trimmed));
      } catch {
        return [];
      }
    }
    if (Array.isArray(input)) {
      return input
        .map((entry) => {
          if (entry === null || entry === undefined) return "";
          if (typeof entry === "object") {
            const record = entry as Record<string, unknown>;
            const value = record.value ?? record.label ?? record.name;
            return value === undefined || value === null ? "" : String(value);
          }
          return String(entry);
        })
        .filter(Boolean);
    }
    if (typeof input === "object") {
      const record = input as Record<string, unknown>;
      const nested = record.choices ?? record.options ?? record.values;
      return nested ? read(nested) : [];
    }
    return [];
  };

  return read(definition.options);
};

/**
 * Reads a field's raw value off a deal.
 *
 * `source=system` + `storage=column` → the real column named in `column_name`.
 * `source=custom` + `storage=jsonb`  → `deals.custom_fields[field_key]`.
 */
export const readFieldValue = (
  deal: Deal | undefined,
  definition: FieldDefinition,
): unknown => {
  if (!deal) return undefined;
  if (definition.storage === "column") {
    if (!definition.column_name) return undefined;
    return (deal as unknown as Record<string, unknown>)[definition.column_name];
  }
  return (deal.custom_fields ?? {})[definition.field_key];
};

/** The form's state key for a field — column-backed and custom keys can collide. */
export const keyOf = (definition: FieldDefinition): string =>
  definition.storage === "column" && definition.column_name
    ? `col:${definition.column_name}`
    : `cf:${definition.field_key}`;

/** DOM id of a field's control, so a failed submit can focus the first invalid one. */
export const inputIdOf = (definition: FieldDefinition): string =>
  `deal-field-${keyOf(definition).replace(":", "-")}`;

/** The FK columns whose stored value is an id but whose display is a name. */
export const RELATION_COLUMNS = new Set([
  "pipeline_id",
  "stage_id",
  "account_id",
  "primary_contact_id",
  "owner_id",
  "status_id",
  "lead_source_id",
]);

export const isRelationField = (definition: FieldDefinition): boolean =>
  definition.storage === "column" &&
  !!definition.column_name &&
  RELATION_COLUMNS.has(definition.column_name);

/** Human-readable value for a field, given resolvers for the FK columns. */
export const formatFieldValue = (
  definition: FieldDefinition,
  value: unknown,
  resolveRelation?: (columnName: string, id: string) => string,
): string => {
  if (isRelationField(definition)) {
    if (!value) return EM_DASH;
    return resolveRelation?.(definition.column_name as string, String(value)) ?? EM_DASH;
  }

  if (definition.field_type === "checkbox") {
    if (value === null || value === undefined || value === "") return EM_DASH;
    const truthy =
      value === true || value === "true" || value === 1 || value === "1";
    return truthy ? "Yes" : "No";
  }

  if (value === null || value === undefined || value === "") return EM_DASH;

  switch (definition.field_type) {
    case "money":
      return formatMoney(value, { precise: true });
    // Grouped, except a year — `2018`, not `2,018`. See `isYearField`.
    case "number":
      return formatNumberValue(value, definition.field_key);
    case "date":
      return formatDate(value);
    case "datetime":
      return formatDateTime(value);
    case "listbox":
      return Array.isArray(value) ? value.join(", ") : String(value);
    default:
      return String(value);
  }
};

/* ------------------------------------------------------------------- misc */

export const uniqueIds = (
  values: Array<string | null | undefined>,
): string[] => {
  const seen = new Set<string>();
  values.forEach((value) => {
    if (value) seen.add(value);
  });
  return [...seen];
};

/**
 * Readable label colour for a filled swatch of `hex`.
 *
 * The reference board puts white labels on saturated stage bands, and copying
 * that literally breaks the moment someone picks a light stage colour — the
 * reference itself has a yellow stage with a white label at roughly 1.5:1. Stage
 * colours are free-form user config, so the foreground is computed from
 * relative luminance (WCAG 2.x) instead of assumed.
 */
export const readableOn = (hex: string): string => {
  const value = hex.replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((char) => char + char)
          .join("")
      : value.slice(0, 6);

  const channel = (offset: number) => {
    const srgb = parseInt(full.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };

  const luminance =
    0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);

  // Contrast against white vs against near-black; pick the better of the two.
  const onWhite = 1.05 / (luminance + 0.05);
  const onInk = (luminance + 0.05) / 0.05;

  return onWhite >= onInk ? "#FFFFFF" : "#1F2129";
};

/**
 * A hex colour is user-supplied config; fall back rather than handing an
 * invalid value to `alpha()`, which throws.
 */
export const safeHex = (value: string | null | undefined, fallback: string): string => {
  if (!value) return fallback;
  const trimmed = value.trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)
    ? trimmed
    : fallback;
};
