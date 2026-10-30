import { Link as RouterLink } from "react-router";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";

/**
 * Breadcrumb for the Lists module (UI_Guidelines.md §4.2): wrapped in a `nav`
 * with an accessible name, current item bold and marked `aria-current="page"`.
 * MUI's `Breadcrumbs` renders `<nav>` but wires neither of those.
 */
export type ListsBreadcrumbProps = {
  /** Optional intermediate crumb, e.g. the list being edited. */
  parent?: { label: string; to: string };
  /** The current page — rendered as text, not a link. */
  current: string;
};

export const ListsBreadcrumb = ({ parent, current }: ListsBreadcrumbProps) => (
  <Breadcrumbs aria-label="Breadcrumb" sx={{ mb: 0.5 }}>
    <Link component={RouterLink} to="/lists" underline="hover">
      Lists
    </Link>
    {parent ? (
      <Link component={RouterLink} to={parent.to} underline="hover">
        {parent.label}
      </Link>
    ) : null}
    <Typography color="text.primary" sx={{ fontWeight: 700 }} aria-current="page">
      {current}
    </Typography>
  </Breadcrumbs>
);
