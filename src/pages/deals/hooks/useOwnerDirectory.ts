import { useMemo } from "react";
import {
  teamMemberLabel,
  useTeamMemberDirectory,
  type TeamMemberOption,
} from "../../../hooks/useTeamMembers";
import { EM_DASH } from "../constants";

export type OwnerOption = TeamMemberOption;

/**
 * The owners a deal can belong to: the app's `team_members` rows
 * (`docs/spec.md` §E.1) — not platform users, so the template
 * carries no dependency on how people sign in.
 *
 * A thin adapter over the shared `useTeamMemberDirectory`, keeping the
 * `{ options, nameOf }` shape the board, list and form already consume.
 * `options` is active members only (what a picker offers); `nameOf` also
 * resolves inactive members, who still own their old deals.
 */
export const useOwnerDirectory = () => {
  const { byId, options, isLoading, isError } = useTeamMemberDirectory();

  /*
   * Keyed on `byId`, not the directory object: `nameOf` is passed into memoised
   * board columns and cards, so it must only change when the data does.
   */
  const nameOf = useMemo(() => {
    return (id: string | null | undefined): string => {
      if (!id) return EM_DASH;
      const member = byId[String(id)];
      if (!member) return `Member ${String(id).slice(0, 8)}`;
      return teamMemberLabel(member) || EM_DASH;
    };
  }, [byId]);

  return { options, nameOf, isLoading, isError };
};
