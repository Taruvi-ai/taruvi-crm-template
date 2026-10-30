import { useMemo } from "react";
import { usePermissions } from "@refinedev/core";

/**
 * Which app role the signed-in user holds, and what that role may see.
 *
 * ## Why this exists alongside Cerbos
 *
 * Cerbos answers "may this principal do X to resource Y" for the **datatables**
 * — it is wired through `taruviAccessControlProvider` and gates Refine's own
 * `<CreateButton>` / `<EditButton>` / `<CanAccess>`. It cannot shape
 * **navigation**: `ClientNav` is a hand-curated IA (`ClientNav.tsx` explains why
 * it isn't derived from Refine's resource list), so nothing consults access
 * control on the way in. Without this, a user would see — and reach — the Admin
 * area.
 *
 * So role-derived capabilities live here, and they are **UI shaping, not a
 * security boundary**. Anything reachable by typing a URL is still reachable;
 * what stops a write is the policy.
 *
 * ## Where the role comes from
 *
 * `usePermissions()` → the auth provider's `getPermissions()` → `/api/users/me/`,
 * which returns e.g.
 * `roles: [{ name: "member", slug: "<app>-member", type: "app_role", app_slug: "<app>" }]`.
 * Both the bare name and the slug are present, so both are matched.
 */

/** The Taruvi app this build talks to — `TARUVI_APP_SLUG` in `.env`. */
export const APP_SLUG = __TARUVI_APP_SLUG__;

export type AppRole = "admin" | "user";

/** Most privileged first — a user holding several resolves to the highest. */
const ROLE_ORDER: AppRole[] = ["admin", "user"];

const ROLE_BY_TOKEN: Record<string, AppRole> = {
  [`${APP_SLUG}-admin`]: "admin",
  admin: "admin",
  // The Taruvi role behind "User" is named `member` (slug `<app>-member`).
  // Never name a Taruvi role `user`: the data API refused every table read for
  // it, even under an allow-all policy (docs/spec.md §A).
  [`${APP_SLUG}-member`]: "user",
  member: "user",
};

type RoleEntry = {
  name?: string;
  slug?: string;
  type?: string;
  app_slug?: string;
};

export type Capabilities = {
  /** See the Admin area — app-wide configuration. */
  admin: boolean;
  /** See and edit field definitions (the `Manage → Fields` links). */
  manageFields: boolean;
};

/**
 * The capability matrix. The dividing line is **records vs. configuration**
 * (`docs/spec.md` §A): an admin owns both, a user works the
 * records and has no configuration at all.
 */
const CAPABILITIES: Record<AppRole, Capabilities> = {
  admin: { admin: true, manageFields: true },
  user: { admin: false, manageFields: false },
};

/**
 * What a user with no recognised role may see: nothing beyond the CRM basics.
 *
 * Deliberately not a copy of `user` — an unrecognised principal is an unknown,
 * not a colleague. Cerbos will deny their datatable actions anyway; this keeps
 * the navigation consistent with that rather than showing an Admin area whose
 * every screen is empty.
 */
const NO_ROLE: Capabilities = { admin: false, manageFields: false };

const roleFromEntry = (entry: RoleEntry): AppRole | null => {
  // Ignore roles belonging to other apps on this shared tenant — they all
  // publish roles into the same list.
  if (entry.app_slug && entry.app_slug !== APP_SLUG) return null;
  for (const token of [entry.slug, entry.name]) {
    if (!token) continue;
    const role = ROLE_BY_TOKEN[token.toLowerCase()];
    if (role) return role;
  }
  return null;
};

export type AppRoleState = {
  role: AppRole | null;
  can: Capabilities;
  /** True until the role has been resolved — gate on this, don't flash. */
  isLoading: boolean;
};

export const useAppRole = (): AppRoleState => {
  const { data, isLoading } = usePermissions<{ roles?: RoleEntry[] }>({});

  return useMemo(() => {
    const roles = (data?.roles ?? [])
      .map(roleFromEntry)
      .filter((entry): entry is AppRole => entry !== null);

    const role = ROLE_ORDER.find((candidate) => roles.includes(candidate)) ?? null;

    return {
      role,
      can: role ? CAPABILITIES[role] : NO_ROLE,
      isLoading,
    };
  }, [data, isLoading]);
};

/** Just the capability set, for the common case. */
export const useCapabilities = (): Capabilities => useAppRole().can;

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  user: "User",
};
