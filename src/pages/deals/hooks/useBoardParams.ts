import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { PARAM } from "../constants";

export type BoardView = "board" | "list";

/**
 * Board state (view mode, selected pipeline, filters, search) lives in the URL,
 * not in `useState` — so back-navigation, refresh and a pasted link all restore
 * the same board (UI_Guidelines §1, §4.12).
 */
export const useBoardParams = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const view: BoardView =
    searchParams.get(PARAM.view) === "list" ? "list" : "board";
  const pipelineParam = searchParams.get(PARAM.pipeline);
  const owner = searchParams.get(PARAM.owner) ?? "";
  const status = searchParams.get(PARAM.status) ?? "";
  const search = searchParams.get(PARAM.search) ?? "";

  const setParam = useCallback(
    (key: string, value: string | null, { replace = false } = {}) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value === null || value === "") {
            next.delete(key);
          } else {
            next.set(key, value);
          }
          return next;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const setView = useCallback(
    (next: BoardView) => setParam(PARAM.view, next === "list" ? "list" : null),
    [setParam],
  );

  const setPipeline = useCallback(
    (next: string | null) => setParam(PARAM.pipeline, next),
    [setParam],
  );

  const setOwner = useCallback(
    (next: string | null) => setParam(PARAM.owner, next),
    [setParam],
  );

  const setStatus = useCallback(
    (next: string | null) => setParam(PARAM.status, next),
    [setParam],
  );

  /** Typing replaces the history entry; a filter click pushes one. */
  const setSearch = useCallback(
    (next: string | null) => setParam(PARAM.search, next, { replace: true }),
    [setParam],
  );

  const clearFilters = useCallback(() => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.delete(PARAM.owner);
        next.delete(PARAM.status);
        return next;
      },
      { replace: false },
    );
  }, [setSearchParams]);

  return useMemo(
    () => ({
      view,
      pipelineParam,
      owner,
      status,
      search,
      setView,
      setPipeline,
      setOwner,
      setStatus,
      setSearch,
      clearFilters,
    }),
    [
      view,
      pipelineParam,
      owner,
      status,
      search,
      setView,
      setPipeline,
      setOwner,
      setStatus,
      setSearch,
      clearFilters,
    ],
  );
};
