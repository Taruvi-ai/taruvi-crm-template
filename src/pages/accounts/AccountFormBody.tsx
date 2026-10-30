import { useImperativeHandle, useState, type Ref } from "react";

import { AccountForm } from "./AccountForm";
import { useAccountFormState } from "./useAccountFormState";
import type { AccountRecord, FieldDefinition, FieldGroupWithFields } from "./fields";

export type AccountFormHandle = { submit: () => void };

export type AccountFormBodyProps = {
  groups: FieldGroupWithFields[];
  fields: FieldDefinition[];
  /** The record being edited, if any — seeds the values and merges custom fields. */
  record?: AccountRecord;
  /** Writes the entered values. The page decides how they're wrapped. */
  save: (values: Record<string, unknown>) => Promise<void>;
  /** Shown when `save` rejects — worded per action. */
  failureMessage: string;
  ref: Ref<AccountFormHandle>;
};

/**
 * Everything on the account form that changes as the user types.
 *
 * Kept apart from the create/edit page on purpose: the form state used to sit
 * next to the `<Create>` / `<Edit>` wrapper, so every keystroke re-rendered
 * Refine's page chrome — breadcrumb, card, header and footer buttons — on top of
 * the fields. With the state down here the wrapper renders once and a keystroke
 * touches only this subtree (and only the edited row within it, see
 * `AccountForm`).
 *
 * The page still owns the footer buttons so it keeps Refine's standard layout;
 * it triggers a save through the imperative handle below.
 */
export const AccountFormBody = ({
  groups,
  fields,
  record,
  save,
  failureMessage,
  ref,
}: AccountFormBodyProps) => {
  const form = useAccountFormState(fields, record);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const submit = async () => {
    form.setSubmitAttempted(true);
    if (!form.isValid) {
      setSubmitError(
        "Some required fields are missing. Check the highlighted fields below.",
      );
      form.focusFirstError();
      return;
    }
    setSubmitError(null);
    try {
      await save(form.values);
      form.clearWarn();
    } catch {
      // The notification provider announces the failure; the entered values
      // stay exactly where they are.
      setSubmitError(failureMessage);
    }
  };

  // Re-created every render on purpose: `submit` closes over the current
  // values, and the page only ever reads it at click time.
  useImperativeHandle(ref, () => ({ submit: () => void submit() }));

  return (
    <AccountForm
      groups={groups}
      values={form.values}
      errors={form.errors}
      showErrorFor={form.showErrorFor}
      onChange={form.setValue}
      onBlur={form.markTouched}
      submitError={submitError}
    />
  );
};
