import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import type { CrudFilter } from "@refinedev/core";
import {
  useCreate,
  useDelete,
  useInvalidate,
  useList,
  useNotification,
  useUpdate,
} from "@refinedev/core";
import { List } from "@refinedev/mui";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { alpha } from "@mui/material/styles";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import DialogContentText from "@mui/material/DialogContentText";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CreateNewFolderRoundedIcon from "@mui/icons-material/CreateNewFolderRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import SearchOffRoundedIcon from "@mui/icons-material/SearchOffRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";

import { taruviTokens } from "../../theme/themeOptions";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import {
  FIELD_GROUP_ENTRIES,
  type FieldGroupEntry,
} from "../../utils/fieldEntries";

import { ConfirmDialog } from "./ConfirmDialog";
import { FieldFormDialog, type FieldFormValues } from "./FieldFormDialog";
import { FieldGroupSection } from "./FieldGroupSection";
import { FieldsEmptyState } from "./FieldsEmptyState";
import { GroupFormDialog, type GroupFormValues } from "./GroupFormDialog";
import {
  FIELD_MODULES,
  FIELD_TYPES,
  type FieldDefinition,
  type FieldGroup,
  type FieldModule,
  type FieldType,
  SYSTEM_REPEATABLE_REASON,
  UNGROUPED,
  containerToGroupId,
  fieldTypeLabel,
  isFieldModule,
  isSystemField,
  moduleLabel,
  moduleNoun,
} from "./types";

const FIELDS_RESOURCE = "field_definitions";
const GROUPS_RESOURCE = "field_groups";

/**
 * Every module's field list is fetched whole rather than paged.
 *
 * Reordering rewrites `position` as the row's index inside its group, so a page
 * of rows would compute positions against a partial list and silently corrupt
 * the order of everything below it. The largest module in the seed is Contacts
 * at 109 rows and the table is small, so one request is
 * both correct and cheap. Search and the type filter still run server-side.
 */
const ALL_FIELDS_PAGE_SIZE = 300;
const ALL_GROUPS_PAGE_SIZE = 100;

const SEARCH_DEBOUNCE_MS = 400;

// Hoisted so every query input stays referentially stable across renders.
const FIELDS_PAGINATION = {
  currentPage: 1,
  pageSize: ALL_FIELDS_PAGE_SIZE,
} as const;
const GROUPS_PAGINATION = {
  currentPage: 1,
  pageSize: ALL_GROUPS_PAGE_SIZE,
} as const;
const COUNT_PAGINATION = { currentPage: 1, pageSize: 1 } as const;
const COUNT_META = { select: ["id"] } as const;
const POSITION_SORTERS = [{ field: "position", order: "asc" as const }];

type Buckets = Map<string, FieldDefinition[]>;

// Stable empty arrays — an inline `?? []` would change identity every render and
// re-run the effects that depend on the fetched rows.
const NO_FIELDS: FieldDefinition[] = [];
const NO_GROUPS: FieldGroup[] = [];

const cloneBuckets = (buckets: Buckets): Buckets =>
  new Map(Array.from(buckets, ([key, value]) => [key, [...value]]));

/** Total field count for one module — drives the tab counters. */
const useModuleFieldCount = (module: FieldModule) => {
  const filters = useMemo<CrudFilter[]>(
    () => [{ field: "module", operator: "eq", value: module }],
    [module],
  );

  const { query } = useList<FieldDefinition>({
    resource: FIELDS_RESOURCE,
    filters,
    pagination: COUNT_PAGINATION,
    meta: COUNT_META,
  });

  return query.data?.total;
};

/** Stored `field_group_entries` for one group — same count-only idiom. */
const useGroupEntryCount = (groupId: string | null, enabled: boolean) => {
  const filters = useMemo<CrudFilter[]>(
    () => [{ field: "field_group_id", operator: "eq", value: groupId ?? "" }],
    [groupId],
  );

  const active = enabled && Boolean(groupId);

  const { query } = useList<FieldGroupEntry>({
    resource: FIELD_GROUP_ENTRIES,
    filters,
    pagination: COUNT_PAGINATION,
    meta: COUNT_META,
    queryOptions: { enabled: active },
  });

  return {
    count: active ? query.data?.total : undefined,
    // `isLoading` is `isPending && isFetching`, so a disabled query reads false —
    // which is what we want: "not loading, just not asked".
    isLoading: active && query.isLoading,
  };
};

/**
 * Invisible per-group probe that reports its entry count upward.
 *
 * Hooks can't be called in a loop, and the counts are needed in the parent (to
 * gate delete), not just where they're displayed — so each candidate group gets
 * one mounted probe. Cost is one `pageSize: 1` request per *candidate* group,
 * and candidates are only groups that are or once were repeatable, so this is
 * typically zero. The edit dialog's own count query has an identical react-query
 * key and therefore shares this request rather than adding one.
 */
const GroupEntryCountProbe = ({
  groupId,
  onCount,
}: {
  groupId: string;
  onCount: (groupId: string, total: number | undefined) => void;
}) => {
  const { count } = useGroupEntryCount(groupId, true);

  useEffect(() => {
    onCount(groupId, count);
  }, [groupId, count, onCount]);

  return null;
};

