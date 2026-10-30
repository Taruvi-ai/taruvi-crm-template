import { taruviTokens } from "../../theme/themeOptions";

/** Refine resource name. Physical table is `<app-slug>_tags` — the provider prefixes it. */
export const TAGS_RESOURCE = "tags";

/** Join table that carries the usage count. */
export const CONTACT_TAGS_RESOURCE = "contact_tags";

export const TAGS_PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

/**
 * Swatch palette for `tags.color`.
 *
 * These are the *label* tones of `taruviTokens.tagPalette` rather than its
 * pastel fills: the colour is rendered as a small swatch beside the tag name,
 * and a ~L*95 pastel is invisible at 12px. Every value here is a measured
 * ≥4.5:1 against white, so the swatch reads clearly in both themes, and the
 * order matches `tagPalette` so a colour never silently repaints.
 *
 * Only ever **append** to this list.
 */
export const TAG_COLOR_SWATCHES: { value: string; label: string }[] = [
  { value: taruviTokens.tagPalette[0].text, label: "Blue" },
  { value: taruviTokens.tagPalette[1].text, label: "Purple" },
  { value: taruviTokens.tagPalette[2].text, label: "Green" },
  { value: taruviTokens.tagPalette[3].text, label: "Orange" },
  { value: taruviTokens.tagPalette[4].text, label: "Teal" },
  { value: taruviTokens.tagPalette[5].text, label: "Pink" },
  { value: taruviTokens.tagPalette[6].text, label: "Lime" },
  { value: taruviTokens.tagPalette[7].text, label: "Rose" },
];

/** Usage filter modes. `used` / `unused` are resolved server-side — see `list.tsx`. */
export type TagUsageMode = "all" | "used" | "unused";

export const TAG_USAGE_MODE_LABELS: Record<TagUsageMode, string> = {
  all: "Any usage",
  used: "In use",
  unused: "Unused",
};

/**
 * Sentinel used when the "in use" filter is applied but no tag is used by any
 * contact: `id__in=<sentinel>` matches nothing, which is the correct result.
 * An empty `in` list would serialise to `id__in=` and match everything.
 */
export const NO_MATCH_ID = "00000000-0000-0000-0000-000000000000";
