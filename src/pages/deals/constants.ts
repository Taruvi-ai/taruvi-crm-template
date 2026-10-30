import type { CrudSort } from "@refinedev/core";
import { taruviTokens } from "../../theme/themeOptions";
import type { DealOutcome } from "./types";

/** Refine resource names — logical, unprefixed. */
export const DEALS_RESOURCE = "deals";
export const PIPELINES_RESOURCE = "pipelines";
export const PIPELINE_STAGES_RESOURCE = "pipeline_stages";
export const DEAL_CONTACTS_RESOURCE = "deal_contacts";
export const DEAL_ROLES_RESOURCE = "deal_roles";
export const CONTACTS_RESOURCE = "contacts";
export const ACCOUNTS_RESOURCE = "accounts";
export const ACTIVITIES_RESOURCE = "activities";
export const FIELD_GROUPS_RESOURCE = "field_groups";
export const FIELD_DEFINITIONS_RESOURCE = "field_definitions";

export const EM_DASH = "—";

/**
 * The three deal outcomes, for the board's Status filter and for status chip
 * colours. Status *names* are user data in `deal_statuses`; the filter works on
 * the outcome so it keeps meaning the same thing whatever the statuses are
 * called (`docs/spec.md` §G.2).
 */
export const DEAL_OUTCOME_OPTIONS: Array<{
  value: DealOutcome;
  label: string;
  chipColor: "info" | "success" | "error";
}> = [
  { value: "open", label: "Open", chipColor: "info" },
  { value: "won", label: "Won", chipColor: "success" },
  { value: "lost", label: "Lost", chipColor: "error" },
];

export const isDealOutcome = (value: unknown): value is DealOutcome =>
  DEAL_OUTCOME_OPTIONS.some((option) => option.value === value);

export const dealOutcomeLabel = (outcome: string | null | undefined): string =>
  DEAL_OUTCOME_OPTIONS.find((option) => option.value === outcome)?.label ??
  EM_DASH;

/** `default` for a deal with no status (its status row was deleted). */
export const dealOutcomeChipColor = (
  outcome: string | null | undefined,
): "info" | "success" | "error" | "default" =>
  DEAL_OUTCOME_OPTIONS.find((option) => option.value === outcome)?.chipColor ??
  "default";

/**
 * Never matches a row. A Status filter whose outcome has no statuses (an admin
 * deleted every "lost" status) must return nothing, not everything — and an
 * empty `in` list isn't something to hand the provider.
 */
export const NO_MATCH_ID = "00000000-0000-0000-0000-000000000000";

/**
 * Stage colour presets. Users can type any hex, but the picker offers design
 * system tones so a board built with the defaults stays coherent.
 */
export const STAGE_COLOR_PRESETS: Array<{ label: string; value: string }> = [
  { label: "Blue", value: taruviTokens.status.inProgress },
  { label: "Sky", value: taruviTokens.status.open },
  { label: "Teal", value: taruviTokens.status.todo },
  { label: "Green", value: taruviTokens.status.completeChip },
  { label: "Orange", value: taruviTokens.status.review },
  { label: "Purple", value: taruviTokens.status.onHold },
  { label: "Magenta", value: taruviTokens.status.delayed },
  { label: "Grey", value: taruviTokens.neutral[500] },
];

export const DEFAULT_STAGE_COLOR: string = taruviTokens.status.inProgress;

/** Column ordering — `position ASC`, integer on every table. */
export const POSITION_SORTERS: CrudSort[] = [{ field: "position", order: "asc" }];

/** Newest-touched first — deals carry no manual ordering column. */
export const DEAL_SORTERS: CrudSort[] = [{ field: "updated_at", order: "desc" }];

export const DUE_AT_SORTERS: CrudSort[] = [{ field: "due_at", order: "asc" }];

/** How many cards a column loads at a time before "Load more". */
export const COLUMN_PAGE_SIZE = 15;

/** Config tables are small and bounded; one page covers them. */
export const LOOKUP_PAGE_SIZE = 200;

/** URL search-param keys — board state lives in the URL, not React state. */
export const PARAM = {
  view: "view",
  pipeline: "pipeline",
  owner: "owner",
  status: "status",
  search: "q",
} as const;

/** Sentinel for "deals with no pipeline" in the pipeline switcher. */
export const NO_PIPELINE = "none";

/** Routes — must match the `resources` entry the coordinator registers. */
export const DEALS_LIST_PATH = "/deals";
export const DEAL_CREATE_PATH = "/deals/create";
export const dealShowPath = (id: string): string => `/deals/show/${id}`;
export const dealEditPath = (id: string): string => `/deals/edit/${id}`;
