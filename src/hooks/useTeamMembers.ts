import { useMemo } from "react";
import { useGetIdentity, useList } from "@refinedev/core";

/**
 * Team members — the people records are owned by and tasks are assigned to.
 *
 * `owner_id` on accounts, contacts, deals, activities and segments is an FK to
 * the app's own `team_members` table, **not** to the platform's user table, so
 * the template carries no dependency on how users sign in
 * (`docs/spec.md` §E.1).
 *
 * The signed-in user is matched to a team member by email (§G.2). There is no
 * stored link: an admin adds a team member with the same email as a login, and
 * that login's "my tasks" / default owner resolve to it.
 */

export const TEAM_MEMBERS_RESOURCE = "team_members";

export type TeamMember = {
  id: string;
  first_name: string;
  last_name?: string | null;
  email: string;
  phone?: string | null;
  job_title?: string | null;
  is_active?: boolean | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type TeamMemberOption = { id: string; label: string };

export const teamMemberLabel = (member?: TeamMember | null): string => {
  if (!member) return "";
  const name = [member.first_name, member.last_name]
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" ");
  return name || member.email || "";
};

/**
 * Every team member, for labelling an `owner_id` and for owner pickers.
 *
 * `byId` / `labelFor` include inactive members — an inactive owner still has to
 * render on the records they own. `options` is active members only, sorted by
 * name, which is what a picker should offer.
 */
export const useTeamMemberDirectory = () => {
  const { result, query } = useList<TeamMember>({
    resource: TEAM_MEMBERS_RESOURCE,
    dataProviderName: "default",
    pagination: { mode: "off" },
    sorters: [
      { field: "first_name", order: "asc" },
      { field: "last_name", order: "asc" },
    ],
  });

  const data = result?.data;

  return useMemo(() => {
    const members = data ?? [];
    const byId: Record<string, TeamMember> = {};
    for (const member of members) byId[String(member.id)] = member;

    const options: TeamMemberOption[] = members
      .filter((member) => member.is_active !== false)
      .map((member) => ({ id: String(member.id), label: teamMemberLabel(member) }))
      .sort((a, b) => a.label.localeCompare(b.label));

    const labelFor = (id?: string | null) =>
      id ? teamMemberLabel(byId[String(id)]) : "";

    return {
      members,
      byId,
      labelFor,
      options,
      isLoading: query.isLoading,
      isError: query.isError,
    };
  }, [data, query.isLoading, query.isError]);
};

type Identity = { email?: string | null } | null;

/**
 * The team member who is the signed-in user, matched on email
 * (case-insensitive). `undefined` while loading, or when no team member has
 * that email — callers show an "ask an admin to add you" state rather than
 * guessing.
 */
export const useCurrentTeamMemberId = (): string | undefined => {
  const { data: identity } = useGetIdentity<Identity>();
  const { members } = useTeamMemberDirectory();
  const email = identity?.email?.trim().toLowerCase();

  return useMemo(() => {
    if (!email) return undefined;
    const match = members.find(
      (member) => member.email?.trim().toLowerCase() === email,
    );
    return match ? String(match.id) : undefined;
  }, [email, members]);
};
