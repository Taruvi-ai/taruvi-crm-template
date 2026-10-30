import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";

const ROWS = 6;

/**
 * Initial-load skeleton for the tag grid (`UI_Guidelines.md` §4.6). Rendered
 * through the DataGrid's `loadingOverlay` slot; the theme reserves
 * `--DataGrid-overlayHeight`, so it stays visible under `autoHeight` — don't
 * pin a height here.
 *
 * Skeletons are invisible to assistive tech, so the container is `aria-busy`
 * and the list's result-count live region announces completion.
 */
export const TagsGridSkeleton = () => (
  <Box aria-busy="true" sx={{ px: 2, py: 1.5, width: "100%" }}>
    {Array.from({ length: ROWS }).map((_, index) => (
      <Box
        key={index}
        sx={{
          display: "grid",
          gridTemplateColumns: "1.2fr 1.6fr 0.6fr 0.6fr",
          gap: 2,
          alignItems: "center",
          height: 44,
        }}
      >
        <Skeleton variant="text" width="70%" />
        <Skeleton variant="text" width="85%" />
        <Skeleton variant="text" width="30%" />
        <Skeleton variant="rounded" width={72} height={20} />
      </Box>
    ))}
  </Box>
);
