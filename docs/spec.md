# CRM Template — Spec

The single source of truth for this CRM template: what it contains, how the data
is modelled, who can do what, and the conventions the code relies on. The backend
itself is provisioned from [`backend/`](../backend/README.md); code comments cite
the section labels below (§A, §E.1 …).

## 1. Scope

A single-tenant CRM on Taruvi + Refine v5 + MUI:

| Area | What it does |
|---|---|
| Dashboard | Contact / account / open-deal counts, won-lost split, deals by stage, recent contacts and tasks |
| Contacts | List, search, create/edit, inline edit, tags, list subscriptions, tasks, linked deals |
| Accounts | Companies, with related contacts, deals and tasks |
| Deals | Kanban board per pipeline (drag or move between stages), list view, primary contact, extra contacts with roles |
| Tasks | Tasks, calls, notes and meetings, linked to a contact, account or deal; "My tasks" |
| Lists | Subscription lists (email / SMS) and their members |
| Segments | Saved, live filters over contacts, including related deal/account conditions |
| Tags | Labels on contacts |
| Admin | Fields (system + custom fields, field groups, repeatable groups), Team, Pick lists |

There is no multitenancy: one Taruvi app = one CRM.

## §A. Roles

| Shown in app | Taruvi role name | Slug | Access |
|---|---|---|---|
| Admin | `admin` | `<app-slug>-admin` | Everything: all records and all configuration |
| User | `member` | `<app-slug>-member` | Full create/read/update/delete on **records**; read-only on **configuration** |

- **Records:** accounts, contacts, deals, segments, activities, list_subscriptions,
  contact_tags, deal_contacts, field_group_entries, field_group_entry_values.
- **Configuration:** field_definitions, field_groups, pipelines, pipeline_stages,
  tags, lists, team_members, deal_statuses, industries, lead_sources,
  account_types, deal_roles.
- **Never name a Taruvi role `user`.** The data API refuses every table read for a
  role with that name, even under an allow-all policy. That is why the "User"
  role is called `member` in Taruvi.
- Policies are Cerbos resource policies `datatable:<table>` (see
  `backend/policies/`). The frontend maps role slugs to capabilities in
  `src/contexts/app-role` (navigation shaping only — the policies are what
  enforce access).
- Test roles with a **non-staff** login: Taruvi staff accounts bypass
  authorization entirely.

## §E. Data model

All tables live in one Taruvi app; physical names are `<app-slug>_<table>`.
Every table has `id` (uuid), and `created_at` / `updated_at` with a database
default of `now()` (the app sets `updated_at` on every update — there is no
update trigger).

### §E.1 Team members (record owners)

`team_members` — first_name, last_name, email (unique), phone, job_title,
is_active. Every `owner_id` (accounts, contacts, deals, activities, segments)
references this table, **not** the platform user table, so the template carries
no dependency on how users sign in.

- The signed-in user is matched to a team member **by email** (case-insensitive;
  emails are stored lower-cased). That drives "My tasks", the default task
  assignee and similar "me" logic. A login with no matching team member sees a
  "you're not set up as a team member" state instead of everyone's data.
- Inactive members stay on the records they own but drop out of pickers.
- Admins manage them under **Admin → Team**.

### §E.2 Pick lists

User-managed value lists, edited under **Admin → Pick lists**. Each has
name (unique), position, is_active:

| Table | Used by | Starter values |
|---|---|---|
| `deal_statuses` (+ `outcome`: open / won / lost) | `deals.status_id` | Open, Won, Lost |
| `industries` | `accounts.industry_id` | Technology, Finance, Healthcare, Retail, Manufacturing, Education, Real Estate, Other |
| `lead_sources` | `contacts.lead_source_id`, `deals.lead_source_id` | Website, Referral, Email campaign, Social media, Event, Cold outreach, Other |
| `account_types` | `accounts.account_type_id` | Prospect, Customer, Partner, Vendor, Other |
| `deal_roles` | `deal_contacts.role_id` | Decision Maker, Influencer, Champion, Technical Contact, Billing Contact, Other |

- **Deal logic keys off `outcome`, never the status name**, so statuses can be
  renamed or added ("Won – paid") without breaking the dashboard, board or filters.
  The last active `open` status cannot be removed.
