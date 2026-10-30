import { useState } from "react";
import { useNavigation, type HttpError } from "@refinedev/core";
import { useForm } from "@refinedev/react-hook-form";
import { Create } from "@refinedev/mui";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";

import { TAGS_RESOURCE } from "./constants";
import { TagFormFields } from "./TagFormFields";
import {
  duplicateNameMessage,
  isDuplicateNameError,
  saveErrorMessage,
} from "./errors";
import { toWriteValues, type Tag, type TagFormValues } from "./types";

const FORM_ID = "tag-create-form";

export const TagCreate = () => {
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
      action: "create",
      redirect: "list",
      successNotification: (_data, values) => ({
        message: `Tag “${String(
          (values as Partial<Tag>)?.name ?? "",
        )}” created`,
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
  } = form;

  const {
    refineCore: { onFinish },
  } = form;

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    const payload = toWriteValues(values);

    try {
      // `id` / `created_at` are DB-supplied, so they are never sent.
      await onFinish(payload);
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
      <Create
        title={
          <Typography variant="h2" component="h1">
            New tag
          </Typography>
        }
        goBack={
          <IconButton aria-label="Back to tags" onClick={() => list(TAGS_RESOURCE)}>
            <ArrowBackRoundedIcon />
          </IconButton>
        }
        footerButtons={
          <Stack direction="row" spacing={1.25} justifyContent="flex-end" sx={{ width: "100%" }}>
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
              disabled={isSubmitting}
              startIcon={
                isSubmitting ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  <SaveRoundedIcon />
                )
              }
            >
              {isSubmitting ? "Creating…" : "Create tag"}
            </Button>
          </Stack>
        }
      >
        <Box component="form" id={FORM_ID} onSubmit={onSubmit} noValidate>
          {submitError || hasFieldErrors ? (
            <Alert severity="error" role="alert" sx={{ mb: 2 }}>
              {submitError ?? "Fix the highlighted fields and try again."}
            </Alert>
          ) : null}

          <TagFormFields form={form} disabled={isSubmitting} />
        </Box>
      </Create>
    </Box>
  );
};
