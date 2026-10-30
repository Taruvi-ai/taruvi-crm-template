/**
 * Row shapes the dashboard reads.
 *
 * Declared as `type` (not `interface`) on purpose: Refine's `BaseRecord` carries
 * an index signature, and only type aliases get an implicit one.
 */

/**
 * Deals carry `status_id` → `deal_statuses`; the dashboard reports by each
 * status's `outcome`, never by its (user-editable) name.
 */
export type { DealOutcome } from "../../hooks/useLookup";

export type ActivityType = "call" | "note" | "task" | "email" | "sms" | "meeting";

export type Pipeline = {
  id: string;
  name: string;
  position: number | null;
};

export type PipelineStage = {
  id: string;
  pipeline_id: string;
  name: string;
  position: number | null;
  /** hex string — the stage's visual cue on the board and here. */
  color: string | null;
  is_won: boolean | null;
  is_lost: boolean | null;
};

export type DashboardContact = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  created_at?: string;
};

export type DashboardActivity = {
  id: string;
  record_type: "account" | "contact" | "deal";
  record_id: string;
  type: ActivityType;
  subject: string | null;
  created_at?: string;
};

/** One aggregate row from a `groupBy` query. */
export type AggregateRow = Record<string, unknown>;

/** Per-stage rollup assembled from two independent aggregate queries. */
export type StageRollup = {
  stage: PipelineStage;
  count: number;
  /** `null` when the sum aggregate failed — never show a wrong total. */
  amount: number | null;
};
