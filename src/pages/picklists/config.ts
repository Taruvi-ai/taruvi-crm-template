import type { DealOutcome, LookupResource } from "../../hooks/useLookup";

/** A column that stores this pick list's id (FK `ON DELETE SET NULL`, §E.3). */
export type LookupReference = {
  resource: string;
  field: string;
  singular: string;
  plural: string;
};

export type LookupConfig = {
  resource: LookupResource;
  /** Tab label, and how the list is named in copy ("in Industries"). */
  label: string;
  /** Lower-case singular noun for one value ("industry"). */
  noun: string;
  /** Lower-case plural noun ("industries"). */
  pluralNoun: string;
  /** One line on what the list drives, shown above the rows. */
  description: string;
  references: LookupReference[];
  /** Deal statuses carry an `outcome` the app keys off (§E.2). */
  hasOutcome: boolean;
};

export const LOOKUPS: LookupConfig[] = [
  {
    resource: "deal_statuses",
    label: "Deal statuses",
    noun: "deal status",
    pluralNoun: "deal statuses",
    description:
      "Statuses a deal can be in. The outcome decides how a status counts on the dashboard, board and filters — names are free to change.",
    references: [{ resource: "deals", field: "status_id", singular: "deal", plural: "deals" }],
    hasOutcome: true,
  },
  {
    resource: "industries",
    label: "Industries",
    noun: "industry",
    pluralNoun: "industries",
    description: "Industries offered when editing an account.",
    references: [
      { resource: "accounts", field: "industry_id", singular: "account", plural: "accounts" },
    ],
    hasOutcome: false,
  },
  {
    resource: "lead_sources",
    label: "Lead sources",
    noun: "lead source",
    pluralNoun: "lead sources",
    description: "Where a contact or deal came from.",
    references: [
      { resource: "contacts", field: "lead_source_id", singular: "contact", plural: "contacts" },
      { resource: "deals", field: "lead_source_id", singular: "deal", plural: "deals" },
    ],
    hasOutcome: false,
  },
  {
    resource: "account_types",
    label: "Account types",
    noun: "account type",
    pluralNoun: "account types",
    description: "Types offered when editing an account.",
    references: [
      { resource: "accounts", field: "account_type_id", singular: "account", plural: "accounts" },
    ],
    hasOutcome: false,
  },
  {
    resource: "deal_roles",
    label: "Deal roles",
    noun: "deal role",
    pluralNoun: "deal roles",
    description:
      "Roles a contact can hold on a deal — e.g. decision maker or champion — chosen when adding people to a deal.",
    references: [
      {
        resource: "deal_contacts",
        field: "role_id",
        singular: "deal contact",
        plural: "deal contacts",
      },
    ],
    hasOutcome: false,
  },
];

export const DEFAULT_LOOKUP: LookupResource = "deal_statuses";

export const isLookupResource = (value: string | null): value is LookupResource =>
  LOOKUPS.some((lookup) => lookup.resource === value);

export const OUTCOME_OPTIONS: { value: DealOutcome; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" },
];

export const outcomeLabel = (outcome?: DealOutcome | null) =>
  OUTCOME_OPTIONS.find((option) => option.value === outcome)?.label ?? "Open";
