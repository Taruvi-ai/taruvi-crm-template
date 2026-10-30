import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useLogout, useMenu } from "@refinedev/core";
import type { SvgIconComponent } from "@mui/icons-material";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import SpaceDashboardRoundedIcon from "@mui/icons-material/SpaceDashboardRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import HandshakeRoundedIcon from "@mui/icons-material/HandshakeRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import AdminPanelSettingsRoundedIcon from "@mui/icons-material/AdminPanelSettingsRounded";
import { MobileBottomNav } from "./MobileBottomNav";
import { useCapabilities, type Capabilities } from "../../contexts/app-role";

/**
 * Two-tier navigation matching the original design reference.
 *
 * Their chrome is a **dark icon rail** of top-level areas plus a **white
 * secondary panel** listing that area's screens, with the area name as a
 * heading and small-caps `MANAGE` / `REPORTS` group labels beneath. Our previous
 * single collapsed icon rail was the biggest remaining reason the app didn't
 * read as that layout, and no amount of theming fixes it — it's structural.
 *
 * The grouping below is **curated, not derived from Refine's resource list**.
 * `useMenu()` returns a flat list in registration order, which is exactly what
 * this replaces: the reference IA nests configuration under the area it
 * configures. That's why `Fields` appears under both Contacts and Deals — the
 * same screen filtered by `?module=`, which is how the reference does it too.
 */

export const RAIL_WIDTH = 56;
export const PANEL_WIDTH = 216;
/** What page content must clear on desktop. */
export const NAV_TOTAL_WIDTH = RAIL_WIDTH + PANEL_WIDTH;

// Kept in sync with `crmTheme.ts` — the rail and the top bar have to be the
// same surface, and NavKit takes its colour as a prop in `App.tsx`.
const CHROME = "#0A2647";
const CHROME_ACTIVE = "#14508F";

/**
 * `requires` names a capability from `src/contexts/app-role`. A link or group
 * without one is visible to every signed-in user.
 *
 * This is the nav's only access rule, and it is **IA shaping, not a gate** — the
 * routes stay reachable by URL. The screens themselves are what must refuse; see
 * the note at the top of `app-role/index.tsx`.
 */
type NavLink = { label: string; route: string; requires?: keyof Capabilities };

type NavGroup = {
  id: string;
  label: string;
  icon: SvgIconComponent;
  requires?: keyof Capabilities;
  /** Primary screens — rendered as pills, like their top block. */
  items: NavLink[];
  /** Small-caps grouped links beneath, e.g. MANAGE. */
  sections?: { heading: string; items: NavLink[] }[];
};

const GROUPS: NavGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: SpaceDashboardRoundedIcon,
    items: [{ label: "Overview", route: "/" }],
  },
  {
    id: "contacts",
    label: "Contacts",
    icon: PeopleAltRoundedIcon,
    items: [
      { label: "Contacts", route: "/contacts" },
      { label: "Accounts", route: "/accounts" },
      { label: "Lists", route: "/lists" },
      { label: "Segments", route: "/segments" },
      { label: "Tags", route: "/tags" },
    ],
    sections: [
      {
        heading: "Manage",
        items: [
          {
            label: "Fields",
            route: "/settings/fields?module=contact",
            requires: "manageFields",
          },
        ],
      },
    ],
  },
  {
    id: "deals",
    label: "Deals",
    icon: HandshakeRoundedIcon,
    items: [{ label: "Deals", route: "/deals" }],
    sections: [
      {
        heading: "Manage",
        items: [
          {
            label: "Fields",
            route: "/settings/fields?module=deal",
            requires: "manageFields",
          },
        ],
      },
    ],
  },
  // No `requires` — every role has tasks.
  {
    id: "tasks",
    label: "Tasks",
    icon: TaskAltRoundedIcon,
    items: [{ label: "All tasks", route: "/tasks" }],
  },
  {
    id: "admin",
    label: "Admin",
    icon: AdminPanelSettingsRoundedIcon,
    requires: "admin",
    items: [],
    sections: [
      {
        heading: "Manage",
        items: [
          { label: "Fields", route: "/settings/fields", requires: "manageFields" },
          { label: "Team", route: "/settings/team", requires: "admin" },
          { label: "Pick lists", route: "/settings/picklists", requires: "admin" },
        ],
      },
    ],
  },
];

const pathOf = (route: string) => route.split("?")[0];

