/**
 * Tasks module (activities folded into tasks).
 *
 * ## The activities/tasks merge needs no registration change
 *
 * The resource entry below is unchanged: same name, same routes, same
 * `meta.tableName` alias. What changed is inside the module — the list no
 * longer pins `type='task'`, so it shows all six activity types and the type is
 * a user-driven filter. `App.tsx` needs no edit for this pass.
 *
 * ## Registering it (the coordinator owns `App.tsx`)
 *
 * Resource — note `tableName`, which aliases `tasks` onto `activities` so the
 * hidden `activities` resource keeps serving the timelines unchanged:
 *
 * ```tsx
 * {
 *   name: "tasks",
 *   list: "/tasks",
 *   create: "/tasks/create",
 *   edit: "/tasks/edit/:id",
 *   meta: {
 *     label: "Tasks",
 *     icon: <TaskAltRoundedIcon />,
 *     dataProviderName: "default",
 *     tableName: "activities",
 *     aclResource: "datatable:activities",
 *   },
 * }
 * ```
 *
 * Routes — the create/edit routes must be **children** of the list route. The
 * drawer renders through the list's `<Outlet />`, which is what keeps the list
 * mounted (filters, page, scroll position) while the drawer is open and makes
 * the browser back button close it:
 *
 * ```tsx
 * <Route path="/tasks" element={<TaskList />}>
 *   <Route path="create" element={<TaskDrawer mode="create" />} />
 *   <Route path="edit/:id" element={<TaskDrawer mode="edit" />} />
 * </Route>
 * ```
 */

export { TaskList } from "./list";
export { TaskDrawer } from "./TaskDrawer";
export type { TaskDrawerProps } from "./TaskDrawer";
export { TaskTypeChip } from "./TaskTypeChip";
export type { TaskTypeChipProps } from "./TaskTypeChip";
export { TaskTypeFilter } from "./TaskTypeFilter";
export type { TaskTypeFilterProps } from "./TaskTypeFilter";
/**
 * The type vocabulary — labels, icons, chip variants and the per-type
 * rules (`taskTypeIsScheduled`, `taskTypeIsCompletable`,
 * `taskTypeLogsByDefault`). Anything else rendering a task type should import
 * these rather than re-declaring them; two spellings of "SMS" in one app is a
 * bug even when both are correct.
 */
export * from "./taskTypes";
export type { TaskRecord, RevealedCreate } from "./types";
