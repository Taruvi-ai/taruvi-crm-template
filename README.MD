# CRM Template (Taruvi + Refine v5)

A ready-to-use, single-tenant CRM — contacts, accounts, deals with kanban
pipelines, tasks, lists, segments, tags, custom fields, team members and
user-managed pick lists — built on the Taruvi Refine starter below.

- **What it is and how the data is modelled:** [`docs/spec.md`](docs/spec.md)
- **Stand up the backend on your own Taruvi app:** [`backend/README.md`](backend/README.md)
  (schema, access policies for the Admin and User roles, starter data)
- **Rebrand:** set `TARUVI_APP_TITLE` in `.env`, change `PRIMARY` / `CHROME` in
  `src/theme/crmTheme.ts`, and replace the icons in `public/`.

---

## Taruvi Refine Template (Refine v5)

The standard starter template for building Taruvi apps with **Refine v5 + React +
MUI + TypeScript**, pre-wired to the Taruvi providers and MCP server.

## What's included

- Refine v5 + React + TypeScript + MUI app scaffold
- All Taruvi providers configured (`data`, `storage`, `app`, `user`, `auth`,
  `accessControl`) in `src/providers/refineProviders.ts`
- Taruvi MCP configuration for Claude Code, Codex, Kiro, and VS Code
- Two IDE-agnostic skills — **`taruvi-app-developer`** (backend) and
  **`taruvi-refine-providers`** (frontend) — installed with
  `npm run skills`
- Claude Code subagents (`.claude/agents/`) for coordinated backend/frontend/UX
  workflows

## Getting started

```bash
npm ci                 # installs exact versions from package-lock.json
npm run skills         # installs the Taruvi skills into .agents/skills/
npm run setup          # interactive: writes .env and .mcp.json
npm run dev            # start the Refine dev server (http://localhost:5173)
```

`npm run setup` prompts for your Taruvi values and generates the config files. To
set them by hand, copy `.env.example` → `.env` and `.mcp.example.json` →
`.mcp.json`, then fill in:

```env
TARUVI_SITE_URL=https://<tenant>.taruvi.cloud
TARUVI_API_KEY=<your-api-key>
TARUVI_APP_SLUG=<your-app-slug>
```

Create your app and collect these values in the Taruvi Console first.

## Working with AI agents

- **Any agent/IDE:** start from [`AGENTS.md`](AGENTS.md) — shared rules, preflights,
  Refine v5 + Taruvi specifics, deployment.
- **Claude Code:** [`CLAUDE.md`](CLAUDE.md) adds a coordinator model that delegates
  to the `taruvi-backend`, `taruvi-frontend`, and `ui-ux-reviewer` subagents.
- **Design system:** [`UI_Guidelines.md`](UI_Guidelines.md) + `taruviTokens` from
  [`themeOptions.ts`](themeOptions.ts).

Skills are fetched into `.agents/skills/` by `npm run skills` and are not
committed. Re-run it to refresh them.

## Commands

```bash
npm run dev       # dev server
npm run build     # production build
npm run start     # serve the build
npm run deploy    # build + upload dist/ to Taruvi frontend workers
```
##UTM Tracking

https://taruvibase.com/?utm_source=github&utm_medium=readme&utm_campaign=taruvi-crm-template

## Tech stack

[Refine](https://refine.dev) · React + TypeScript · MUI · Taruvi providers + MCP

## License

MIT
