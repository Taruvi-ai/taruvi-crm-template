import { useRef, useState } from "react";
import type { HttpError } from "@refinedev/core";
import { useNavigation } from "@refinedev/core";
import { Create } from "@refinedev/mui";
import { useForm } from "@refinedev/react-hook-form";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import { ListsBreadcrumb } from "./components/ListsBreadcrumb";
import {
  ListFormFields,
  type ListFormValues,
} from "./components/ListFormFields";
import {
  LISTS_RESOURCE,
  friendlyErrorMessage,
  isDuplicateNameError,
  type ListRecord,
} from "./types";

const DEFAULT_VALUES: ListFormValues = {
  name: "",
  description: "",
  channels: ["email"],
};

export const ListsCreate = () => {
  const { list } = useNavigation();
  const submittedName = useRef("");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    refineCore: { onFinish, formLoading },
    register,
    control,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ListRecord, HttpError, ListFormValues>({
    defaultValues: DEFAULT_VALUES,
    // Validate on blur, not per keystroke (UI_Guidelines.md §4.3).
    mode: "onBlur",
    reValidateMode: "onBlur",
    warnWhenUnsavedChanges: true,
    refineCoreProps: {
      resource: LISTS_RESOURCE,
      action: "create",
      redirect: "list",
      successNotification: () => ({
        message: `List “${submittedName.current}” created.`,
        type: "success",
      }),
      errorNotification: (error) => ({
        message: isDuplicateNameError(error)
          ? `A list named “${submittedName.current}” already exists.`
          : friendlyErrorMessage(
              error,
              "The list couldn't be created. Try again.",
            ),
        type: "error",
      }),
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    const name = values.name.trim();
    submittedName.current = name;

    try {
      // `id` and `created_at` are never sent; both are DB-supplied.
      await onFinish({
        name,
        description: values.description?.trim() || null,
        channels: values.channels,
        // `type` is NOT NULL with a CHECK and predates multi-select; keep it
        // pointing at the first channel so the row stays valid (see
        // `ListRecord.type`).
        type: values.channels[0],
      });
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
          "The list couldn't be created. Check your connection and try again.",
        ),
      );
    }
  });

  const busy = isSubmitting || formLoading;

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
      <Create
        title={
          <Box>
            <ListsBreadcrumb current="New list" />
            <Typography variant="h2" component="h1">
              New list
            </Typography>
          </Box>
        }
        breadcrumb={null}
        footerButtons={<></>}
        isLoading={false}
      >
        <Box component="form" onSubmit={onSubmit} noValidate>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            A list is a subscription channel contacts consent to. It is not a
            segment (a saved query) and not a tag (a label) — membership here
            carries a consent status per contact.
          </Typography>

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
                busy ? <CircularProgress size={16} color="inherit" /> : undefined
              }
            >
              {busy ? "Creating…" : "Create list"}
            </Button>
          </Stack>
        </Box>
      </Create>
    </Box>
  );
};
