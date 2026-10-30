import { useEffect, useState } from "react";

/**
 * Debounces a value so keystrokes don't each become a server round-trip.
 * 400ms sits inside the 300–500ms window the skill mandates for search inputs.
 */
export const useDebouncedValue = <T,>(value: T, delay = 400): T => {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
};
