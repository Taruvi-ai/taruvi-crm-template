import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWarnAboutChange } from "@refinedev/core";

import { ACCOUNT_FIELD_DOM_ID } from "./AccountForm";
import {
  emptyValueFor,
  readFieldValue,
  validateValues,
  type AccountRecord,
  type FieldDefinition,
} from "./fields";

/**
 * Form state for the dynamic account form, keyed by `field_definitions.id`.
 *
 * Validation runs on blur (not per keystroke, not only on submit) and entered
 * values are never cleared by a failed submit — UI_Guidelines §4.3.
 */
export const useAccountFormState = (
  defs: FieldDefinition[],
  record?: AccountRecord,
) => {
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const { setWarnWhen } = useWarnAboutChange();

  // Hydrate once per (definitions, record) pair. Keyed on the record id so a
  // background refetch can't wipe out what the user has typed.
  const hydratedKey = useRef<string | null>(null);
  const key = `${defs.map((def) => def.id).join(",")}|${record?.id ?? "new"}`;

  useEffect(() => {
    if (defs.length === 0) return;
    if (hydratedKey.current === key) return;
    hydratedKey.current = key;

    const next: Record<string, unknown> = {};
    for (const def of defs) {
      const existing = record ? readFieldValue(record, def) : undefined;
      next[def.id] =
        existing === undefined || existing === null ? emptyValueFor(def) : existing;
    }
    setValues(next);
    setTouched(new Set());
    setSubmitAttempted(false);
  }, [key, defs, record]);

  const errors = useMemo(() => validateValues(defs, values), [defs, values]);

  const setValue = useCallback(
    (def: FieldDefinition, value: unknown) => {
      setValues((prev) => ({ ...prev, [def.id]: value }));
      setWarnWhen?.(true);
    },
    [setWarnWhen],
  );

  const markTouched = useCallback((def: FieldDefinition) => {
    setTouched((prev) => (prev.has(def.id) ? prev : new Set(prev).add(def.id)));
  }, []);

  /** Moves focus to the first invalid control so the error isn't off-screen. */
  const focusFirstError = useCallback(() => {
    const firstInvalid = defs.find((def) => errors[def.id]);
    if (!firstInvalid) return;
    const container = document.getElementById(ACCOUNT_FIELD_DOM_ID(firstInvalid.id));
    const control = container?.querySelector<HTMLElement>(
      "input, textarea, select, [role='combobox']",
    );
    control?.focus();
    container?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [defs, errors]);

  return {
    values,
    errors,
    setValue,
    markTouched,
    submitAttempted,
    setSubmitAttempted,
    showErrorFor: submitAttempted ? ("all" as const) : touched,
    focusFirstError,
    /** Call after a successful save so the unsaved-changes guard stands down. */
    clearWarn: useCallback(() => setWarnWhen?.(false), [setWarnWhen]),
    isValid: Object.keys(errors).length === 0,
  };
};
