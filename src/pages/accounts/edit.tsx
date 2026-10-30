import { useRef } from "react";
import { useForm, useGo } from "@refinedev/core";
import { Edit } from "@refinedev/mui";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";

import { withUpdatedAt } from "../../utils/withUpdatedAt";
import { AccountFormBody, type AccountFormHandle } from "./AccountFormBody";
import { LoadFailedState } from "./StateViews";
import { buildRecordPayload, type AccountRecord } from "./fields";
import { useAccountFields } from "./useAccountFields";

/**
 * Edit an account — the same dynamic rendering as create.
 *
 * `updated_at` is set explicitly on every write: the tables have no
 * auto-update trigger, so nothing else moves it.
 */
export const AccountEdit = () => {
  const go = useGo();
  const { groups, fields, isLoading: fieldsLoading, isError: fieldsError, refetch } =
    useAccountFields();
  const body = useRef<AccountFormHandle>(null);

  const { onFinish, mutation, query, id } = useForm<AccountRecord>({
    resource: "accounts",
    action: "edit",
    redirect: "show",
  });

  const record = query?.data?.data;

  const save = async (values: Record<string, unknown>) => {
    await onFinish(
      withUpdatedAt(buildRecordPayload(fields, values, record?.custom_fields)),
    );
  };

  const loading = fieldsLoading || Boolean(query?.isLoading);

  if (fieldsError || query?.isError) {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <LoadFailedState
          what="this account"
          action={
            <Button
              variant="contained"
              onClick={() => {
                refetch();
                void query?.refetch();
              }}
            >
              Try again
            </Button>
          }
        />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Edit
        canDelete={false}
        title={record?.name ? `Edit ${record.name}` : "Edit account"}
        footerButtons={
          <Stack direction="row" spacing={1.25} justifyContent="flex-end" sx={{ width: "100%" }}>
            <Button
              variant="outlined"
              onClick={() => go({ to: id ? `/accounts/show/${id}` : "/accounts" })}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={mutation.isPending || loading}
              startIcon={
                mutation.isPending ? <CircularProgress size={16} color="inherit" /> : undefined
              }
              onClick={() => body.current?.submit()}
            >
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </Stack>
        }
      >
        {loading ? (
          <Stack spacing={2} aria-busy="true" aria-label="Loading account">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} variant="rounded" height={56} />
            ))}
          </Stack>
        ) : (
          <AccountFormBody
            ref={body}
            groups={groups}
            fields={fields}
            record={record}
            save={save}
            failureMessage="The changes couldn't be saved. Check the details and try again."
          />
        )}
      </Edit>
    </Box>
  );
};
