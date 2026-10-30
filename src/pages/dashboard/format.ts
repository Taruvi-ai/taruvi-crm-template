/**
 * Formatting for the dashboard.
 *
 * Deliberately re-exported from the Deals module rather than reimplemented.
 * `UI_Guidelines.md` §4.7 requires one date format and one money format across
 * the app; a second copy of `formatMoney` here is exactly how two formats end up
 * shipping. This file exists so the dependency is declared in one visible place
 * instead of scattered across five component imports.
 *
 * If these formatters ever move to `src/utils/`, this is the only file to change.
 */
export {
  formatDate,
  formatMoney,
  formatNumber,
  safeHex,
  toNumber,
} from "../deals/utils";

export { EM_DASH } from "../deals/constants";
