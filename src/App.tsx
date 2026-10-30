import { Authenticated, Refine } from "@refinedev/core";
import { DevtoolsPanel, DevtoolsProvider } from "@refinedev/devtools";
import { RefineKbar, RefineKbarProvider } from "@refinedev/kbar";

import {
  ErrorComponent,
  RefineSnackbarProvider,
  ThemedLayout,
  useNotificationProvider,
} from "@refinedev/mui";
import Navkit from '@taruvi/navkit';
import Box from "@mui/material/Box";
import CssBaseline from "@mui/material/CssBaseline";
import GlobalStyles from "@mui/material/GlobalStyles";
import routerProvider, { DocumentTitleHandler } from "@refinedev/react-router";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router";
import { taruviClient } from "./taruviClient";
import {
  taruviDataProvider,
  taruviAuthProvider,
  taruviStorageProvider,
  taruviAppProvider,
  taruviUserProvider,
  taruviAccessControlProvider,
} from "./providers/refineProviders";
import {
  CustomSider,
  ErrorBoundary,
  NAV_TOTAL_WIDTH,
  RequireCapability,
  UnsavedChangesDialog,
} from "./components";
import { LoginRedirect } from "./components/auth/LoginRedirect";
import { ColorModeContextProvider, ColorModeContext } from "./contexts/color-mode";
import {AppSettingsProvider, useAppSettings} from "./contexts/app-settings";
import { useContext, useRef, useEffect } from "react";
import { Dashboard } from "./pages/dashboard";
import { Login } from "./pages/login";
import { useNavkitProfileMenuItems } from "./navkit/useNavkitProfileMenuItems";

import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import BusinessRoundedIcon from "@mui/icons-material/BusinessRounded";
import HandshakeRoundedIcon from "@mui/icons-material/HandshakeRounded";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAltRounded";
import LocalOfferRoundedIcon from "@mui/icons-material/LocalOfferRounded";
import FilterAltRoundedIcon from "@mui/icons-material/FilterAltRounded";
import MarkEmailReadRoundedIcon from "@mui/icons-material/MarkEmailReadRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";

import { ContactList, ContactShow, ContactCreate, ContactEdit } from "./pages/contacts";
import { AccountList, AccountShow, AccountCreate, AccountEdit } from "./pages/accounts";
import { DealList, DealShow, DealCreate, DealEdit } from "./pages/deals";
import { TaskList, TaskDrawer } from "./pages/tasks";
import { TagList, TagCreate, TagEdit } from "./pages/tags";
import { SegmentList, SegmentShow, SegmentCreate, SegmentEdit } from "./pages/segments";
import { ListsList, ListsShow, ListsCreate, ListsEdit } from "./pages/lists";
import { ManageFields } from "./pages/field-admin";
import { TeamMembersPage } from "./pages/team";
import { PicklistsPage } from "./pages/picklists";