const allLinks = (group: NavGroup): NavLink[] => [
  ...group.items,
  ...(group.sections ?? []).flatMap((section) => section.items),
];

/** `/contacts/show/:id` still belongs to the Contacts group. */
const matchesRoute = (pathname: string, route: string) => {
  const target = pathOf(route);
  if (target === "/") return pathname === "/";
  return pathname === target || pathname.startsWith(`${target}/`);
};

const groupForPath = (
  pathname: string,
  groups: NavGroup[],
): NavGroup | undefined =>
  // Longest route first so `/settings/fields` doesn't lose to a shorter prefix.
  [...groups]
    .flatMap((group) => allLinks(group).map((link) => ({ group, link })))
    .sort((a, b) => pathOf(b.link.route).length - pathOf(a.link.route).length)
    .find(({ link }) => matchesRoute(pathname, link.route))?.group;

/**
 * The nav this role actually gets: groups whose capability they hold, with any
 * links they can't hold stripped out, and any group left with no links at all
 * dropped entirely (an empty Admin panel is worse than no Admin icon).
 */
const visibleGroups = (can: Capabilities): NavGroup[] =>
  GROUPS.filter((group) => !group.requires || can[group.requires])
    .map((group) => ({
      ...group,
      items: group.items.filter((link) => !link.requires || can[link.requires]),
      sections: (group.sections ?? [])
        .map((section) => ({
          ...section,
          items: section.items.filter((link) => !link.requires || can[link.requires]),
        }))
        .filter((section) => section.items.length > 0),
    }))
    // "No links at all" means primary *and* section links — the Admin group has
    // no primary items but owns `MANAGE → Fields`, and dropping it would take
    // Fields with it.
    .filter((group) => allLinks(group).length > 0);

