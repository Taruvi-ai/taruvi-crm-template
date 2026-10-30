/**
 * Active theme for this app.
 *
 * Points at the **template's CRM theme**, not the Taruvi design system. The
 * layout follows a familiar CRM interface so users don't have to relearn one —
 * see the header of
 * `crmTheme.ts` for the measured values and the two deliberate departures.
 *
 * `taruviTokens` is re-exported as an alias of `crmTokens` so the ~12 call
 * sites that already import it keep working untouched; the token *shape* is
 * identical, only the values changed. The root `themeOptions.ts` is left in
 * place unused, so reverting is a one-line change here.
 */
export {
  lightThemeOptions,
  darkThemeOptions,
  crmTokens,
  crmTokens as taruviTokens,
} from "./crmTheme";
