import { Link as RouterLink, Outlet } from "react-router";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import { useAppRole, type Capabilities } from "../contexts/app-role";

/**
 * A route subtree only some roles may open.
 *
 * The nav already hides these links (`ClientNav.tsx`), but hiding a link is not
 * the same as closing a door: the route stays reachable by URL, bookmark, a
 * shared link, or a role that changed under a live session. This is what the
 * screen does then — refuse, rather than render a screen to someone who
 * shouldn't see it at all.
 *
 * Like everything in `src/contexts/app-role`, this is **UI shaping, not a
 * security boundary** — the role comes from a client-side query and the API
 * would still answer a hand-made request. What actually stops a read or write
 * is the Cerbos policy on the resource.
 *
 * Renders nothing while the role resolves — a flash of "not allowed" on every
 * admin page load is worse than a beat of blank.
 */
export type RequireCapabilityProps = {
  capability: keyof Capabilities;
  /** Shown in the refusal, e.g. "Field settings are configuration." */
  message: string;
};

export const RequireCapability = ({
  capability,
  message,
}: RequireCapabilityProps) => {
  const { can, isLoading } = useAppRole();

  if (isLoading) return null;

  if (!can[capability]) {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <Alert severity="warning" role="alert">
          {message} It&apos;s limited to admins.{" "}
          <Link component={RouterLink} to="/" underline="hover">
            Back to dashboard
          </Link>
          .
        </Alert>
      </Box>
    );
  }

  return <Outlet />;
};
