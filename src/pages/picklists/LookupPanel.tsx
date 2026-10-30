import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  useCreate,
  useDelete,
  useInvalidate,
  useNotification,
  useUpdate,
  type HttpError,
} from "@refinedev/core";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ErrorRoundedIcon from "@mui/icons-material/ErrorRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useLookup, type DealOutcome, type LookupItem } from "../../hooks/useLookup";
import { useResourceAccess } from "../../hooks/useResourceAccess";
import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { OUTCOME_OPTIONS, outcomeLabel, type LookupConfig } from "./config";
import { DeleteLookupDialog } from "./DeleteLookupDialog";
import { duplicateNameMessage, isUniqueViolation } from "./errors";

type Item = LookupItem & { outcome?: DealOutcome | null };

type PendingWarning = {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  run: () => void;
};

const NAME_MAX = 100;

const isActive = (item: Item) => item.is_active !== false;

/** Disabled controls can't show a tooltip themselves — wrap them in a span. */
const Explained = ({ reason, children }: { reason?: string; children: ReactNode }) =>
  reason ? (
    <Tooltip title={reason}>
      <Box component="span" sx={{ display: "inline-flex" }}>
        {children}
      </Box>
    </Tooltip>
  ) : (
    <>{children}</>
  );

export type LookupPanelProps = { config: LookupConfig };

/**
 * One editable pick list (`docs/spec.md` §E.2 / §G.2): add,
 * inline rename, reorder by `position`, activate/deactivate, delete.
 *
 * Generic over `LookupResource`; deal statuses add an `outcome` column and the
 * guards that keep the app working — there must always be an active `open`
 * status (new deals start in it), and removing the last active won/lost status
 * is allowed but warned about (the board can't mark deals won/lost without one).
 *
 * The whole list is loaded (`useLookup`, pagination off): these tables are tiny,
 * and reordering rewrites `position` against the full list, so a page of rows
 * would corrupt the order of everything off-page.
 */