const AppContent = () => {
  const { setMode } = useContext(ColorModeContext);
  const navRef = useRef<HTMLDivElement>(null);
  const { settings } = useAppSettings()
  const profileMenuItems = useNavkitProfileMenuItems();

  useEffect(() => {
    if (navRef.current) {
      const height = navRef.current.offsetHeight;
      document.documentElement.style.setProperty('--nav-height', `${height}px`);
    }
  }, []);

  return (
    <>
      <div
        ref={navRef}
        data-nav-container
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 1300,
          width: '100%',
        }}
      >
        <Navkit
          client={taruviClient}
          getTheme={(theme) => setMode(theme)}
          profileMenuItems={profileMenuItems}
          // The theme's navy, matching `CHROME` in the theme and the sidenav.
          // NavKit takes these as props, so no CSS override into a third-party
          // component is needed.
          navbarColor="#0A2647"
          iconColor="#D4D7DC"
        />
      </div>
      <RefineSnackbarProvider>
            <DevtoolsProvider>
              <Refine
                dataProvider={{
                  default: taruviDataProvider,
                  storage: taruviStorageProvider,
                  app: taruviAppProvider,
                  user: taruviUserProvider,
                }}
                notificationProvider={useNotificationProvider}
                routerProvider={routerProvider}
                authProvider={taruviAuthProvider}
                accessControlProvider={taruviAccessControlProvider}
                //
                // Cerbos gates what each role may do per datatable — Admin gets
                // everything, User gets records but no configuration
                // (docs/spec.md §A). **A signed-in user with
                // neither app role sees blank screens, and that is the intended
                // behaviour, not a bug.** If someone reports "the app is empty",
                // check their role assignment first:
                //   manage_role_assignments(action="assign",
                //     roles="<app-slug>-member", usernames="<username>")
                resources={[
                  // --- CRM modules (navigable) -------------------------------
                  {
                    name: "contacts",
                    list: "/contacts",
                    show: "/contacts/show/:id",
                    create: "/contacts/create",
                    edit: "/contacts/edit/:id",
                    meta: { label: "Contacts", icon: <PeopleAltRoundedIcon />, dataProviderName: "default", aclResource: "datatable:contacts", canDelete: true },
                  },
                  {
                    name: "accounts",
                    list: "/accounts",
                    show: "/accounts/show/:id",
                    create: "/accounts/create",
                    edit: "/accounts/edit/:id",
                    meta: { label: "Accounts", icon: <BusinessRoundedIcon />, dataProviderName: "default", aclResource: "datatable:accounts", canDelete: true },
                  },
                  {
                    name: "deals",
                    list: "/deals",
                    show: "/deals/show/:id",
                    create: "/deals/create",
                    edit: "/deals/edit/:id",
                    meta: { label: "Deals", icon: <HandshakeRoundedIcon />, dataProviderName: "default", aclResource: "datatable:deals", canDelete: true },
                  },
                  // Tasks are `activities` rows with `type='task'` — the alias
                  // lets this resource carry its own routes and Cerbos kind
                  // while the hidden `activities` resource below keeps serving
                  // the timelines untouched.
                  {
                    name: "tasks",
                    list: "/tasks",
                    create: "/tasks/create",
                    edit: "/tasks/edit/:id",
                    meta: { label: "Tasks", icon: <TaskAltRoundedIcon />, dataProviderName: "default", tableName: "activities", aclResource: "datatable:activities", canDelete: true },
                  },
                  {
                    name: "tags",
                    list: "/tags",
                    create: "/tags/create",
                    edit: "/tags/edit/:id",
                    meta: { label: "Tags", icon: <LocalOfferRoundedIcon />, dataProviderName: "default", aclResource: "datatable:tags", canDelete: true },
                  },
                  {
                    name: "segments",
                    list: "/segments",
                    show: "/segments/show/:id",
                    create: "/segments/create",
                    edit: "/segments/edit/:id",
                    meta: { label: "Segments", icon: <FilterAltRoundedIcon />, dataProviderName: "default", aclResource: "datatable:segments", canDelete: true },
                  },
                  {
                    name: "lists",
                    list: "/lists",
                    show: "/lists/show/:id",
                    create: "/lists/create",
                    edit: "/lists/edit/:id",
                    meta: { label: "Lists", icon: <MarkEmailReadRoundedIcon />, dataProviderName: "default", aclResource: "datatable:lists", canDelete: true },
                  },

                  // --- Administration ----------------------------------------
                  {
                    name: "field_definitions",
                    list: "/settings/fields",
                    meta: { label: "Manage Fields", icon: <TuneRoundedIcon />, dataProviderName: "default", aclResource: "datatable:field_definitions" },
                  },

                  // --- Supporting tables -------------------------------------
                  // No routes of their own; registered so dataProviderName, ACL
                  // resource mapping and cache invalidation resolve for the
                  // modules that read and write them.
                  { name: "field_groups",      meta: { hide: true, dataProviderName: "default", aclResource: "datatable:field_groups" } },
                  // Repeatable field groups. Record data, so
                  // their policies mirror `contacts` — a user may add an entry,
                  // but not decide that a group repeats.
                  { name: "field_group_entries",      meta: { hide: true, dataProviderName: "default", aclResource: "datatable:field_group_entries" } },
                  { name: "field_group_entry_values", meta: { hide: true, dataProviderName: "default", aclResource: "datatable:field_group_entry_values" } },
                  { name: "pipelines",         meta: { hide: true, dataProviderName: "default", aclResource: "datatable:pipelines" } },
                  { name: "pipeline_stages",   meta: { hide: true, dataProviderName: "default", aclResource: "datatable:pipeline_stages" } },
                  { name: "deal_roles",        meta: { hide: true, dataProviderName: "default", aclResource: "datatable:deal_roles" } },
                  { name: "deal_contacts",     meta: { hide: true, dataProviderName: "default", aclResource: "datatable:deal_contacts" } },
                  { name: "contact_tags",      meta: { hide: true, dataProviderName: "default", aclResource: "datatable:contact_tags" } },
                  { name: "list_subscriptions",meta: { hide: true, dataProviderName: "default", aclResource: "datatable:list_subscriptions" } },
                  { name: "activities",        meta: { hide: true, dataProviderName: "default", aclResource: "datatable:activities" } },
                  // Team members own records (owner_id) and pick lists hold the
                  // values admins can edit — docs/spec.md §E.
                  { name: "team_members",      meta: { hide: true, dataProviderName: "default", aclResource: "datatable:team_members" } },
                  { name: "deal_statuses",     meta: { hide: true, dataProviderName: "default", aclResource: "datatable:deal_statuses" } },
                  { name: "industries",        meta: { hide: true, dataProviderName: "default", aclResource: "datatable:industries" } },
                  { name: "lead_sources",      meta: { hide: true, dataProviderName: "default", aclResource: "datatable:lead_sources" } },
                  { name: "account_types",     meta: { hide: true, dataProviderName: "default", aclResource: "datatable:account_types" } },
                ]}
                options={{
                  syncWithLocation: true,
                  warnWhenUnsavedChanges: true,
                  projectId: "obEpHJ-M7JimA-31GF1J",
                }}
              >
                <Routes>
                  <Route
                    element={
                      <Authenticated
                        key="login-route"
                        fallback={<Outlet />}
                      >
                        <Navigate to="/" replace />
                      </Authenticated>
                    }
                  >
                    <Route path="/login" element={<Login />} />
                  </Route>
                  <Route
                    element={
                      <Authenticated
                        key="authenticated-inner"
                        fallback={<LoginRedirect />}
                      >
                        <ThemedLayout
                          Header={() => null}
                          Sider={CustomSider}
                          initialSiderCollapsed={true}
                          childrenBoxProps={{ sx: { p: 0 } }}
                        >
                          {/* Clears the fixed icon rail (56) + nav panel (216). */}
                          <Box sx={{ ml: { xs: 0, md: `${NAV_TOTAL_WIDTH}px` }, transition: 'margin-left 0.2s ease-in-out' }}>
                            <ErrorBoundary>
                              <Outlet />
                            </ErrorBoundary>
                          </Box>
                        </ThemedLayout>
                      </Authenticated>
                    }
                  >
                    <Route index element={<Dashboard />} />

                    <Route path="/contacts">
                      <Route index element={<ContactList />} />
                      <Route path="create" element={<ContactCreate />} />
                      <Route path="edit/:id" element={<ContactEdit />} />
                      <Route path="show/:id" element={<ContactShow />} />
                    </Route>

                    <Route path="/accounts">
                      <Route index element={<AccountList />} />
                      <Route path="create" element={<AccountCreate />} />
                      <Route path="edit/:id" element={<AccountEdit />} />
                      <Route path="show/:id" element={<AccountShow />} />
                    </Route>

                    <Route path="/deals">
                      <Route index element={<DealList />} />
                      <Route path="create" element={<DealCreate />} />
                      <Route path="edit/:id" element={<DealEdit />} />
                      <Route path="show/:id" element={<DealShow />} />
                    </Route>

                    {/* create/edit are nested *inside* the list route on
                        purpose: the drawer renders through the list's
                        <Outlet />, which keeps filters, page and scroll alive
                        underneath it and makes browser-back close the drawer
                        instead of unmounting the list. */}
                    <Route path="/tasks" element={<TaskList />}>
                      <Route path="create" element={<TaskDrawer mode="create" />} />
                      <Route path="edit/:id" element={<TaskDrawer mode="edit" />} />
                    </Route>

                    <Route path="/tags">
                      <Route index element={<TagList />} />
                      <Route path="create" element={<TagCreate />} />
                      <Route path="edit/:id" element={<TagEdit />} />
                    </Route>

                    <Route path="/segments">
                      <Route index element={<SegmentList />} />
                      <Route path="create" element={<SegmentCreate />} />
                      <Route path="edit/:id" element={<SegmentEdit />} />
                      <Route path="show/:id" element={<SegmentShow />} />
                    </Route>

                    <Route path="/lists">
                      <Route index element={<ListsList />} />
                      <Route path="create" element={<ListsCreate />} />
                      <Route path="edit/:id" element={<ListsEdit />} />
                      <Route path="show/:id" element={<ListsShow />} />
                    </Route>

                    <Route
                      path="/settings/fields"
                      element={
                        <RequireCapability
                          capability="manageFields"
                          message="Field settings are app configuration."
                        />
                      }
                    >
                      <Route index element={<ManageFields />} />
                    </Route>

                    {/* Team members and pick lists are app configuration. */}
                    <Route
                      path="/settings"
                      element={
                        <RequireCapability
                          capability="admin"
                          message="Team and pick list settings are app configuration."
                        />
                      }
                    >
                      <Route path="team" element={<TeamMembersPage />} />
                      <Route path="picklists" element={<PicklistsPage />} />
                    </Route>

                    <Route path="*" element={<ErrorComponent />} />
                  </Route>
                </Routes>

                <RefineKbar />
                <UnsavedChangesDialog />
                <DocumentTitleHandler handler={() => settings?.displayName || ""}/>
              </Refine>
              <DevtoolsPanel />
            </DevtoolsProvider>
          </RefineSnackbarProvider>
    </>
  );
};

