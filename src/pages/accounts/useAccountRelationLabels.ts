import { useCallback } from "react";

import { useLookup } from "../../hooks/useLookup";
import { useTeamMemberDirectory } from "../../hooks/useTeamMembers";
import { isOwnerField, lookupResourceFor, type FieldDefinition } from "./fields";

/**
 * Resolves the id stored in a relation field (`owner_id`, `industry_id`,
 * `account_type_id`) to the label a person reads. Every directory is a single
 * small, unpaginated query shared through React Query's cache, so calling
 * this on several screens costs one request per table.
 */
export const useAccountRelationLabels = () => {
  const owners = useTeamMemberDirectory();
  const industries = useLookup("industries");
  const accountTypes = useLookup("account_types");

  const ownerLabelFor = owners.labelFor;
  const industryLabelFor = industries.labelFor;
  const accountTypeLabelFor = accountTypes.labelFor;

  /** `undefined` for non-relation fields — they format their own value. */
  const relationLabelFor = useCallback(
    (def: FieldDefinition, value: unknown): string | undefined => {
      const id = value == null || value === "" ? null : String(value);
      if (isOwnerField(def)) return ownerLabelFor(id);
      switch (lookupResourceFor(def)) {
        case "industries":
          return industryLabelFor(id);
        case "account_types":
          return accountTypeLabelFor(id);
        default:
          return undefined;
      }
    },
    [ownerLabelFor, industryLabelFor, accountTypeLabelFor],
  );

  return {
    ownerLabelFor,
    industryLabelFor,
    accountTypeLabelFor,
    relationLabelFor,
    isLoading: owners.isLoading || industries.isLoading || accountTypes.isLoading,
  };
};
