/**
 * Empty, error and loading states for the Tasks module (UI_Guidelines §4.5 /
 * §4.6).
 *
 * The four empty-state variants are the ones the accounts module already
 * ships — same markup, same roles, same icons — so they are re-exported rather
 * than re-implemented. Only the grid's loading overlay is local, because its
 * accessible name has to name *this* list.
 */

import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";

export {
  StateView,
  NoDataState,
  NoSearchResultsState,
  NoMatchingItemsState,
  LoadFailedState,
} from "../accounts/StateViews";

/** Skeleton rows that echo the grid's shape, so content doesn't jolt in. */
export const TasksGridLoadingOverlay = () => (
  <Box sx={{ p: 2, width: "100%" }} aria-busy="true" aria-label="Loading tasks">
    <Stack spacing={1.5}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Skeleton key={index} variant="text" height={28} />
      ))}
    </Stack>
  </Box>
);