function App() {
  return (
    <BrowserRouter>
      <RefineKbarProvider>
        <ColorModeContextProvider>
          <AppSettingsProvider>
            <CssBaseline />
            <GlobalStyles
              styles={{
                html: { WebkitFontSmoothing: 'antialiased' },
                // Matches the original design reference — see
                // src/theme/crmTheme.ts. One face throughout.
                body: { fontFamily: "'IBM Plex Sans', sans-serif" },
                'h1, h2, h3, h4, h5, h6': { fontFamily: "'IBM Plex Sans', sans-serif" },
                '*::-webkit-scrollbar': { width: 8, height: 8 },
                '*::-webkit-scrollbar-track': { background: 'transparent' },
                '*::-webkit-scrollbar-thumb': {
                  background: 'rgba(0,0,0,0.18)',
                  borderRadius: 8,
                },
                '*::-webkit-scrollbar-thumb:hover': { background: 'rgba(0,0,0,0.32)' },
                '[data-theme="dark"] *::-webkit-scrollbar-thumb': {
                  background: 'rgba(255,255,255,0.18)',
                },
              }}
            />
            <AppContent />
          </AppSettingsProvider>
        </ColorModeContextProvider>
      </RefineKbarProvider>
    </BrowserRouter>
  );
}

export default App;