export const LookupPanel = ({ config }: LookupPanelProps) => {
  const { resource, label, noun, pluralNoun, hasOutcome } = config;

  const { canCreate, canEdit, canDelete } = useResourceAccess(resource);
  const lookup = useLookup<Item>(resource);
  const { items, byId, isLoading, isError } = lookup;

  const invalidate = useInvalidate();
  const { open: notify } = useNotification();
  const { mutate: createItem, mutation: createMutation } = useCreate<Item>();
  const { mutate: updateItem, mutateAsync: updateItemAsync, mutation: updateMutation } =
    useUpdate<Item>();
  const { mutate: deleteItem, mutation: deleteMutation } = useDelete();

  const refreshList = useCallback(
    () => invalidate({ resource, dataProviderName: "default", invalidates: ["list"] }),
    [invalidate, resource],
  );

  // ── Ordering ─────────────────────────────────────────────────────────────
  // While a reorder saves, show the new order immediately; drop the override
  // once the refetched rows arrive.
  const [orderOverride, setOrderOverride] = useState<string[] | null>(null);
  const [isReordering, setIsReordering] = useState(false);

  useEffect(() => {
    setOrderOverride(null);
  }, [items]);

  const rows = useMemo<Item[]>(
    () =>
      orderOverride
        ? orderOverride.map((id) => byId[id]).filter((item): item is Item => Boolean(item))
        : items,
    [orderOverride, byId, items],
  );

  const move = useCallback(
    async (index: number, direction: -1 | 1) => {
      const target = index + direction;
      if (target < 0 || target >= rows.length || isReordering) return;

      const next = rows.map((item) => String(item.id));
      [next[index], next[target]] = [next[target], next[index]];
      setOrderOverride(next);
      setIsReordering(true);

      // Rewrite `position` as the row's index — seeded rows can share a
      // position, so swapping two values alone wouldn't be a stable order.
      const changes = next
        .map((id, position) => ({ id, position }))
        .filter(({ id, position }) => byId[id]?.position !== position);

      try {
        await Promise.all(
          changes.map(({ id, position }) =>
            updateItemAsync({
              resource,
              id,
              values: withUpdatedAt({ position }),
              successNotification: false,
              errorNotification: false,
              invalidates: [],
            }),
          ),
        );
      } catch {
        setOrderOverride(null);
        notify?.({
          type: "error",
          message: `The new order of ${pluralNoun} could not be saved. Try again.`,
        });
      } finally {
        setIsReordering(false);
        refreshList();
      }
    },
    [rows, byId, isReordering, updateItemAsync, resource, notify, pluralNoun, refreshList],
  );

  // ── Deal-status invariants ───────────────────────────────────────────────
  const activeCount = useMemo(() => {
    const counts: Record<DealOutcome, number> = { open: 0, won: 0, lost: 0 };
    if (hasOutcome) {
      for (const item of items) {
        if (isActive(item) && item.outcome) counts[item.outcome] += 1;
      }
    }
    return counts;
  }, [items, hasOutcome]);

  const isSoleActive = useCallback(
    (item: Item, outcome: DealOutcome) =>
      hasOutcome && isActive(item) && item.outcome === outcome && activeCount[outcome] <= 1,
    [hasOutcome, activeCount],
  );

  /** Reason the item can't be removed, deactivated or moved off `open`. */
  const lockedReason = useCallback(
    (item: Item) =>
      isSoleActive(item, "open")
        ? "This is the only active Open status. Keep at least one — new deals start in it."
        : undefined,
    [isSoleActive],
  );

  /** Warning when the change would leave no active won / lost status. */
  const removalWarning = useCallback(
    (item: Item): string | undefined => {
      for (const outcome of ["won", "lost"] as const) {
        if (isSoleActive(item, outcome)) {
          const word = outcomeLabel(outcome);
          return `“${item.name}” is the only active ${word} status — without one, deals can't be marked ${word.toLowerCase()} from the board.`;
        }
      }
      return undefined;
    },
    [isSoleActive],
  );

  const [pendingWarning, setPendingWarning] = useState<PendingWarning | null>(null);

  // ── Add ──────────────────────────────────────────────────────────────────
  const addInputRef = useRef<HTMLInputElement>(null);
  const [addName, setAddName] = useState("");
  const [addOutcome, setAddOutcome] = useState<DealOutcome>("open");
  const [addError, setAddError] = useState<string | undefined>();

  const nameTaken = useCallback(
    (name: string, exceptId?: string) => {
      const wanted = name.trim().toLowerCase();
      return items.some(
        (item) => item.name.trim().toLowerCase() === wanted && String(item.id) !== exceptId,
      );
    },
    [items],
  );

  const submitAdd = (event: FormEvent) => {
    event.preventDefault();
    const name = addName.trim();
    if (!name) {
      setAddError(`Enter a name for the new ${noun}`);
      addInputRef.current?.focus();
      return;
    }
    if (nameTaken(name)) {
      setAddError(duplicateNameMessage(name, label));
      addInputRef.current?.focus();
      return;
    }
    setAddError(undefined);

    const nextPosition =
      items.reduce((max, item) => Math.max(max, item.position ?? 0), -1) + 1;

    createItem(
      {
        resource,
        values: {
          name,
          position: nextPosition,
          is_active: true,
          ...(hasOutcome ? { outcome: addOutcome } : {}),
        },
        successNotification: { type: "success", message: `“${name}” added to ${label}` },
        errorNotification: (error?: HttpError) =>
          isUniqueViolation(error)
            ? false
            : { type: "error", message: `“${name}” could not be added. Try again.` },
      },
      {
        onSuccess: () => {
          setAddName("");
          setAddOutcome("open");
          addInputRef.current?.focus();
        },
        onError: (error) => {
          if (isUniqueViolation(error)) setAddError(duplicateNameMessage(name, label));
        },
      },
    );
  };

  // ── Rename ───────────────────────────────────────────────────────────────
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editError, setEditError] = useState<string | undefined>();

  const startRename = (item: Item) => {
    setEditingId(String(item.id));
    setEditName(item.name);
    setEditError(undefined);
  };
  const cancelRename = () => {
    setEditingId(null);
    setEditError(undefined);
  };

  const saveRename = (item: Item) => {
    const name = editName.trim();
    if (!name) {
      setEditError("Enter a name");
      return;
    }
    if (name === item.name) {
      cancelRename();
      return;
    }
    if (nameTaken(name, String(item.id))) {
      setEditError(duplicateNameMessage(name, label));
      return;
    }
    updateItem(
      {
        resource,
        id: item.id,
        values: withUpdatedAt({ name }),
        successNotification: { type: "success", message: `Renamed to “${name}”` },
        errorNotification: (error?: HttpError) =>
          isUniqueViolation(error)
            ? false
            : { type: "error", message: `“${item.name}” could not be renamed. Try again.` },
      },
      {
        onSuccess: cancelRename,
        onError: (error) => {
          if (isUniqueViolation(error)) setEditError(duplicateNameMessage(name, label));
        },
      },
    );
  };

  // ── Activate / deactivate / outcome ──────────────────────────────────────
  const savePatch = useCallback(
    (item: Item, patch: Partial<Item>, message: string, failure: string) =>
      updateItem({
        resource,
        id: item.id,
        values: withUpdatedAt(patch),
        successNotification: { type: "success", message },
        errorNotification: { type: "error", message: failure },
      }),
    [updateItem, resource],
  );

  const toggleActive = (item: Item) => {
    const activate = !isActive(item);
    const run = () =>
      savePatch(
        item,
        { is_active: activate },
        activate
          ? `“${item.name}” reactivated`
          : `“${item.name}” deactivated — it stays on existing records but no longer appears in pickers`,
        `“${item.name}” could not be ${activate ? "reactivated" : "deactivated"}. Try again.`,
      );

    const warning = activate ? undefined : removalWarning(item);
    if (warning) {
      setPendingWarning({
        title: `Deactivate “${item.name}”?`,
        body: <>{warning} You can add or reactivate one later.</>,
        confirmLabel: "Deactivate anyway",
        run,
      });
      return;
    }
    run();
  };

  const changeOutcome = (item: Item, outcome: DealOutcome) => {
    if (outcome === item.outcome) return;
    const run = () =>
      savePatch(
        item,
        { outcome },
        `“${item.name}” now counts as ${outcomeLabel(outcome)}`,
        `The outcome of “${item.name}” could not be changed. Try again.`,
      );

    const warning = removalWarning(item);
    if (warning) {
      setPendingWarning({
        title: `Change “${item.name}” to ${outcomeLabel(outcome)}?`,
        body: <>{warning} You can add or reactivate one later.</>,
        confirmLabel: `Change to ${outcomeLabel(outcome)}`,
        run,
      });
      return;
    }
    run();
  };

  const busyId =
    updateMutation.isPending && !isReordering ? String(updateMutation.variables?.id ?? "") : "";

  // ── Delete ───────────────────────────────────────────────────────────────
  const [toDelete, setToDelete] = useState<Item | null>(null);

  const confirmDelete = () => {
    if (!toDelete) return;
    const name = toDelete.name;
    deleteItem(
      {
        resource,
        id: toDelete.id,
        successNotification: { type: "success", message: `“${name}” deleted from ${label}` },
        errorNotification: {
          type: "error",
          message: `“${name}” could not be deleted. Try again, or deactivate it instead.`,
        },
      },
      { onSuccess: () => setToDelete(null) },
    );
  };

  // ── Render ───────────────────────────────────────────────────────────────
  const showOrderControls = canEdit;
  const showActions = canEdit || canDelete;
  const columnCount = 3 + (hasOutcome ? 1 : 0) + (showActions ? 1 : 0);

  const renderBody = () => {
    if (isLoading) {
      return Array.from({ length: 4 }).map((_, index) => (
        <TableRow key={`skeleton-${index}`}>
          <TableCell colSpan={columnCount}>
            <Skeleton variant="text" width={`${60 - index * 8}%`} />
          </TableCell>
        </TableRow>
      ));
    }

    if (isError) {
      return (
        <TableRow>
          <TableCell colSpan={columnCount}>
            <Box role="alert" sx={{ textAlign: "center", py: 5, px: 2.5, color: "text.secondary" }}>
              <ErrorRoundedIcon
                aria-hidden="true"
                sx={{ fontSize: 48, mb: 1.5, display: "block", mx: "auto", color: "error.main" }}
              />
              <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
                Unable to load {pluralNoun}
              </Typography>
              <Typography variant="body2" sx={{ mb: 2 }}>
                Check your connection and try again.
              </Typography>
              <Button variant="contained" startIcon={<RefreshRoundedIcon />} onClick={refreshList}>
                Try again
              </Button>
            </Box>
          </TableCell>
        </TableRow>
      );
    }

    if (rows.length === 0) {
      return (
        <TableRow>
          <TableCell colSpan={columnCount}>
            <Box role="status" sx={{ textAlign: "center", py: 5, px: 2.5, color: "text.secondary" }}>
              <FolderOpenRoundedIcon
                aria-hidden="true"
                sx={{ fontSize: 48, mb: 1.5, display: "block", mx: "auto" }}
              />
              <Typography variant="h5" component="p" sx={{ mb: 0.75 }}>
                No {pluralNoun} yet
              </Typography>
              <Typography variant="body2" sx={{ mb: canCreate ? 2 : 0 }}>
                {hasOutcome
                  ? "Add at least one status with the Open outcome so new deals have somewhere to start."
                  : `Add the ${pluralNoun} people should be able to pick from.`}
              </Typography>
              {canCreate ? (
                <Button
                  variant="contained"
                  startIcon={<AddRoundedIcon />}
                  onClick={() => addInputRef.current?.focus()}
                >
                  Add {noun}
                </Button>
              ) : null}
            </Box>
          </TableCell>
        </TableRow>
      );
    }

    return rows.map((item, index) => {
      const id = String(item.id);
      const active = isActive(item);
      const locked = lockedReason(item);
      const isEditing = editingId === id;
      const isBusy = busyId === id;

      return (
        <TableRow key={id} hover>
          <TableCell sx={{ width: showOrderControls ? 112 : 64, whiteSpace: "nowrap" }}>
            {showOrderControls ? (
              <Stack direction="row" spacing={0.5} alignItems="center">
                <IconButton
                  size="small"
                  aria-label={`Move “${item.name}” up`}
                  disabled={index === 0 || isReordering}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUpwardRoundedIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  aria-label={`Move “${item.name}” down`}
                  disabled={index === rows.length - 1 || isReordering}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDownwardRoundedIcon fontSize="small" />
                </IconButton>
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {index + 1}
              </Typography>
            )}
          </TableCell>

          <TableCell sx={{ minWidth: 220 }}>
            {isEditing ? (
              <Box
                component="form"
                noValidate
                onSubmit={(event: FormEvent) => {
                  event.preventDefault();
                  saveRename(item);
                }}
                sx={{ display: "flex", alignItems: "flex-start", gap: 0.5 }}
              >
                <TextField
                  size="small"
                  autoFocus
                  fullWidth
                  label="Name"
                  value={editName}
                  onChange={(event) => {
                    setEditName(event.target.value);
                    setEditError(undefined);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      event.preventDefault();
                      cancelRename();
                    }
                  }}
                  error={Boolean(editError)}
                  helperText={editError}
                  disabled={isBusy}
                  slotProps={{ htmlInput: { maxLength: NAME_MAX } }}
                />
                <IconButton
                  type="submit"
                  aria-label={`Save name for “${item.name}”`}
                  disabled={isBusy}
                >
                  {isBusy ? <CircularProgress size={18} /> : <CheckRoundedIcon />}
                </IconButton>
                <IconButton aria-label="Cancel rename" onClick={cancelRename} disabled={isBusy}>
                  <CloseRoundedIcon />
                </IconButton>
              </Box>
            ) : (
              <Typography
                variant="body2"
                sx={{ color: active ? "text.primary" : "text.secondary", wordBreak: "break-word" }}
              >
                {item.name}
              </Typography>
            )}
          </TableCell>

          {hasOutcome ? (
            <TableCell sx={{ width: 160 }}>
              {canEdit ? (
                <Explained reason={locked}>
                  <TextField
                    select
                    size="small"
                    label="Outcome"
                    value={item.outcome ?? "open"}
                    disabled={Boolean(locked) || isBusy}
                    onChange={(event) => changeOutcome(item, event.target.value as DealOutcome)}
                    sx={{ minWidth: 120 }}
                    slotProps={{
                      htmlInput: { "aria-label": `Outcome for “${item.name}”` },
                    }}
                  >
                    {OUTCOME_OPTIONS.map((option) => (
                      <MenuItem key={option.value} value={option.value}>
                        {option.label}
                      </MenuItem>
                    ))}
                  </TextField>
                </Explained>
              ) : (
                <Typography variant="body2">{outcomeLabel(item.outcome)}</Typography>
              )}
            </TableCell>
          ) : null}

          <TableCell sx={{ width: 150, whiteSpace: "nowrap" }}>
            {canEdit ? (
              <Explained reason={active ? locked : undefined}>
                <Stack direction="row" alignItems="center" spacing={0.5}>
                  <Switch
                    checked={active}
                    disabled={isBusy || (active && Boolean(locked))}
                    onChange={() => toggleActive(item)}
                    slotProps={{
                      input: { "aria-label": `${item.name} active` },
                    }}
                  />
                  <Typography variant="body2" color={active ? "text.primary" : "text.secondary"}>
                    {active ? "Active" : "Inactive"}
                  </Typography>
                </Stack>
              </Explained>
            ) : active ? (
              <Chip color="success" label="ACTIVE" />
            ) : (
              <Chip label="INACTIVE" />
            )}
          </TableCell>

          {showActions ? (
            <TableCell align="right" sx={{ width: 110, whiteSpace: "nowrap" }}>
              {canEdit ? (
                <IconButton
                  aria-label={`Rename “${item.name}”`}
                  onClick={() => startRename(item)}
                  disabled={isEditing}
                >
                  <EditRoundedIcon />
                </IconButton>
              ) : null}
              {canDelete ? (
                <Explained reason={locked}>
                  <IconButton
                    aria-label={`Delete “${item.name}”`}
                    onClick={() => setToDelete(item)}
                    disabled={Boolean(locked)}
                  >
                    <DeleteRoundedIcon />
                  </IconButton>
                </Explained>
              ) : null}
            </TableCell>
          ) : null}
        </TableRow>
      );
    });
  };

  const activeTotal = items.filter(isActive).length;

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {config.description} Deactivated values stay on existing records but drop out of
        pickers.
      </Typography>

      {canCreate ? (
        <Box
          component="form"
          noValidate
          onSubmit={submitAdd}
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            alignItems: { xs: "stretch", sm: "flex-start" },
            gap: 1.5,
            mb: 2,
          }}
        >
          <TextField
            inputRef={addInputRef}
            size="small"
            label={`New ${noun}`}
            placeholder={hasOutcome ? "e.g. Won – paid" : undefined}
            value={addName}
            onChange={(event) => {
              setAddName(event.target.value);
              setAddError(undefined);
            }}
            error={Boolean(addError)}
            helperText={addError}
            disabled={createMutation.isPending}
            sx={{ width: { xs: "100%", sm: 300 } }}
            slotProps={{ htmlInput: { maxLength: NAME_MAX } }}
          />
          {hasOutcome ? (
            <TextField
              select
              size="small"
              label="Outcome"
              value={addOutcome}
              onChange={(event) => setAddOutcome(event.target.value as DealOutcome)}
              disabled={createMutation.isPending}
              sx={{ minWidth: 140 }}
            >
              {OUTCOME_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
          ) : null}
          <Button
            type="submit"
            variant="contained"
            disabled={createMutation.isPending}
            startIcon={
              createMutation.isPending ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <AddRoundedIcon />
              )
            }
          >
            {createMutation.isPending ? "Adding…" : `Add ${noun}`}
          </Button>
        </Box>
      ) : null}

      <Typography aria-live="polite" variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {isLoading
          ? `Loading ${pluralNoun}…`
          : `${items.length.toLocaleString()} ${items.length === 1 ? noun : pluralNoun} · ${activeTotal.toLocaleString()} active`}
      </Typography>

      <TableContainer aria-busy={isLoading || isReordering}>
        <Table size="small">
          {/* Visually hidden table name for screen readers. */}
          <Box
            component="caption"
            sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" }}
          >
            {label}
          </Box>
          <TableHead>
            <TableRow>
              <TableCell>Order</TableCell>
              <TableCell>Name</TableCell>
              {hasOutcome ? <TableCell>Outcome</TableCell> : null}
              <TableCell>Status</TableCell>
              {showActions ? <TableCell align="right">Actions</TableCell> : null}
            </TableRow>
          </TableHead>
          <TableBody>{renderBody()}</TableBody>
        </Table>
      </TableContainer>

      <DeleteLookupDialog
        config={config}
        item={toDelete}
        warning={toDelete ? removalWarning(toDelete) : undefined}
        isDeleting={deleteMutation.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />

      <ConfirmDialog
        open={Boolean(pendingWarning)}
        title={pendingWarning?.title ?? ""}
        body={pendingWarning?.body ?? null}
        confirmLabel={pendingWarning?.confirmLabel ?? "Continue"}
        submittingLabel="Saving…"
        onCancel={() => setPendingWarning(null)}
        onConfirm={() => {
          pendingWarning?.run();
          setPendingWarning(null);
        }}
      />
    </Box>
  );
};
