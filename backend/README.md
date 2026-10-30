# Backend provisioning (CRM template)

Everything needed to stand up this CRM's backend on a fresh, empty Taruvi app,
via the Taruvi MCP tools. These files are the source of truth for the schema,
access policies and starter data (see `docs/spec.md`).

| Path | Contents |
|---|---|
| `schema/datapackage.json` | Frictionless datapackage, all 22 tables, resources already in FK dependency order |
| `policies/<table>.json` | One flat `manage_policies(create_update)` payload per table |
| `seed/<table>.json` | Seed rows with their original ids (no timestamps) |

## Placeholders

- `{{APP_SLUG}}` — the target app slug (e.g. `crmtemplate`). Appears in FK
  `reference.resource` (`{{APP_SLUG}}_<table>`, the physical name) and in
  policy role names (`{{APP_SLUG}}-admin`, `{{APP_SLUG}}-member`).
- `{{POLICY_SCOPE}}` — the app's Cerbos scope, usually `<site>_<app_slug>`
  (e.g. `templates_crmtemplate`). Read it off the default policy the platform
  auto-creates when the first table is created:
  `manage_policies(action="get", name_regexp="<first table>")`.

## Steps

1. **Substitute** `{{APP_SLUG}}` everywhere in `schema/` and `policies/`.
2. **Roles** — `manage_roles(action="create")` for `admin` and `member`
   (descriptions: see `docs/spec.md` §A). Expect slugs
   `<slug>-admin` / `<slug>-member`. The platform auto-creates role policies
   `role.admin` / `role.member` — leave them alone.
3. **Schema** — push the first resource alone and confirm its
   `physical_table_name` is `<slug>_<table>` (that is the FK prefix). Then push
   the rest in the file's order (one call or a few batches; a batch may only
   reference tables that already exist or appear earlier in the same call).
   Order used: lookups/team_members/field_groups/pipelines/tags/lists/deal_roles
   → pipeline_stages, field_definitions, accounts, activities, segments, contacts
   → deals, contact_tags, list_subscriptions, deal_contacts,
   field_group_entries, field_group_entry_values.
4. **Policies** — substitute `{{POLICY_SCOPE}}` and send each file to
   `manage_policies(action="create_update", policy_data=<file>)`. This replaces
   the auto-created default policy (read-only for `*`).
5. **Seeds** — `datatable_data(action="upsert")` per file, parents first:
   field_groups, pipelines, deal_statuses, industries, lead_sources,
   account_types, deal_roles, then pipeline_stages and field_definitions.
   Keep batches at **50 rows or fewer** (larger batches 403 with a misleading
   permission error).
6. **Verify** — query every table; insert a `team_members` row without
   timestamps and check `created_at`/`updated_at` are filled (then delete it);
   insert a `contact_tags` row with random ids and check it is rejected.
7. **Users** — assign `admin` / `member` in the Taruvi console. Each person who
   should appear as an owner also needs a `team_members` row with their login
   email (the app matches "me" by email).

## Rules that bite (do not skip)

1. **Never create a role named `user`.** The data API 403s every table read for
   a principal holding it. The "User" role in the UI is `member`.
2. **Column defaults only apply when the column is created.** `created_at` and
   `updated_at` are `{"type": "datetime", "default": "now()"}` in the datapackage
   and must be in the **first** push that creates the table — adding a default
   to an existing column is accepted but silently ignored physically. Never use
   `{}` / `[]` as a default (it breaks every query on the table);
   `custom_fields`, `filter_criteria`, `exclusion_criteria`, `address` have no
   default.
3. **FK `reference.resource` uses the PHYSICAL name** with the app prefix
   (`<slug>_<table>`). No CRM table references `auth_user`; owners reference
   `team_members`.

Also: `create_update_schema` drops fields missing from the payload — always
send a table's full field list on re-push. Do not include `search_vector`, any
`x-auto-generated` index, or `reverseRelationships` /
`manyToManyRelationships`; the platform derives those. "App not found" /
"Table not found" errors from the MCP are transient — retry.