- Deactivated values stay on existing records but drop out of pickers; deleting a
  value leaves referencing records empty (FKs are `ON DELETE SET NULL`).

### §E.3 Core tables

| Table | Key fields | References |
|---|---|---|
| `accounts` | name, phone, website, address, industry_id, account_type_id, owner_id, custom_fields | industries, account_types, team_members |
| `contacts` | first_name, last_name, email (unique, lower-cased), phone, email_status, score, account_id, lead_source_id, owner_id, custom_fields | accounts, lead_sources, team_members |
| `deals` | title, amount, status_id, pipeline_id, stage_id, account_id, primary_contact_id, lead_source_id, owner_id, custom_fields | deal_statuses, pipelines, pipeline_stages, accounts, contacts, lead_sources, team_members |
| `deal_contacts` | deal_id, contact_id, role_id | deals, contacts, deal_roles — extra people on a deal (one row per contact per deal) |
| `pipelines` / `pipeline_stages` | name, position; stage: color, win_probability, is_won, is_lost | stages → pipelines. Starter: "Sales pipeline" (Lead → Qualified → Proposal → Negotiation → Closed) |
| `activities` | record_type (contact/account/deal), record_id, type (task/call/note/meeting/email/sms), subject, body, due_at, completed_at, owner_id | team_members. `record_id` is **polymorphic, no FK** |
| `tags` / `contact_tags` | tag name (unique); contact ↔ tag | contacts, tags |
| `lists` / `list_subscriptions` | list name (unique), channels; subscription status, source | lists, contacts |
| `segments` | name, module, filter_criteria, exclusion_criteria, owner_id | team_members |

`custom_fields` is a JSON object keyed by `field_definitions.field_key` (no
default — the app treats `null` as `{}`).

### §E.4 Fields and field groups

`field_definitions` drives every create/edit form and detail page: one row per
field per module (contact / account / deal). `source = system` rows map to real
columns (`storage = column`, `column_name`); `source = custom` rows store values
in `custom_fields` (`storage = jsonb`). `field_groups` bucket fields into
collapsible sections; a group can be **repeatable** (`is_repeatable`,
`item_label`, `max_entries`), in which case each instance is a
`field_group_entries` row and each value a `field_group_entry_values` row —
queryable by segments. Admins manage all of this under **Admin → Fields**.
The template ships 23 system field definitions in three "General Details" groups.

## §G. Frontend conventions

### §G.1 Configuration

`.env` (see `.env.example`): `TARUVI_SITE_URL`, `TARUVI_API_KEY`,
`TARUVI_APP_SLUG`, `TARUVI_APP_TITLE`. The app slug also determines the role
slugs the app recognises (§A).

### §G.2 Rules the code relies on

- Shared hooks: `src/hooks/useTeamMembers.ts` (directory, current team member),
  `src/hooks/useLookup.ts` (pick lists, deal-status outcome helpers).
- Owner pickers and labels use team members (§E.1); "me" = current team member.
- Deal status: display the name, branch on `outcomeOf(status_id)`; server-side
  filters use `status_id in idsForOutcome(...)`; new deals default to the first
  active `open` status.
- **Deletes cascade activities in the data provider.** Because
  `activities.record_id` has no FK, `src/providers/refineProviders.ts` deletes a
  contact's / account's / deal's activities after the record is deleted.
- **Taruvi errors put the useful text in `detail`**, not `message` (a unique
  violation arrives as `409` + "Data integrity error"). Duplicate detectors check
  the status or `detail`.
- After a successful save, clear the unsaved-changes guard with
  `flushSync(() => setWarnWhen(false))` before navigating, or the guard dialog
  pops over a saved form.
- Emails are trimmed and lower-cased before saving (unique indexes are
  case-sensitive).

## §H. Provisioning a new backend

See [`backend/README.md`](../backend/README.md): substitute the app slug and
policy scope, push `backend/schema/datapackage.json` (tables in dependency
order), create the `admin` and `member` roles, push `backend/policies/*.json`,
load `backend/seed/*.json`, then assign roles to users in the Taruvi console and
add each user as a team member (Admin → Team) with their login email.
