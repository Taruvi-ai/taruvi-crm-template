import {
  dataProvider,
  authProvider,
  storageDataProvider,
  appDataProvider,
  userDataProvider,
  accessControlProvider,
} from "@taruvi/refine-providers";
import type {
  AccessControlProvider,
  BaseKey,
  BaseRecord,
  CanParams,
  DataProvider,
  DeleteManyParams,
  DeleteOneParams,
} from "@refinedev/core";
import { taruviClient } from "../taruviClient";

export type { UserData as TaruviUser } from "@taruvi/sdk";
export type {
  TaruviMeta,
  TaruviListResponse,
  StorageUploadVariables,
  LoginParams,
  LogoutParams,
  RegisterParams,
  FunctionMeta,
  AnalyticsMeta,
} from "@taruvi/refine-providers";

export {
  buildRefineQueryParams,
  convertRefineFilters,
  convertRefineSorters,
  convertRefinePagination,
  buildQueryString,
  REFINE_OPERATOR_MAP,
} from "@taruvi/refine-providers";

/**
 * Refine providers for Taruvi
 *
 * - taruviDataProvider (default): Database CRUD
 * - taruviStorageProvider (storage): File upload/download/delete
 * - taruviAppProvider (app): Functions, analytics, roles, settings, secrets
 * - taruviUserProvider (user): User CRUD and roles
 * - taruviAuthProvider: Authentication
 * - taruviAccessControlProvider: Cerbos permission checks
 */

const baseDataProvider = dataProvider(taruviClient);

/**
 * Tables whose rows own `activities` (tasks, calls, notes, meetings).
 *
 * `activities.record_type` / `record_id` is polymorphic with **no FK**, so the
 * database cannot cascade a delete the way it does for `contact_tags`,
 * `list_subscriptions`, `deal_contacts` and field-group entries. Without this,
 * deleting a contact, account or deal left its tasks behind as orphans pointing
 * at a record that no longer exists — while every delete dialog promises they
 * go with it.
 */
const ACTIVITY_OWNER_TYPES: Record<string, "contact" | "account" | "deal"> = {
  contacts: "contact",
  accounts: "account",
  deals: "deal",
};

/** Bulk writes over ~50 rows can 403 on Taruvi — delete in chunks. */
const ACTIVITY_DELETE_CHUNK = 50;

const deleteOwnedActivities = async (resource: string, ids: BaseKey[]) => {
  const recordType = ACTIVITY_OWNER_TYPES[resource];
  if (!recordType || ids.length === 0) return;

  try {
    const { data } = await baseDataProvider.getList<{ id: BaseKey }>({
      resource: "activities",
      filters: [
        { field: "record_type", operator: "eq", value: recordType },
        { field: "record_id", operator: "in", value: ids.map(String) },
      ],
      pagination: { currentPage: 1, pageSize: 1000 },
    });
    const activityIds = data.map((row) => row.id);

    for (let start = 0; start < activityIds.length; start += ACTIVITY_DELETE_CHUNK) {
      await baseDataProvider.deleteMany?.({
        resource: "activities",
        ids: activityIds.slice(start, start + ACTIVITY_DELETE_CHUNK),
      });
    }
  } catch (error) {
    // The record itself is already gone; a leftover activity is an orphan, not
    // a failed delete, so don't surface it as one.
    console.warn(`Could not remove activities for deleted ${resource}`, error);
  }
};

export const taruviDataProvider: DataProvider = {
  ...baseDataProvider,
  deleteOne: async <TData extends BaseRecord = BaseRecord, TVariables = unknown>(
    params: DeleteOneParams<TVariables>,
  ) => {
    const result = await baseDataProvider.deleteOne<TData, TVariables>(params);
    await deleteOwnedActivities(params.resource, [params.id]);
    return result;
  },
  deleteMany: baseDataProvider.deleteMany
    ? async <TData extends BaseRecord = BaseRecord, TVariables = unknown>(
        params: DeleteManyParams<TVariables>,
      ) => {
        const result = await baseDataProvider.deleteMany!<TData, TVariables>(params);
        await deleteOwnedActivities(params.resource, params.ids);
        return result;
      }
    : undefined,
};
export const taruviAuthProvider = authProvider(taruviClient);
export const taruviStorageProvider = storageDataProvider(taruviClient);
export const taruviAppProvider = appDataProvider(taruviClient);
export const taruviUserProvider = userDataProvider(taruviClient);

/* ------------------------------------------------------- access control */

/**
 * Refine's action verbs → the verbs the Cerbos policies are written against.
 *
 * The two vocabularies were never reconciled. Refine asks about `list`, `show`,
 * `edit` and `clone`; every `datatable:*` policy on this app enumerates
 * `read`, `create`, `update`, `delete` (see `manage_policies(action="get")`).
 * An unmapped verb matches no rule, and Cerbos denies by default — so `list`
 * came back `EFFECT_DENY` even for a role whose rule is `actions: ["*"]` and
 * should have matched anything.
 */
const CERBOS_ACTION: Record<string, string> = {
  list: "read",
  show: "read",
  create: "create",
  clone: "create",
  edit: "update",
  delete: "delete",
};

const baseAccessControlProvider = accessControlProvider(taruviClient);

/**
 * Cerbos permission checks, adapted to the policies this app actually has.
 *
 * **Why this wrapper exists.** The stock provider sends Refine's *resource name*
 * as the Cerbos resource kind — `contacts` — while the policies are keyed
 * `datatable:contacts`. It does forward `meta.aclResource` as an attribute, but
 * never uses it as the kind, so every check missed its policy and returned
 * `EFFECT_DENY`. Verified live on 2026-08-17: eleven resources, every one denied,
 * for an admin. Symptom is subtle — data still loads (the API is not gated
 * by this provider) but every create/edit/delete button silently disappears,
 * which reads as a broken UI rather than a permissions problem.
 *
 * So: translate the kind via `meta.aclResource`, translate the verb via
 * `CERBOS_ACTION`, then defer to the stock provider for batching and caching.
 *
 * **What the policies express.** Every `datatable:*` policy is a plain role
 * matrix with no record conditions (`docs/spec.md` §A): `admin`
 * may do anything; `user` has full CRUD on records and read-only access to
 * configuration tables (fields, field groups, pipelines, stages, tags, lists,
 * deal roles). Because no rule depends on record attributes, a per-resource
 * check from a button gives the same answer the API will.
 *
 * **This gates the UI, not the data.** The datatable API enforces the same
 * policies on every request; this provider only decides which controls to show.
 */
export const taruviAccessControlProvider: AccessControlProvider = {
  ...baseAccessControlProvider,
  can: async (params: CanParams) => {
    const aclResource = params.params?.resource?.meta?.aclResource as
      | string
      | undefined;

    // A resource without `meta.aclResource` has no datatable and therefore no
    // policy. Asking Cerbos about it returns DENY and hides it from the menu,
    // which is a wrong answer to a question that shouldn't be asked. Allow
    // locally; there is no data behind it to protect.
    if (!aclResource) return { can: true };

    return baseAccessControlProvider.can({
      ...params,
      resource: aclResource,
      action: CERBOS_ACTION[params.action] ?? params.action,
    });
  },
};
