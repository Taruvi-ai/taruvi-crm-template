import { useEffect, useRef, useState } from "react";
import type { HttpError } from "@refinedev/core";
import { useNavigation } from "@refinedev/core";
import { Edit } from "@refinedev/mui";
import { useForm } from "@refinedev/react-hook-form";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { EmptyState } from "./components/EmptyState";
import { ListsBreadcrumb } from "./components/ListsBreadcrumb";
import {
  ListFormFields,
  type ListFormValues,
} from "./components/ListFormFields";
import {
  LISTS_RESOURCE,
  friendlyErrorMessage,
  isDuplicateNameError,
  listChannels,
  type ListRecord,
} from "./types";

export const ListsEdit = () => {
  const { list } = useNavigation();
  const submittedName = useRef("");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    refineCore: { onFinish, formLoading, query },
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ListRecord, HttpError, ListFormValues>({
    mode: "onBlur",
    reValidateMode: "onBlur",
    warnWhenUnsavedChanges: true,
    refineCoreProps: {
      resource: LISTS_RESOURCE,
      action: "edit",
      redirect: "list",
      successNotification: () => ({
        message: `List “${submittedName.current}” saved.`,
        type: "success",
      }),
      errorNotification: (error) => ({
        message: isDuplicateNameError(error)
          ? `A list named “${submittedName.current}” already exists.`
          : friendlyErrorMessage(error, "The list couldn't be saved. Try again."),
        type: "error",
      }),
    },
  });

  const record = query?.data?.data as ListRecord | undefined;

  /**
   * Seed the form from the fetched record — once per record.
   *
   * Refine's own sync applies the fetched values with `setValue`, field by
   * field, over the set of fields RHF has already *mounted*. A `Controller`
   * registers later than a plain `register()` input, so it misses that pass and
   * never gets a second one: the marketing-channel control came up blank on
   * every edit while the name and description populated fine. `reset()` writes
   * the whole form state at once, so a control that mounts afterwards still
   * reads its value — and it marks the form pristine, which is what a
   * freshly-loaded record should be.
   *
   * Keyed on the record id so a background refetch can't wipe out edits in
   * progress.
   */
  const seededId = useRef<string | null>(null);
  useEffect(() => {
    if (!record || seededId.current === record.id) return;
    seededId.current = record.id;
    reset({
      name: record.name,
      description: record.description ?? "",
      channels: listChannels(record),
    });
  }, [record, reset]);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    const name = values.name.trim();
    submittedName.current = name;

    try {
      // `updated_at` on every update — there is no DB trigger.
      await onFinish(
        withUpdatedAt({
          name,
          description: values.description?.trim() || null,
          channels: values.channels,
          // See `ListRecord.type` — kept in step with the first channel.
          type: values.channels[0],
        }),
      );
    } catch (error) {
      if (isDuplicateNameError(error)) {
        const message = `A list named “${name}” already exists. Choose a different name.`;
        setError("name", { type: "duplicate", message });
        setSubmitError(message);
        setFocus("name");
        return;
      }

      setSubmitError(
        friendlyErrorMessage(
          error,
          "The list couldn't be saved. Check your connection and try again.",
        ),
      );
    }
  });

  const busy = isSubmitting || formLoading;
  const loading = query?.isLoading ?? false;

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      {/*
        `<></>`, not `null`, on the button slots below: Refine falls back to its
        own Delete/Save (and List/Refresh) whenever those props are *falsy*, so
        `null` reads as "not provided" and brings the defaults straight back —
        which put a second Save, and a live Delete, next to this page's own
        buttons. An empty fragment is truthy, so it actually suppresses them.
        (`breadcrumb` checks `undefined` instead, which is why `null` works there.)
      */}
      <Edit
        title={
          <Box>
            <ListsBreadcrumb
              parent={
                record
                  ? { label: record.name, to: `/lists/show/${record.id}` }
                  : undefined
              }
              current="Edit"
            />
            <Typography variant="h2" component="h1">
              {loading ? <Skeleton variant="text" width={260} /> : `Edit ${record?.name ?? "list"}`}
            </Typography>
          </Box>
        }
        breadcrumb={null}
        footerButtons={<></>}
        headerButtons={<></>}
        isLoading={false}
      >
        {query?.isError ? (
          <EmptyState
            variant="error"
            heading="Unable to load this list"
            body="The list couldn't be fetched. It may have been deleted, or the connection failed."
            action={
              <Button variant="contained" onClick={() => query.refetch()}>
                Try again
              </Button>
            }
          />
        ) : loading ? (
          <Box aria-busy="true" sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Skeleton variant="rounded" height={56} />
            <Skeleton variant="rounded" height={120} />
            <Skeleton variant="rounded" height={56} />
          </Box>
        ) : (
          <Box component="form" onSubmit={onSubmit} noValidate>
            <ListFormFields
              register={register}
              control={control}
              errors={errors}
              submitError={submitError}
              disabled={busy}
            />

            <Stack
              direction="row"
              justifyContent="flex-end"
              sx={{ mt: 3, gap: "10px" }}
            >
              <Button
                variant="outlined"
                onClick={() => list(LISTS_RESOURCE)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="contained"
                disabled={busy}
                startIcon={
                  busy ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : undefined
                }
              >
                {busy ? "Saving…" : "Save list"}
              </Button>
            </Stack>
          </Box>
        )}
      </Edit>
    </Box>
  );
};
