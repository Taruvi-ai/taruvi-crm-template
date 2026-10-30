import { useRef } from "react";
import { useForm, useGo } from "@refinedev/core";
import { Create } from "@refinedev/mui";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";

import { AccountFormBody, type AccountFormHandle } from "./AccountFormBody";
import { LoadFailedState } from "./StateViews";
import { buildRecordPayload } from "./fields";
import { useAccountFields } from "./useAccountFields";

/**
 * Create an account.
 *
 * The payload is assembled from `field_definitions`, so it never carries `id` or
 * `created_at` (both DB-supplied).
 */
export const AccountCreate = () => {
  const go = useGo();
  const { groups, fields, isLoading, isError, refetch } = useAccountFields();
  const body = useRef<AccountFormHandle>(null);

  const { onFinish, mutation } = useForm({
    resource: "accounts",
    action: "create",
    redirect: "show",
  });

  const save = async (values: Record<string, unknown>) => {
    await onFinish(buildRecordPayload(fields, values));
  };

  if (isError) {
    return (
      <Box sx={{ p: { xs: 2, md: 3 } }}>
        <LoadFailedState
          what="the account fields"
          action={
            <Button variant="contained" onClick={refetch}>
              Try again
            </Button>
          }
        />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Create
        title="New account"
        footerButtons={
          <Stack direction="row" spacing={1.25} justifyContent="flex-end" sx={{ width: "100%" }}>
            <Button variant="outlined" onClick={() => go({ to: "/accounts" })}>
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={mutation.isPending || isLoading}
              startIcon={
                mutation.isPending ? <CircularProgress size={16} color="inherit" /> : undefined
              }
              onClick={() => body.current?.submit()}
            >
              {mutation.isPending ? "Creating…" : "Create account"}
            </Button>
          </Stack>
        }
      >
        {isLoading ? (
          <Stack spacing={2} aria-busy="true" aria-label="Loading account fields">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} variant="rounded" height={56} />
            ))}
          </Stack>
        ) : (
          <AccountFormBody
            ref={body}
            groups={groups}
            fields={fields}
            save={save}
            failureMessage="The account couldn't be created. Check the details and try again."
          />
        )}
      </Create>
    </Box>
  );
};
