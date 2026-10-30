import { useState } from "react";
import { useNavigation, type HttpError } from "@refinedev/core";
import { useForm } from "@refinedev/react-hook-form";
import { Edit } from "@refinedev/mui";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";

import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { TAGS_RESOURCE } from "./constants";
import { TagFormFields } from "./TagFormFields";
import {
  duplicateNameMessage,
  isDuplicateNameError,
  saveErrorMessage,
} from "./errors";
import { toWriteValues, type Tag, type TagFormValues } from "./types";

const FORM_ID = "tag-edit-form";

const FormSkeleton = () => (
  <Box aria-busy="true" sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
    <Skeleton variant="text" width={140} height={20} />
    <Skeleton variant="rounded" height={48} />
    <Skeleton variant="rounded" height={120} />
    <Skeleton variant="rounded" height={48} width={320} />
    <Skeleton variant="rounded" height={40} width={200} />
  </Box>
);

export const TagEdit = () => {
  const { list } = useNavigation();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<Tag, HttpError, TagFormValues>({
    mode: "onBlur",
    reValidateMode: "onBlur",
    defaultValues: {
      name: "",
      description: "",
      color: "",
      is_active: true,
    },
    refineCoreProps: {
      resource: TAGS_RESOURCE,
      action: "edit",
      redirect: "list",
      successNotification: (_data, values) => ({
        message: `Tag “${String((values as Partial<Tag>)?.name ?? "")}” saved`,
        type: "success",
      }),
      errorNotification: (error, values) => ({
        message: saveErrorMessage(error, String((values as Partial<Tag>)?.name ?? "")),
        type: "error",
      }),
    },
  });

  const {
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
    refineCore: { onFinish, query },
  } = form;

  const isRecordLoading = Boolean(query?.isLoading);
  const isRecordError = Boolean(query?.isError);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    const payload = toWriteValues(values);

    try {
      // There is no auto-update trigger on these tables, so `updated_at` only
      // moves if the app sets it. `id` and `created_at` are
      // deliberately not part of the payload.
      await onFinish(withUpdatedAt(payload));
    } catch (error) {
      if (isDuplicateNameError(error)) {
        const message = duplicateNameMessage(payload.name);
        setError("name", { type: "server", message }, { shouldFocus: true });
        setSubmitError(message);
        return;
      }
      setSubmitError(saveErrorMessage(error, payload.name));
    }
  });

  const hasFieldErrors = Object.keys(errors).length > 0;

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Edit
        title={
          <Typography variant="h2" component="h1">
            Edit tag
          </Typography>
        }
        goBack={
          <IconButton aria-label="Back to tags" onClick={() => list(TAGS_RESOURCE)}>
            <ArrowBackRoundedIcon />
          </IconButton>
        }
        canDelete={false}
        footerButtons={
          <Stack
            direction="row"
            spacing={1.25}
            justifyContent="flex-end"
            sx={{ width: "100%" }}
          >
            <Button
              variant="outlined"
              onClick={() => list(TAGS_RESOURCE)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form={FORM_ID}
              variant="contained"
              disabled={isSubmitting || isRecordLoading || isRecordError}
              startIcon={
                isSubmitting ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  <SaveRoundedIcon />
                )
              }
            >
              {isSubmitting ? "Saving…" : "Save changes"}
            </Button>
          </Stack>
        }
      >
        {isRecordLoading ? (
          <FormSkeleton />
        ) : isRecordError ? (
          <Alert severity="error" role="alert">
            This tag could not be loaded. Go back to the tag list and try again.
          </Alert>
        ) : (
          <Box component="form" id={FORM_ID} onSubmit={onSubmit} noValidate>
            {submitError || hasFieldErrors ? (
              <Alert severity="error" role="alert" sx={{ mb: 2 }}>
                {submitError ?? "Fix the highlighted fields and try again."}
              </Alert>
            ) : null}

            <TagFormFields form={form} disabled={isSubmitting} />
          </Box>
        )}
      </Edit>
    </Box>
  );
};
