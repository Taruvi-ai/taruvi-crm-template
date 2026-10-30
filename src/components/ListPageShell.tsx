import type { ReactNode } from "react";
import { CreateButton, List } from "@refinedev/mui";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";

/**
 * The standard list-page shell — see `UI_Guidelines.md` §4.1.
 *
 * Every list page renders as **one** card section: heading + primary action,
 * then the toolbar row, then the active-filter chip row, then the rows. Use this
 * component rather than hand-rolling the scaffold.
 *
 * Why it exists: §4.1 mandated the *elements* of a list page (search, filters,
 * chip row, pagination, empty states) but never said what **contained** them —
 * unlike §4.2, which explicitly says to use Refine's `<Show>`. Three list pages
 * were built in parallel against that spec and produced three different
 * compositions: one Refine `<List>` card, one pair of detached `<Paper>` blocks,
 * and one with no container and a fixed-height grid. All three satisfied the
 * checklist; none of them matched each other. This component removes the
 * ambiguity so composition can't drift again.
 *
 * Page-level padding lives here too — `ThemedLayout` is deliberately `p: 0` in
 * this template, so pages own their own padding, and having it in one place
 * keeps every list identical.
 */
export type ListPageShellProps = {
  /** Page heading. Rendered `variant="h2" component="h1"` — the page's only H1. */
  title: string;
  /**
   * Label for the primary create action, e.g. "New ticket". Omit to render no
   * create button (for a resource the current role can't create).
   */
  createLabel?: string;
  /**
   * Search input and filter controls. Supplied as children of the standard
   * toolbar row, so every page gets identical toolbar layout and wrapping —
   * don't add your own wrapping `<Stack>` or `<Paper>` around them.
   */
  toolbar: ReactNode;
  /**
   * Controls pinned to the **right** of the toolbar row.
   *
   * The original design reference splits this row: the action that changes what you're
   * looking at sits left (their "Add a filter", our pipeline switcher), while
   * filters, search and the view toggle are right-aligned against the edge of
   * the card. Putting everything left — as this shell originally did — is the
   * single most obvious layout difference on their busiest screens.
   */
  toolbarEnd?: ReactNode;
  /**
   * Full-bleed band rendered between the page header and the toolbar — see
   * `SearchHero`. Only the screens that promote search to a
   * feature band pass this; the rest leave it undefined.
   */
  hero?: ReactNode;
  /**
   * Active-filter chip row (§4.1 item 4). Render `null`/`undefined` when no
   * filter is set and the row disappears along with its spacing.
   */
  activeFilters?: ReactNode;
  /** The grid or list body, including its own empty and loading states. */
  children: ReactNode;
};

export const ListPageShell = ({
  title,
  createLabel,
  toolbar,
  toolbarEnd,
  hero,
  activeFilters,
  children,
}: ListPageShellProps) => (
  <Box sx={{ p: { xs: 2, md: 3 } }}>
    <List
      title={
        <Typography variant="h2" component="h1">
          {title}
        </Typography>
      }
      headerButtons={
        createLabel ? (
          <CreateButton variant="contained" startIcon={<AddRoundedIcon />}>
            {createLabel}
          </CreateButton>
        ) : null
      }
    >
      {/*
        Becomes a row at `sm`, not `md`: §4.1 sizes the search input to 280–320px
        from `sm` up, so switching at `md` left the controls stacked at fixed
        widths between the two breakpoints instead of full width.
      */}
      {hero}

      {/*
        Two clusters with `space-between`, not one flow with an auto margin:
        `Stack`'s own `spacing` sets `margin-left` on every sibling, which beats
        an `ml: "auto"` on the child and left-aligns the right-hand cluster —
        including after it wraps to its own line, which is exactly when the
        alignment matters most.
      */}
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "stretch", sm: "center" },
          gap: 1.5,
          flexWrap: "wrap",
          mb: 2,
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            alignItems: { xs: "stretch", sm: "center" },
            gap: 1.5,
            flexWrap: "wrap",
          }}
        >
          {toolbar}
        </Box>

        {toolbarEnd ? (
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              alignItems: { xs: "stretch", sm: "center" },
              justifyContent: { sm: "flex-end" },
              gap: 1.5,
              flexWrap: "wrap",
              // `space-between` on the parent only distributes items *within* a
              // line — once this cluster wraps onto its own line it's the sole
              // item there and lands at flex-start. An auto margin applies per
              // line, so it keeps the cluster right-aligned either way.
              ml: { sm: "auto" },
            }}
          >
            {toolbarEnd}
          </Box>
        ) : null}
      </Box>

      {activeFilters ? <Box sx={{ mb: 1.5 }}>{activeFilters}</Box> : null}

      {children}
    </List>
  </Box>
);