export const ClientNav = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const can = useCapabilities();
  const groups = useMemo(() => visibleGroups(can), [can]);

  /**
   * The mobile bar keeps using Refine's flat menu. Below `md` there isn't room
   * for a curated two-tier structure, and a bottom bar of top-level areas that
   * then needs a second tap to reach a screen is worse than the flat list.
   */
  const { menuItems, selectedKey } = useMenu();
  const { mutate: mutateLogout } = useLogout();
  const handleMobileNavigate = useCallback(
    (route: string) => navigate(route),
    [navigate],
  );

  /**
   * `Fields` lives in three groups, so the path alone can't say which rail icon
   * is lit. The selection is kept in state and only re-derived when the path
   * moves into a group that unambiguously owns it — otherwise clicking
   * Deals → Fields would bounce the rail back to Contacts.
   */
  const [selectedId, setSelectedId] = useState<string>(
    () => groupForPath(pathname, GROUPS)?.id ?? "dashboard",
  );

  useEffect(() => {
    const found = groupForPath(pathname, groups);
    // `/settings/fields` resolves to whichever group listed it first, so only
    // adopt a path-derived group when the current one doesn't already own the
    // path — otherwise Deals → Fields would snap the rail back to Contacts.
    const currentOwnsPath = groups.find((group) => group.id === selectedId)
      ? allLinks(groups.find((group) => group.id === selectedId)!).some((link) =>
          matchesRoute(pathname, link.route),
        )
      : false;

    if (found && !currentOwnsPath) setSelectedId(found.id);
    // `selectedId` intentionally omitted: this syncs *from* the path only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, groups]);

  // The stored selection can name a group this role doesn't have — the role
  // resolves a tick after first render, so `selectedId` may have been seeded
  // from the full list. Fall back to the first group they *do* have.
  const selected =
    groups.find((group) => group.id === selectedId) ?? groups[0] ?? GROUPS[0];

  const isLinkActive = (route: string) => {
    if (!matchesRoute(pathname, route)) return false;

    // Only the most specific matching link in the group lights up. `matchesRoute`
    // treats a prefix as a match so `/contacts/show/:id` keeps Contacts lit —
    // which also means a parent route would stay lit alongside a deeper link in
    // the same group. Two lit rows read as a bug, so the deeper route wins.
    const deepest = allLinks(selected)
      .filter((link) => matchesRoute(pathname, link.route))
      .reduce((longest, link) =>
        pathOf(link.route).length > pathOf(longest.route).length ? link : longest,
      );
    if (pathOf(deepest.route) !== pathOf(route)) return false;

    const query = route.split("?")[1];
    if (!query) return true;
    // `Fields` is one screen shown under two areas — the `module` param is what
    // separates them, so compare it rather than lighting both.
    const wanted = new URLSearchParams(query).get("module");
    const actual = new URLSearchParams(window.location.search).get("module");
    return wanted === actual;
  };

  const linkSx = (active: boolean) => ({
    display: "block",
    width: "100%",
    textAlign: "left" as const,
    borderRadius: 999,
    px: 1.5,
    py: 0.75,
    fontSize: 13,
    fontWeight: active ? 600 : 400,
    color: active ? "#0A2647" : "#3A4155",
    bgcolor: active ? "#E4EDF9" : "transparent",
    "&:hover": { bgcolor: active ? "#E4EDF9" : "rgba(10,38,71,0.05)" },
  });

  return (
    <>
      {/* ── dark icon rail ─────────────────────────────────────────── */}
      <Box
        component="nav"
        aria-label="Main"
        sx={{
          display: { xs: "none", md: "flex" },
          position: "fixed",
          top: "var(--nav-height, 56px)",
          left: 0,
          bottom: 0,
          width: RAIL_WIDTH,
          bgcolor: CHROME,
          flexDirection: "column",
          alignItems: "center",
          pt: 1.5,
          gap: 0.5,
          zIndex: 1200,
        }}
      >
        {groups.map((group) => {
          const Icon = group.icon;
          const active = group.id === selected.id;
          return (
            <Tooltip key={group.id} title={group.label} placement="right">
              <ButtonBase
                aria-label={group.label}
                aria-current={active ? "true" : undefined}
                onClick={() => {
                  setSelectedId(group.id);
                  // Not `items[0]` — a group can be all section links (Admin
                  // is just `MANAGE → Fields`).
                  const first = allLinks(group)[0];
                  if (first) navigate(first.route);
                }}
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: 1,
                  color: active ? "#FFFFFF" : "rgba(255,255,255,0.62)",
                  bgcolor: active ? CHROME_ACTIVE : "transparent",
                  "&:hover": {
                    bgcolor: active ? CHROME_ACTIVE : "rgba(255,255,255,0.08)",
                    color: "#FFFFFF",
                  },
                }}
              >
                <Icon fontSize="small" />
              </ButtonBase>
            </Tooltip>
          );
        })}
      </Box>

      {/* ── white secondary panel ──────────────────────────────────── */}
      <Box
        component="nav"
        aria-label={`${selected.label} sections`}
        sx={{
          display: { xs: "none", md: "block" },
          position: "fixed",
          top: "var(--nav-height, 56px)",
          left: RAIL_WIDTH,
          bottom: 0,
          width: PANEL_WIDTH,
          bgcolor: "#FFFFFF",
          borderRight: "1px solid #E4E7EE",
          overflowY: "auto",
          px: 2,
          pt: 2.5,
          zIndex: 1199,
        }}
      >
        <Typography
          component="h2"
          sx={{ fontSize: 20, fontWeight: 600, letterSpacing: "0.5px", mb: 2 }}
        >
          {selected.label}
        </Typography>

        <Stack spacing={0.25}>
          {selected.items.map((link) => (
            <ButtonBase
              key={link.route}
              onClick={() => navigate(link.route)}
              aria-current={isLinkActive(link.route) ? "page" : undefined}
              sx={linkSx(isLinkActive(link.route))}
            >
              {link.label}
            </ButtonBase>
          ))}
        </Stack>

        {(selected.sections ?? []).map((section) => (
          <Box key={section.heading} sx={{ mt: 3 }}>
            <Typography
              component="h3"
              sx={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#5F667E",
                px: 1.5,
                mb: 0.75,
              }}
            >
              {section.heading}
            </Typography>
            <Stack spacing={0.25}>
              {section.items.map((link) => (
                <ButtonBase
                  key={link.route}
                  onClick={() => navigate(link.route)}
                  aria-current={isLinkActive(link.route) ? "page" : undefined}
                  sx={linkSx(isLinkActive(link.route))}
                >
                  {link.label}
                </ButtonBase>
              ))}
            </Stack>
          </Box>
        ))}
      </Box>

      {/* Small screens keep the existing bottom bar — a fixed 272px of chrome
          would leave nothing for content. */}
      <Box sx={{ display: { xs: "block", md: "none" } }}>
        <MobileBottomNav
          menuItems={menuItems}
          selectedKey={selectedKey}
          onNavigate={handleMobileNavigate}
          onLogout={() => mutateLogout()}
        />
      </Box>
    </>
  );
};
