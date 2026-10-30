import { useEffect, useState } from "react";

/**
 * Debounces a value before it is pushed into a server-side query.
 *
 * UI_Guidelines §4.1 and the Taruvi frontend skill both require search to be
 * debounced 300–500ms and pushed into Refine's `filters[]` — never applied to an
 * already-fetched page in React.
 */
export const useDebouncedValue = <T,>(value: T, delay = 400): T => {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
};