export const ManageFields = () => {
  const invalidate = useInvalidate();
  const { open: notify } = useNotification();

  const [searchParams, setSearchParams] = useSearchParams();
  const moduleParam = searchParams.get("module");
  const module: FieldModule = isFieldModule(moduleParam) ? moduleParam : "contact";
  const typeFilter = (searchParams.get("type") ?? "") as FieldType | "";

  // ---------------------------------------------------------------- search --
  const [searchInput, setSearchInput] = useState(() => searchParams.get("q") ?? "");
  const [search, setSearch] = useState(searchInput);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (search.trim()) next.set("q", search.trim());
        else next.delete("q");
        return next;
      },
      { replace: true },
    );
  }, [search, setSearchParams]);

  const setParam = useCallback(
    (key: string, value: string | null) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      });
    },
    [setSearchParams],
  );

  // ----------------------------------------------------------------- data --
  const groupFilters = useMemo<CrudFilter[]>(
    () => [{ field: "module", operator: "eq", value: module }],
    [module],
  );

  const { query: groupsQuery } = useList<FieldGroup>({
    resource: GROUPS_RESOURCE,
    filters: groupFilters,
    sorters: POSITION_SORTERS,
    pagination: GROUPS_PAGINATION,
  });

  const fieldFilters = useMemo<CrudFilter[]>(() => {
    const filters: CrudFilter[] = [
      { field: "module", operator: "eq", value: module },
    ];
    if (typeFilter) {
      filters.push({ field: "field_type", operator: "eq", value: typeFilter });
    }
    if (search.trim()) {
      // Full-text search — `field_definitions` declares search_fields
      // (label weight A, field_key weight B).
      filters.push({ field: "search", operator: "eq", value: search.trim() });
    }
    return filters;
  }, [module, typeFilter, search]);

  const { query: fieldsQuery } = useList<FieldDefinition>({
    resource: FIELDS_RESOURCE,
    filters: fieldFilters,
    sorters: POSITION_SORTERS,
    pagination: FIELDS_PAGINATION,
  });

  // Read straight off the query cache rather than the derived `result` object:
  // the cached payload keeps its identity between renders, which is what lets
  // the optimistic-order effect below fire only on genuinely new rows.
  const groups = useMemo(
    () => groupsQuery.data?.data ?? NO_GROUPS,
    [groupsQuery.data],
  );
  const fields = useMemo(
    () => fieldsQuery.data?.data ?? NO_FIELDS,
    [fieldsQuery.data],
  );
  const totalShown = fieldsQuery.data?.total ?? fields.length;

  const accountCount = useModuleFieldCount("account");
  const contactCount = useModuleFieldCount("contact");
  const dealCount = useModuleFieldCount("deal");
  const moduleCounts: Record<FieldModule, number | undefined> = {
    account: accountCount,
    contact: contactCount,
    deal: dealCount,
  };

  const isLoading = groupsQuery.isLoading || fieldsQuery.isLoading;
  const isRefetching =
    !isLoading && (groupsQuery.isFetching || fieldsQuery.isFetching);
  const isError = groupsQuery.isError || fieldsQuery.isError;

  // -------------------------------------------------------------- buckets --
  const serverBuckets = useMemo<Buckets>(() => {
    const buckets: Buckets = new Map();
    groups.forEach((group) => buckets.set(group.id, []));
    buckets.set(UNGROUPED, []);

    fields.forEach((field) => {
      const key =
        field.group_id && buckets.has(field.group_id) ? field.group_id : UNGROUPED;
      buckets.get(key)?.push(field);
    });

    buckets.forEach((list) =>
      list.sort(
        (a, b) => a.position - b.position || a.label.localeCompare(b.label),
      ),
    );
    return buckets;
  }, [groups, fields]);

  /** Optimistic order held while a reorder is in flight; `null` = show server. */
  const [draftBuckets, setDraftBuckets] = useState<Buckets | null>(null);
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);

  const draftRef = useRef<Buckets | null>(null);
  draftRef.current = draftBuckets;

  const activeRef = useRef<string | null>(null);
  activeRef.current = activeFieldId;

  const savingRef = useRef(false);
  savingRef.current = savingOrder;

  // Drop the optimistic order once fresh server rows land — but never mid-drag
  // and never while the writes are still going out.
  useEffect(() => {
    if (activeRef.current == null && !savingRef.current) setDraftBuckets(null);
  }, [fields]);

  const buckets = draftBuckets ?? serverBuckets;

  const containerOrder = useMemo(
    () => [...groups.map((g) => g.id), UNGROUPED],
    [groups],
  );

  const activeField = useMemo(
    () => fields.find((f) => f.id === activeFieldId) ?? null,
    [fields, activeFieldId],
  );

  /**
   * Front-runs the `field_definitions(module, field_key)` unique
   * index so a clash is caught before the round-trip. It only covers the rows
   * currently loaded, so a clash hidden behind an active search still comes back
   * from the server — `FieldFormDialog` recognises that error and reports it the
   * same way.
   */
  const existingKeys = useMemo(
    () => new Set(fields.map((f) => f.field_key)),
    [fields],
  );

  // ------------------------------------------------------- repeatable groups --
  const repeatableContainerIds = useMemo(
    () => new Set(groups.filter((g) => g.is_repeatable).map((g) => g.id)),
    [groups],
  );

  /**
   * Which groups are worth a count query.
   *
   * Only a group that is — or once was — repeatable can own `field_group_entries`
   * rows; nothing writes them for a plain group. `item_label` survives an
   * un-mark precisely so a turned-off group stays identifiable here, which is
   * what makes the "hidden entries" warning and the delete gate possible without
   * probing every group on the tab.
   */
  const countedGroupIds = useMemo(
    () => groups.filter((g) => g.is_repeatable || g.item_label).map((g) => g.id),
    [groups],
  );

  const [entryCounts, setEntryCounts] = useState<
    Record<string, number | undefined>
  >({});

  const handleEntryCount = useCallback(
    (groupId: string, total: number | undefined) => {
      setEntryCounts((prev) =>
        prev[groupId] === total ? prev : { ...prev, [groupId]: total },
      );
    },
    [],
  );

  // ------------------------------------------------------- reorder gating --
  const filtersActive = Boolean(search.trim() || typeFilter);
  const reorderEnabled = !filtersActive && !savingOrder && !isLoading;
  const reorderDisabledReason = savingOrder
    ? "Saving the new order…"
    : "Clear the search and type filter to reorder fields.";

  // ------------------------------------------------------------ mutations --
  const { mutateAsync: createRecord } = useCreate();
  const { mutateAsync: updateRecord } = useUpdate();
  const { mutateAsync: deleteRecord } = useDelete();

  const refresh = useCallback(async () => {
    await invalidate({ resource: FIELDS_RESOURCE, invalidates: ["list"] });
    await invalidate({ resource: GROUPS_RESOURCE, invalidates: ["list"] });
  }, [invalidate]);

  /**
   * Rewrites `position` (and `group_id`) for every row in the touched
   * containers whose stored value no longer matches its index.
   */
  const persistOrder = useCallback(
    async (containerIds: string[], map: Buckets) => {
      const updates: Array<{ id: string; values: Record<string, unknown> }> = [];

      new Set(containerIds).forEach((containerId) => {
        const groupId = containerToGroupId(containerId);
        map.get(containerId)?.forEach((field, index) => {
          if (field.position !== index || (field.group_id ?? null) !== groupId) {
            updates.push({
              id: field.id,
              values: withUpdatedAt({ position: index, group_id: groupId }),
            });
          }
        });
      });

      if (updates.length === 0) {
        setDraftBuckets(null);
        return;
      }

      setSavingOrder(true);
      savingRef.current = true;
      try {
        for (const update of updates) {
          await updateRecord({
            resource: FIELDS_RESOURCE,
            id: update.id,
            values: update.values,
            // One summary toast for the whole reorder, and one refetch at the
            // end — not one of each per row.
            successNotification: false,
            errorNotification: false,
            invalidates: [],
          });
        }
        notify?.({
          type: "success",
          message: `Field order updated for ${moduleLabel(module)}.`,
        });
      } catch (err) {
        notify?.({
          type: "error",
          message: "Couldn't save the new field order",
          // Rows are written one at a time, so some may have moved before this
          // failed. The list is reloaded below and shows what actually stuck.
          description:
            err instanceof Error
              ? `${err.message} The list has been reloaded — check the order and try again.`
              : "The list has been reloaded — check the order and try again.",
        });
        setDraftBuckets(null);
      } finally {
        savingRef.current = false;
        setSavingOrder(false);
        await refresh();
      }
    },
    [updateRecord, notify, module, refresh],
  );

  // ------------------------------------------------------------ drag & drop --
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findContainer = useCallback(
    (id: string, map: Buckets): string | null => {
      if (map.has(id)) return id;
      for (const [containerId, list] of map) {
        if (list.some((field) => field.id === id)) return containerId;
      }
      return null;
    },
    [],
  );

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    setActiveFieldId(id);
    activeRef.current = id;
    setDraftBuckets(cloneBuckets(buckets));
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    const draggedIsSystem = fields.some(
      (f) => f.id === activeId && isSystemField(f),
    );

    setDraftBuckets((prev) => {
      const current = prev ?? serverBuckets;
      const from = findContainer(activeId, current);
      const to = findContainer(overId, current);
      if (!from || !to || from === to) return prev;

      // Guard 3a of 4. Silent here on purpose — dragover fires
      // continuously, so the toast belongs on drop, not on hover.
      if (draggedIsSystem && repeatableContainerIds.has(to)) return prev;

      const next = cloneBuckets(current);
      const fromList = next.get(from);
      const toList = next.get(to);
      if (!fromList || !toList) return prev;

      const activeIndex = fromList.findIndex((f) => f.id === activeId);
      if (activeIndex < 0) return prev;
      const [moved] = fromList.splice(activeIndex, 1);

      const overIndex = toList.findIndex((f) => f.id === overId);
      toList.splice(overIndex >= 0 ? overIndex : toList.length, 0, moved);
      return next;
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveFieldId(null);
    activeRef.current = null;

    const current = draftRef.current ?? serverBuckets;
    if (!over) {
      setDraftBuckets(null);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    const from = findContainer(activeId, current);
    const to = findContainer(overId, current) ?? from;
    if (!from || !to) {
      setDraftBuckets(null);
      return;
    }

    // Guard 3b of 4: revert the optimistic order outright and say
    // why, rather than let a system field land in an entry table.
    const dragged = fields.find((f) => f.id === activeId) ?? null;
    if (from !== to && dragged && isSystemField(dragged) && repeatableContainerIds.has(to)) {
      setDraftBuckets(null);
      notify?.({
        type: "error",
        message: `“${dragged.label}” can't go in a group that holds multiple entries`,
        description: SYSTEM_REPEATABLE_REASON,
      });
      return;
    }

    const next = cloneBuckets(current);
    if (from === to && activeId !== overId) {
      const list = next.get(from) ?? [];
      const oldIndex = list.findIndex((f) => f.id === activeId);
      const newIndex = list.findIndex((f) => f.id === overId);
      if (oldIndex >= 0 && newIndex >= 0) {
        next.set(from, arrayMove(list, oldIndex, newIndex));
      }
    }

    setDraftBuckets(next);
    void persistOrder([from, to], next);
  };

  const handleDragCancel = () => {
    setActiveFieldId(null);
    activeRef.current = null;
    setDraftBuckets(null);
  };

  /** Keyboard / touch alternative to dragging within a group. */
  const handleMoveField = (field: FieldDefinition, delta: -1 | 1) => {
    const containerId = findContainer(field.id, buckets);
    if (!containerId) return;
    const list = buckets.get(containerId) ?? [];
    const index = list.findIndex((f) => f.id === field.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= list.length) return;

    const next = cloneBuckets(buckets);
    next.set(containerId, arrayMove(list, index, target));
    setDraftBuckets(next);
    void persistOrder([containerId], next);
  };

  // ------------------------------------------------------------- group UI --
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const toggleExpanded = (containerId: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(containerId)) next.delete(containerId);
      else next.add(containerId);
      return next;
    });

  // --------------------------------------------------------------- dialogs --
  const [fieldDialog, setFieldDialog] = useState<{
    open: boolean;
    mode: "create" | "edit";
    field: FieldDefinition | null;
    container: string;
  }>({ open: false, mode: "create", field: null, container: UNGROUPED });

  const [groupDialog, setGroupDialog] = useState<{
    open: boolean;
    mode: "create" | "edit";
    group: FieldGroup | null;
  }>({ open: false, mode: "create", group: null });

  const [deleteFieldTarget, setDeleteFieldTarget] =
    useState<FieldDefinition | null>(null);
  const [hideFieldTarget, setHideFieldTarget] = useState<FieldDefinition | null>(
    null,
  );
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<FieldGroup | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  // The repeatable toggle can only be flipped off against a *known* count, so
  // the group being edited gets its own live count while the dialog is open.
  const dialogGroup = groupDialog.group;
  const { count: dialogEntryCount, isLoading: dialogEntryCountLoading } =
    useGroupEntryCount(
      dialogGroup?.id ?? null,
      groupDialog.open && Boolean(dialogGroup?.is_repeatable),
    );

  const dialogSystemFieldLabels = useMemo(
    () =>
      dialogGroup
        ? (buckets.get(dialogGroup.id) ?? [])
            .filter(isSystemField)
            .map((f) => f.label)
        : [],
    [dialogGroup, buckets],
  );

  const submitField = async (values: FieldFormValues) => {
    const targetContainer = values.group_container;
    const targetGroupId = containerToGroupId(targetContainer);
    const targetIsRepeatable =
      targetGroupId != null && repeatableContainerIds.has(targetGroupId);

    // Guard 4 of 4 — the write path itself. The dialog already
    // disables the option; this is what holds if the groups list went stale
    // while the dialog was open. Thrown so `FieldFormDialog` shows it inline.
    if (targetIsRepeatable && fieldDialog.field && isSystemField(fieldDialog.field)) {
      throw new Error(SYSTEM_REPEATABLE_REASON);
    }

    if (fieldDialog.mode === "create") {
      const position = (buckets.get(targetContainer) ?? []).length;
      await createRecord({
        resource: FIELDS_RESOURCE,
        values: {
          module,
          group_id: targetGroupId,
          field_key: values.field_key,
          // Anything created here is custom: jsonb-backed and removable.
          source: "custom",
          storage: "jsonb",
          column_name: null,
          label: values.label,
          merge_tag: values.merge_tag,
          field_type: values.field_type,
          options: values.options,
          is_enabled: values.is_enabled,
          is_required: values.is_required,
          is_deletable: true,
          position,
        },
        successNotification: {
          type: "success",
          message: `“${values.label}” added to ${moduleLabel(module)} fields.`,
        },
        // Surfaced inline on the form instead, so the duplicate-key case can
        // point at the field that caused it.
        errorNotification: false,
      });
    } else {
      const field = fieldDialog.field;
      if (!field) return;

      const groupChanged = (field.group_id ?? null) !== targetGroupId;
      const patch: Record<string, unknown> = {
        label: values.label,
        group_id: targetGroupId,
        is_required: values.is_required,
        is_enabled: values.is_enabled,
      };
      // `field_key`, `merge_tag`, `column_name`, `storage` and `source` are
      // never editable — changing the key would strand stored values. Type and
      // choices are custom-only.
      if (field.source === "custom") {
        patch.field_type = values.field_type;
        patch.options = values.options;
      }
      if (groupChanged) {
        patch.position = (buckets.get(targetContainer) ?? []).length;
        // A merge tag has no single value once a record can hold several of
        // these, so moving a field into a repeatable group clears it (precedent
        // `DLN`). The `field_key` is *not* re-prefixed —
        // renaming a key would strand every value already stored under it.
        if (targetIsRepeatable && field.merge_tag) patch.merge_tag = null;
      }

      await updateRecord({
        resource: FIELDS_RESOURCE,
        id: field.id,
        values: withUpdatedAt(patch),
        successNotification: {
          type: "success",
          message: `“${values.label}” updated for everyone.`,
        },
        errorNotification: false,
      });
    }

    setFieldDialog((d) => ({ ...d, open: false }));
    await refresh();
  };

  const submitGroup = async (values: GroupFormValues) => {
    const { name, is_repeatable, item_label } = values;

    if (groupDialog.mode === "create") {
      await createRecord({
        resource: GROUPS_RESOURCE,
        values: {
          module,
          name,
          position: groups.length,
          is_repeatable,
          item_label,
          // `max_entries` is deliberately left to its NULL default — unlimited.
          // Nothing enforces it server-side yet.
        },
        successNotification: {
          type: "success",
          message: is_repeatable
            ? `“${name}” added to ${moduleLabel(module)} — each record can hold several ${item_label ?? "items"} entries.`
            : `“${name}” group added to ${moduleLabel(module)}.`,
        },
        errorNotification: false,
      });
    } else if (groupDialog.group) {
      const was = groupDialog.group;
      const flagChanged = was.is_repeatable !== is_repeatable;
      await updateRecord({
        resource: GROUPS_RESOURCE,
        id: was.id,
        values: withUpdatedAt({ name, is_repeatable, item_label }),
        successNotification: {
          type: "success",
          message: flagChanged
            ? is_repeatable
              ? `“${name}” now holds multiple entries — every ${moduleNoun(module)} record gets an “Add ${item_label ?? "item"}” button.`
              : `“${name}” no longer holds multiple entries. Saved entries are hidden, not deleted.`
            : `“${name}” updated for everyone.`,
        },
        errorNotification: false,
      });
    }
    setGroupDialog((d) => ({ ...d, open: false }));
    await refresh();
  };

  const handleMoveGroup = async (group: FieldGroup, delta: -1 | 1) => {
    const index = groups.findIndex((g) => g.id === group.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= groups.length) return;

    const reordered = arrayMove(groups, index, target);
    setPending(true);
    try {
      for (const [position, item] of reordered.entries()) {
        if (item.position === position) continue;
        await updateRecord({
          resource: GROUPS_RESOURCE,
          id: item.id,
          values: withUpdatedAt({ position }),
          successNotification: false,
          errorNotification: false,
          invalidates: [],
        });
      }
      notify?.({ type: "success", message: "Group order updated." });
    } catch (err) {
      notify?.({
        type: "error",
        message: "Couldn't save the new group order",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setPending(false);
      await refresh();
    }
  };

  const confirmDeleteField = async () => {
    const field = deleteFieldTarget;
    if (!field) return;
    setPending(true);
    try {
      await deleteRecord({
        resource: FIELDS_RESOURCE,
        id: field.id,
        successNotification: {
          type: "success",
          message: `“${field.label}” removed from ${moduleLabel(module)} fields.`,
        },
        errorNotification: {
          type: "error",
          message: `Couldn't delete “${field.label}”`,
        },
      });
      setDeleteFieldTarget(null);
      await refresh();
    } finally {
      setPending(false);
    }
  };

  const confirmHideField = async () => {
    const field = hideFieldTarget;
    if (!field) return;
    setPending(true);
    try {
      await updateRecord({
        resource: FIELDS_RESOURCE,
        id: field.id,
        values: withUpdatedAt({ is_enabled: false }),
        successNotification: {
          type: "success",
          message: `“${field.label}” is now hidden for everyone.`,
        },
        errorNotification: {
          type: "error",
          message: `Couldn't hide “${field.label}”`,
        },
      });
      setHideFieldTarget(null);
      await refresh();
    } finally {
      setPending(false);
    }
  };

  const handleToggleFieldEnabled = async (
    field: FieldDefinition,
    nextEnabled: boolean,
  ) => {
    if (!nextEnabled) {
      // Hiding removes the field from every record — confirm it.
      setHideFieldTarget(field);
      return;
    }
    setPending(true);
    try {
      await updateRecord({
        resource: FIELDS_RESOURCE,
        id: field.id,
        values: withUpdatedAt({ is_enabled: true }),
        successNotification: {
          type: "success",
          message: `“${field.label}” is visible again on every ${moduleNoun(module)} record.`,
        },
        errorNotification: {
          type: "error",
          message: `Couldn't show “${field.label}”`,
        },
      });
    } catch {
      // Already surfaced through the notification provider.
    } finally {
      setPending(false);
      await refresh();
    }
  };

  const confirmDeleteGroup = async () => {
    const group = deleteGroupTarget;
    if (!group) return;
    const orphans = buckets.get(group.id) ?? [];
    const ungroupedBase = (buckets.get(UNGROUPED) ?? []).length;

    setPending(true);
    try {
      // Move the fields out explicitly rather than letting the FK's ON DELETE
      // SET NULL do it silently — this also gives them sane trailing positions.
      for (const [offset, field] of orphans.entries()) {
        await updateRecord({
          resource: FIELDS_RESOURCE,
          id: field.id,
          values: withUpdatedAt({
            group_id: null,
            position: ungroupedBase + offset,
          }),
          successNotification: false,
          errorNotification: false,
          invalidates: [],
        });
      }
      await deleteRecord({
        resource: GROUPS_RESOURCE,
        id: group.id,
        successNotification: {
          type: "success",
          message: orphans.length
            ? `“${group.name}” deleted. ${orphans.length} ${orphans.length === 1 ? "field" : "fields"} moved to Ungrouped.`
            : `“${group.name}” deleted.`,
        },
        errorNotification: {
          type: "error",
          message: `Couldn't delete “${group.name}”`,
        },
      });
      setDeleteGroupTarget(null);
    } catch (err) {
      notify?.({
        type: "error",
        message: `Couldn't delete “${group.name}”`,
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setPending(false);
      await refresh();
    }
  };

  const handleCopyMergeTag = async (field: FieldDefinition) => {
    if (!field.merge_tag) return;
    try {
      await navigator.clipboard.writeText(field.merge_tag);
      notify?.({ type: "success", message: `${field.merge_tag} copied.` });
    } catch {
      notify?.({
        type: "error",
        message: "Couldn't copy the merge tag",
        description: "Select the tag and copy it manually.",
      });
    }
  };

  // ----------------------------------------------------------- type filter --
  const [typeMenuAnchor, setTypeMenuAnchor] = useState<HTMLElement | null>(null);

  // ------------------------------------------------------------- rendering --
  const emptyState = (() => {
    if (isError) {
      return (
        <FieldsEmptyState
          icon={ErrorRoundedIcon}
          iconColor="error"
          variant="alert"
          heading="Unable to load fields"
          body="The field list didn't come back from the server."
          cta={
            <Button
              variant="contained"
              onClick={() => {
                void fieldsQuery.refetch();
                void groupsQuery.refetch();
              }}
            >
              Try again
            </Button>
          }
        />
      );
    }
    if (fields.length > 0) return null;
    if (search.trim()) {
      return (
        <FieldsEmptyState
          icon={SearchOffRoundedIcon}
          heading="No fields match your search"
          body={`Nothing in ${moduleLabel(module)} matches “${search.trim()}”.`}
          cta={
            <Button
              variant="outlined"
              onClick={() => {
                setSearchInput("");
                setSearch("");
              }}
            >
              Clear search
            </Button>
          }
        />
      );
    }
    if (typeFilter) {
      return (
        <FieldsEmptyState
          icon={FilterListRoundedIcon}
          heading="No fields of that type"
          body={`${moduleLabel(module)} has no ${fieldTypeLabel(typeFilter).toLowerCase()} fields.`}
          cta={
            <Button variant="outlined" onClick={() => setParam("type", null)}>
              Clear all filters
            </Button>
          }
        />
      );
    }
    if (groups.length === 0) {
      return (
        <FieldsEmptyState
          icon={FolderOpenRoundedIcon}
          heading={`No ${moduleNoun(module)} fields yet`}
          body={`Fields decide what everyone sees on a ${moduleNoun(module)} record. Start with a group, then add fields to it.`}
          cta={
            <Stack direction="row" spacing={1} justifyContent="center">
              <Button
                variant="outlined"
                startIcon={<CreateNewFolderRoundedIcon />}
                onClick={() =>
                  setGroupDialog({ open: true, mode: "create", group: null })
                }
              >
                Add group
              </Button>
              <Button
                variant="contained"
                startIcon={<AddRoundedIcon />}
                onClick={() =>
                  setFieldDialog({
                    open: true,
                    mode: "create",
                    field: null,
                    container: UNGROUPED,
                  })
                }
              >
                Add field
              </Button>
            </Stack>
          }
        />
      );
    }
    return null;
  })();

  const ungroupedFields = buckets.get(UNGROUPED) ?? [];
  const visibleContainers = containerOrder.filter(
    (containerId) =>
      containerId !== UNGROUPED ||
      ungroupedFields.length > 0 ||
      groups.length === 0,
  );

  const dragActive = activeFieldId !== null;

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <List
        resource={FIELDS_RESOURCE}
        canCreate={false}
        title={
          <Typography variant="h2" component="h1">
            Manage Fields
          </Typography>
        }
        headerButtons={
          <Stack direction="row" spacing={1}>
            <Button
              variant="outlined"
              startIcon={<CreateNewFolderRoundedIcon />}
              onClick={() =>
                setGroupDialog({ open: true, mode: "create", group: null })
              }
            >
              Add group
            </Button>
            <Button
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={() =>
                setFieldDialog({
                  open: true,
                  mode: "create",
                  field: null,
                  container: containerOrder[0] ?? UNGROUPED,
                })
              }
            >
              Add field
            </Button>
          </Stack>
        }
      >
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Fields decide what every user sees on a record. Renaming, hiding or
          reordering one changes it for all of them.
        </Typography>

        <Tabs
          value={module}
          onChange={(_e, value: FieldModule) => setParam("module", value)}
          aria-label="Field module"
          sx={{ mb: 2 }}
        >
          {FIELD_MODULES.map((m) => (
            <Tab
              key={m.value}
              value={m.value}
              id={`field-module-tab-${m.value}`}
              aria-controls="field-module-panel"
              label={
                moduleCounts[m.value] === undefined
                  ? m.label
                  : `${m.label} (${moduleCounts[m.value]})`
              }
            />
          ))}
        </Tabs>

        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.5}
          alignItems={{ xs: "stretch", sm: "center" }}
          sx={{ mb: 2, flexWrap: "wrap", rowGap: 1.5 }}
        >
          <TextField
            size="small"
            label="Search fields"
            placeholder="Search by label or field key…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            sx={{ width: { xs: "100%", sm: 300 } }}
            slotProps={{
              inputLabel: { shrink: true },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon aria-hidden="true" fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: searchInput ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Clear search"
                      onClick={() => {
                        setSearchInput("");
                        setSearch("");
                      }}
                    >
                      <CloseRoundedIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
              },
            }}
          />

          <Button
            variant="outlined"
            startIcon={<FilterListRoundedIcon />}
            aria-haspopup="menu"
            aria-expanded={Boolean(typeMenuAnchor)}
            onClick={(e) => setTypeMenuAnchor(e.currentTarget)}
          >
            {typeFilter ? `Type: ${fieldTypeLabel(typeFilter)}` : "Type"}
          </Button>
          <Menu
            anchorEl={typeMenuAnchor}
            open={Boolean(typeMenuAnchor)}
            onClose={() => setTypeMenuAnchor(null)}
          >
            <MenuItem
              selected={!typeFilter}
              onClick={() => {
                setParam("type", null);
                setTypeMenuAnchor(null);
              }}
            >
              All types
            </MenuItem>
            {FIELD_TYPES.map((t) => (
              <MenuItem
                key={t.value}
                selected={typeFilter === t.value}
                onClick={() => {
                  setParam("type", t.value);
                  setTypeMenuAnchor(null);
                }}
              >
                {t.label}
              </MenuItem>
            ))}
          </Menu>

          <Box sx={{ flex: 1 }} />

          <Typography
            variant="body2"
            color="text.secondary"
            aria-live="polite"
            sx={{ whiteSpace: "nowrap" }}
          >
            {isLoading
              ? "Loading fields…"
              : `${totalShown} ${totalShown === 1 ? "field" : "fields"}`}
          </Typography>
        </Stack>

        {typeFilter ? (
          <Box sx={{ mb: 1.5 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <Chip
                variant="outlined"
                color="primary"
                label={`Type: ${fieldTypeLabel(typeFilter)}`}
                onDelete={() => setParam("type", null)}
                deleteIcon={<CloseRoundedIcon aria-label="Remove type filter" />}
              />
              <Button
                size="small"
                variant="text"
                onClick={() => setParam("type", null)}
              >
                Clear all
              </Button>
            </Stack>
          </Box>
        ) : null}

        {filtersActive && !isLoading && fields.length > 0 ? (
          <Alert severity="info" sx={{ mb: 2 }}>
            Reordering is off while a search or type filter is active — positions
            would be written against a partial list. Clear them to drag fields.
          </Alert>
        ) : null}

        <Box
          id="field-module-panel"
          role="tabpanel"
          aria-labelledby={`field-module-tab-${module}`}
          aria-busy={isLoading || savingOrder || pending}
          sx={{ position: "relative" }}
        >
          {/* Headless — one count query per group that is (or once was)
              repeatable, feeding the delete gate and the orphan warning. */}
          {countedGroupIds.map((id) => (
            <GroupEntryCountProbe
              key={id}
              groupId={id}
              onCount={handleEntryCount}
            />
          ))}

          {isLoading ? (
            <Stack spacing={1.5}>
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} variant="rounded" height={160} />
              ))}
            </Stack>
          ) : emptyState ? (
            emptyState
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragEnd={handleDragEnd}
              onDragCancel={handleDragCancel}
            >
              {visibleContainers.map((containerId, index) => {
                const group =
                  containerId === UNGROUPED
                    ? null
                    : groups.find((g) => g.id === containerId) ?? null;
                return (
                  <FieldGroupSection
                    key={containerId}
                    containerId={containerId}
                    group={group}
                    fields={buckets.get(containerId) ?? []}
                    // A collapsed group can't receive a drop, so everything
                    // opens for the duration of a drag.
                    expanded={dragActive || !collapsed.has(containerId)}
                    onToggleExpanded={toggleExpanded}
                    reorderEnabled={reorderEnabled}
                    reorderDisabledReason={reorderDisabledReason}
                    isFirstGroup={index === 0}
                    isLastGroup={index === groups.length - 1}
                    entryCount={group ? entryCounts[group.id] : undefined}
                    onAddField={(container) =>
                      setFieldDialog({
                        open: true,
                        mode: "create",
                        field: null,
                        container,
                      })
                    }
                    onEditGroup={(g) =>
                      setGroupDialog({ open: true, mode: "edit", group: g })
                    }
                    onMoveGroup={(g, delta) => void handleMoveGroup(g, delta)}
                    onDeleteGroup={setDeleteGroupTarget}
                    onEditField={(field) =>
                      setFieldDialog({
                        open: true,
                        mode: "edit",
                        field,
                        container: field.group_id ?? UNGROUPED,
                      })
                    }
                    onDeleteField={setDeleteFieldTarget}
                    onToggleFieldEnabled={(field, next) =>
                      void handleToggleFieldEnabled(field, next)
                    }
                    onMoveField={handleMoveField}
                    onCopyMergeTag={(field) => void handleCopyMergeTag(field)}
                  />
                );
              })}

              <DragOverlay>
                {activeField ? (
                  <Paper
                    elevation={0}
                    sx={{
                      px: 2,
                      py: 1,
                      boxShadow: taruviTokens.shadow.card,
                      borderRadius: `${taruviTokens.radius.lg}px`,
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {activeField.label}
                    </Typography>
                  </Paper>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}

          {(isRefetching || savingOrder || pending) && !isLoading ? (
            <Box
              aria-hidden="true"
              sx={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "center",
                pt: 6,
                bgcolor: (theme) => alpha(theme.palette.background.paper, 0.55),
                pointerEvents: "none",
              }}
            >
              <CircularProgress />
            </Box>
          ) : null}
        </Box>
      </List>

      <FieldFormDialog
        open={fieldDialog.open}
        mode={fieldDialog.mode}
        module={module}
        field={fieldDialog.field}
        groups={groups}
        existingKeys={existingKeys}
        defaultGroupContainer={fieldDialog.container}
        onClose={() => setFieldDialog((d) => ({ ...d, open: false }))}
        onSubmit={submitField}
      />

      <GroupFormDialog
        open={groupDialog.open}
        mode={groupDialog.mode}
        module={module}
        group={groupDialog.group}
        existingNames={
          new Set(
            groups
              .filter((g) => g.id !== groupDialog.group?.id)
              .map((g) => g.name.toLowerCase()),
          )
        }
        systemFieldLabels={dialogSystemFieldLabels}
        entryCount={dialogEntryCount}
        entryCountLoading={dialogEntryCountLoading}
        onClose={() => setGroupDialog((d) => ({ ...d, open: false }))}
        onSubmit={submitGroup}
      />

      <ConfirmDialog
        open={Boolean(deleteFieldTarget)}
        title={`Delete ${deleteFieldTarget?.label ?? "field"}?`}
        confirmLabel="Delete field"
        confirmIcon={<DeleteRoundedIcon />}
        loading={pending}
        onCancel={() => setDeleteFieldTarget(null)}
        onConfirm={() => void confirmDeleteField()}
      >
        <DialogContentText>
          <strong>“{deleteFieldTarget?.label}”</strong> will be removed from every{" "}
          {moduleNoun(module)} record. Any values already saved
          under <code>{deleteFieldTarget?.field_key}</code> stay in the database
          but become unreachable — nothing in the app will read or display them
          again. This action cannot be undone.
        </DialogContentText>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(hideFieldTarget)}
        title={`Hide ${hideFieldTarget?.label ?? "field"} from everyone?`}
        confirmLabel="Hide field"
        // Reversible — the values survive and come back when it's shown again —
        // so it doesn't take the `error` treatment reserved for data loss.
        confirmColor="primary"
        confirmIcon={<VisibilityOffRoundedIcon />}
        loading={pending}
        onCancel={() => setHideFieldTarget(null)}
        onConfirm={() => void confirmHideField()}
      >
        <DialogContentText>
          <strong>“{hideFieldTarget?.label}”</strong> will disappear from every{" "}
          {moduleNoun(module)} record for every user. Saved values
          are kept and reappear if you show the field again.
        </DialogContentText>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(deleteGroupTarget)}
        title={`Delete the ${deleteGroupTarget?.name ?? ""} group?`}
        confirmLabel="Delete group"
        confirmIcon={<DeleteRoundedIcon />}
        loading={pending}
        onCancel={() => setDeleteGroupTarget(null)}
        onConfirm={() => void confirmDeleteGroup()}
      >
        <DialogContentText>
          {(() => {
            const count = deleteGroupTarget
              ? (buckets.get(deleteGroupTarget.id) ?? []).length
              : 0;
            return count > 0
              ? `The group heading “${deleteGroupTarget?.name}” is removed and its ${count} ${count === 1 ? "field moves" : "fields move"} to Ungrouped — no fields and no saved values are deleted. This action cannot be undone.`
              : `The group heading “${deleteGroupTarget?.name}” is removed. It holds no fields. This action cannot be undone.`;
          })()}
        </DialogContentText>
      </ConfirmDialog>
    </Box>
  );
};
