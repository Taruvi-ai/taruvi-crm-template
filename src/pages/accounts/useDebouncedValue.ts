import { useEffect, useState } from "react";

/**
 * Debounce a value before it reaches a server-side query.
 *
 * Search and typeahead terms are pushed into provider `filters` / `meta.search`,
 * so every keystroke would otherwise be a request. 300–500ms per
 * UI_Guidelines §4.1.
 */
export const useDebouncedValue = <T,>(value: T, delay = 400): T => {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
};
