/**
 * Active-filter chips for the contacts list (UI_Guidelines §4.1 item 4).
 *
 * A tag/list filter is stored as a uuid, so the chip resolves the row's name
 * rather than showing the id — the filter row survives a page reload via
 * `syncWithLocation`, and a bare uuid there is unreadable.
 */

import { useOne } from "@refinedev/core";
import Chip from "@mui/material/Chip";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";

export type ReferenceFilterChipProps = {
  /** Refine resource holding the referenced row — `tags` or `lists`. */
  resource: string;
  id: string;
  /** Field name shown to the user, e.g. "Tag". */
  fieldLabel: string;
  onDelete: () => void;
};

export const ReferenceFilterChip = ({
  resource,
  id,
  fieldLabel,
  onDelete,
}: ReferenceFilterChipProps) => {
  const { result } = useOne<{ id: string; name: string }>({
    resource,
    id,
    queryOptions: { enabled: Boolean(id) },
  });

  const name = result?.name ?? id;

  return (
    <Chip
      variant="outlined"
      color="primary"
      label={`${fieldLabel}: ${name}`}
      onDelete={onDelete}
      deleteIcon={
        <CloseRoundedIcon aria-label={`Remove ${fieldLabel} filter`} />
      }
    />
  );
};

export type ValueFilterChipProps = {
  fieldLabel: string;
  value: string;
  onDelete: () => void;
};

export const ValueFilterChip = ({
  fieldLabel,
  value,
  onDelete,
}: ValueFilterChipProps) => (
  <Chip
    variant="outlined"
    color="primary"
    label={`${fieldLabel}: ${value}`}
    onDelete={onDelete}
    deleteIcon={<CloseRoundedIcon aria-label={`Remove ${fieldLabel} filter`} />}
  />
);
