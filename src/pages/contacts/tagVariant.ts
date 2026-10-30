import { taruviTokens } from "../../theme/themeOptions";

/**
 * Deterministic pastel-chip variant for a tag name (UI_Guidelines §2).
 *
 * The order here matches `taruviTokens.tagPalette`, so a tag keeps the same
 * colour on every screen and across reloads. Only ever **append** to that
 * palette — reordering it repaints every existing tag.
 */
const TAG_VARIANTS = [
  "tagBlue",
  "tagPurple",
  "tagGreen",
  "tagOrange",
  "tagTeal",
  "tagPink",
  "tagLime",
  "tagRose",
] as const;

export type TagVariant = (typeof TAG_VARIANTS)[number];

export const tagVariant = (name: string): TagVariant => {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return TAG_VARIANTS[hash % Math.min(TAG_VARIANTS.length, taruviTokens.tagPalette.length)];
};
