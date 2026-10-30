/**
 * Lists module — subscription / consent channels.
 *
 * Register with:
 *
 * ```tsx
 * {
 *   name: "lists",
 *   list: "/lists",
 *   create: "/lists/create",
 *   edit: "/lists/edit/:id",
 *   show: "/lists/show/:id",
 *   meta: { label: "Lists", dataProviderName: "default", canDelete: true },
 * }
 * ```
 */
export { ListsList } from "./list";
export { ListsShow } from "./show";
export { ListsCreate } from "./create";
export { ListsEdit } from "./edit";
export type {
  ListRecord,
  ListSubscriptionRecord,
  MarketingChannel,
  SubscriptionStatus,
} from "./types";
