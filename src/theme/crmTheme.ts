import { ThemeOptions } from "@mui/material/styles";
// Augments MUI's `components` type with MuiDataGrid so the override below typechecks.
import type {} from "@mui/x-data-grid/themeAugmentation";

/**
 * CRM template — MUI theme. **A familiar CRM layout, the template's own colour.**
 *
 * **This deliberately replaces the Taruvi design system** (`themeOptions.ts` /
 * `UI_Guidelines.md`). The layout follows a familiar, widely used CRM
 * interface so users don't have to relearn one, so that *structure* wins over
 * the base template's. `themeOptions.ts` is left untouched on disk so the
 * template stays upgradable and this is reversible by pointing
 * `src/theme/themeOptions.ts` back at it.
 *
 * **The palette is not the reference's (changed 2026-08-17).** Matching both
 * the layout and the colour made the app read as a clone rather than as its
 * own product. So the accent and chrome come from the app logo
 * (originally sampled by pixel frequency;
 * swap `PRIMARY`/`CHROME` below to rebrand), while the geometry
 * below stays as measured. Muscle memory is preserved; the identity isn't
 * borrowed.
 *
 * The geometry was read off the original design reference with
 * `getComputedStyle`, not eyeballed from screenshots. Colour values in this
 * table are superseded by the brand constants beneath it:
 *
 * | Surface            | Value                                            |
 * |--------------------|--------------------------------------------------|
 * | Body text          | IBM Plex Sans 14px, `#1F2129`                    |
 * | Muted / table head | 12px 500, `#5F667E`, sentence case                |
 * | Primary action     | `#004CFF`, 4px radius, sentence case, weight 400 |
 * | Secondary action   | white, 1px `#9EA5B2`, 4px radius                 |
 * | Inputs             | 36px tall, 4px radius, 1px `#CED3E0`, white      |
 * | Table row          | 54px, divider `#CED3E0`                          |
 * | Top chrome         | `#00001F`, 56px                                  |
 * | Kanban stage head  | 14px 600, white on saturated fill, 6px 6px 0 0   |
 *
 * Two departures from a literal copy, both deliberate:
 *
 * 1. The reference sets headings in **Owners**, a licensed Sharp Type face we
 *    have no right to serve. IBM Plex Sans at weight 600 with the same 1px
 *    tracking is the closest legitimate substitute, and it's already the body
 *    face there.
 * 2. The reference renders some button labels near-black on `#004CFF` (2.5:1). White is
 *    used here instead (7.5:1). Copying that particular detail would make the
 *    primary action harder to read for the sake of fidelity to a bug.
 */

// ─── Module augmentation: category/tag chip variants ────────────────
declare module "@mui/material/Chip" {
  interface ChipPropsVariantOverrides {
    tagBlue: true;
    tagPurple: true;
    tagGreen: true;
    tagOrange: true;
    tagTeal: true;
    tagPink: true;
    tagLime: true;
    tagRose: true;
  }
}

const FONT_STACK =
  "'IBM Plex Sans', 'Franklin Gothic', 'ITC Franklin Gothic', helvetica, arial, sans-serif";

/**
 * The brand blue, the template's default accent — replace it with your own brand
 * colour. White on it measures **8.42:1**, better than the 7.46:1 of the
 * reference blue it replaces.
 */
const PRIMARY = "#0048A8";
const PRIMARY_HOVER = "#003A8A";

const INK = "#1F2129";
const INK_DEEP = "#00002D";
const MUTED = "#5F667E";
const BORDER = "#CED3E0";
const BORDER_STRONG = "#9EA5B2";
const BORDER_SOFT = "#E4E7EE";
/**
 * Top bar and icon rail. The deep navy from the logo's darker passages
 * (`#082850` / `#002048`), enriched a little for a large flat surface.
 * White on it is 15.2:1.
 */
const CHROME = "#0A2647";

/**
 * Token bag, exported under the name the app already imports.
 *
 * The **key paths are load-bearing** — `status.*`, `tagPalette[n].bg/.text`,
 * `spacing.cardPadding`, `radius.lg`, `shadow.card`, `surface.borderLight`,
 * `button.primaryDefault`, `font.title`, `fontSize.formLabel`,
 * `letterSpacing.cardTitle` and `neutral[500]` are all referenced from pages.
 * Values changed; shape did not, so nothing had to be touched call-site side.
 */
export const crmTokens = {
  font: { body: FONT_STACK, title: FONT_STACK },

  fontSize: {
    body: 14,
    dense: 13,
    formLabel: 12,
    cardTitle: 13,
    tableHead: 12,
  },

  letterSpacing: {
    cardTitle: "0.01em",
    heading: "0.5px",
  },

  radius: { sm: 4, md: 4, lg: 6, xl: 6, xxl: 8 },

  spacing: { cardPadding: 20, cardTitleMb: 14 },

  shadow: {
    card: "0 1px 2px rgba(0,0,45,0.08)",
    cardDark: "0 1px 2px rgba(0,0,0,0.5)",
    focusRing: `0 0 0 2px ${PRIMARY}`,
  },

  surface: {
    // A hair of blue in the page ground, so the app sits in the brand's family
    // rather than on neutral grey. Barely nameable on its own; visible as a
    // whole screen.
    bg: "#F5F7FB",
    paper: "#FFFFFF",
    border: BORDER,
    borderLight: BORDER_SOFT,
    borderStrong: BORDER_STRONG,
    chrome: CHROME,
  },

  button: {
    primaryDefault: PRIMARY,
    primaryFill: PRIMARY,
    primaryHover: PRIMARY_HOVER,
  },

  text: { primary: INK, secondary: MUTED, deep: INK_DEEP },

  neutral: {
    50: "#F7F8FA",
    100: "#EEF0F4",
    200: BORDER_SOFT,
    300: BORDER,
    400: BORDER_STRONG,
    500: MUTED,
    600: "#4A5169",
    700: "#343A4D",
    800: "#252A38",
    900: INK_DEEP,
  },

  /**
   * Kanban stage fills, sampled from the reference board. They run
   * saturated with white labels — that board is the screen a sales team reads
   * fastest, and washed-out columns would be the most obvious regression.
   */
  status: {
    open: "#00A5A0",
    inProgress: PRIMARY,
    todo: "#5F667E",
    review: "#F5901E",
    completeChip: "#0E9F6E",
    complete: "#0E9F6E",
    resolved: "#0E9F6E",
    onHold: "#7B4FD3",
    onHoldAlt: "#7B4FD3",
    delayed: "#F3376B",
    delayedAlt: "#F3376B",
    underReview: "#F5901E",
    chartPrimary: PRIMARY,
  },

  /**
   * Tag rotation. Pairs are carried over unchanged from the Taruvi palette —
   * they are already contrast-measured, and `tagVariant()` hashes a tag name to
   * an index, so reordering or re-hueing would silently repaint every existing
   * tag in existing data.
   */
  tagPalette: [
    { bg: "#E0F6FE", text: "#004369" },
    { bg: "#EDE7F6", text: "#4527A0" },
    { bg: "#E8F5E9", text: "#1B5E20" },
    { bg: "#FFF3E0", text: "#BF360C" },
    { bg: "#C8F7F3", text: "#00514D" },
    { bg: "#FFE5FB", text: "#68315B" },
    { bg: "#EFF0D1", text: "#41480E" },
    { bg: "#FFE4DF", text: "#732F2C" },
  ],
} as const;

/* ─────────────────────────────── typography ───────────────────────── */

const heading = (size: number, weight = 600) => ({
  fontFamily: FONT_STACK,
  fontSize: size,
  fontWeight: weight,
  letterSpacing: crmTokens.letterSpacing.heading,
  lineHeight: 1.3,
  // AC never shouts — no uppercase headings anywhere in their product.
  textTransform: "none" as const,
});

const typography = {
  fontFamily: FONT_STACK,
  fontSize: 14,
  h1: heading(26),
  h2: heading(20),
  h3: heading(18),
  h4: heading(16),
  h5: heading(15),
  h6: heading(14),
  subtitle1: { fontFamily: FONT_STACK, fontSize: 14, fontWeight: 600 },
  subtitle2: { fontFamily: FONT_STACK, fontSize: 13, fontWeight: 600 },
  body1: { fontFamily: FONT_STACK, fontSize: 14, lineHeight: 1.55 },
  body2: { fontFamily: FONT_STACK, fontSize: 13, lineHeight: 1.55 },
  caption: { fontFamily: FONT_STACK, fontSize: 12, color: MUTED },
  button: {
    fontFamily: FONT_STACK,
    fontSize: 14,
    fontWeight: 500,
    textTransform: "none" as const,
    letterSpacing: "normal",
  },
};

const shape = { borderRadius: crmTokens.radius.md };

/* ─────────────────────────────── components ───────────────────────── */

const componentOverrides = (mode: "light" | "dark"): ThemeOptions["components"] => {
  const isLight = mode === "light";
  const paper = isLight ? "#FFFFFF" : "#151824";
  const divider = isLight ? BORDER : "rgba(255,255,255,0.12)";
  const fieldBorder = isLight ? BORDER : "rgba(255,255,255,0.23)";
  const headText = isLight ? MUTED : "#A9B0C5";

  return {
    MuiCssBaseline: {
      styleOverrides: {
        body: { fontFamily: FONT_STACK, fontSize: 14 },
      },
    },

    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 500,
          fontSize: 14,
          borderRadius: crmTokens.radius.sm,
          padding: "8px 14px",
          minHeight: 36,
          // Coarse pointers still get a 44px target — the reference's 36px buttons are
          // a desktop-app assumption this CRM shouldn't inherit on tablets.
          "@media (pointer: coarse)": { minHeight: 44 },
        },
        contained: {
          backgroundColor: PRIMARY,
          color: "#FFFFFF",
          "&:hover": { backgroundColor: PRIMARY_HOVER },
        },
        outlined: {
          borderColor: isLight ? BORDER_STRONG : "rgba(255,255,255,0.3)",
          color: isLight ? INK : "#E8EAF2",
          "&:hover": {
            borderColor: isLight ? MUTED : "rgba(255,255,255,0.5)",
            backgroundColor: isLight ? "rgba(0,76,255,0.04)" : "rgba(255,255,255,0.06)",
          },
        },
        text: { color: PRIMARY },
        sizeSmall: { minHeight: 30, padding: "4px 10px", fontSize: 13 },
      },
    },

    MuiIconButton: {
      styleOverrides: {
        root: { borderRadius: crmTokens.radius.sm, color: isLight ? MUTED : "#A9B0C5" },
      },
    },

    MuiLink: {
      styleOverrides: {
        root: {
          color: isLight ? PRIMARY : "#7FA6FF",
          textDecoration: "none",
          fontWeight: 500,
          "&:hover": { textDecoration: "underline" },
        },
      },
    },

    /* ── form fields ───────────────────────────────────────────────── */
    MuiTextField: { defaultProps: { size: "small", variant: "outlined" } },

    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: crmTokens.radius.sm,
          backgroundColor: isLight ? "#FFFFFF" : "rgba(255,255,255,0.04)",
          fontSize: 14,
          "& .MuiOutlinedInput-notchedOutline": { borderColor: fieldBorder },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: isLight ? BORDER_STRONG : "rgba(255,255,255,0.4)",
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: PRIMARY,
            borderWidth: 2,
          },
        },
        input: {
          // 16px on touch devices only: below that iOS zooms the viewport on
          // focus. AC ships 14px everywhere and has that bug.
          padding: "8px 12px",
          "@media (pointer: coarse)": { fontSize: 16 },
        },
        inputSizeSmall: { padding: "7px 12px" },
      },
    },

    MuiInputLabel: {
      styleOverrides: {
        root: { fontSize: 13, color: MUTED, "&.Mui-focused": { color: PRIMARY } },
      },
    },

    MuiFormHelperText: {
      styleOverrides: { root: { fontSize: 12, marginLeft: 2 } },
    },

    MuiSelect: { defaultProps: { size: "small" } },

    /* ── tables ────────────────────────────────────────────────────── */
    MuiTableCell: {
      styleOverrides: {
        root: {
          fontSize: 14,
          padding: "12px 16px",
          borderBottom: `1px solid ${divider}`,
        },
        head: {
          fontSize: 12,
          fontWeight: 500,
          color: headText,
          // The reference's column headers are sentence case, not the template's caps.
          textTransform: "none",
          letterSpacing: "normal",
          backgroundColor: "transparent",
        },
      },
    },

    MuiDataGrid: {
      styleOverrides: {
        root: {
          border: `1px solid ${divider}`,
          borderRadius: crmTokens.radius.lg,
          fontSize: 14,
          "--DataGrid-overlayHeight": "260px",
        },
        columnHeader: { paddingLeft: 16, paddingRight: 16 },
        // The selection column is 50px wide and holds a 42px checkbox, so the
        // 16px of horizontal padding every other cell and header gets leaves it
        // 18px to sit in: the header checkbox clipped at the grid edge and the
        // row checkboxes pushed into the first data column. Padding off, centred
        // in its own column instead.
        columnHeaderCheckbox: { paddingLeft: 0, paddingRight: 0 },
        cellCheckbox: { padding: 0, justifyContent: "center" },
        columnHeaderTitle: {
          fontSize: 12,
          fontWeight: 500,
          color: headText,
          textTransform: "none",
          letterSpacing: "normal",
        },
        cell: {
          display: "flex",
          alignItems: "center",
          lineHeight: "inherit",
          padding: "0 16px",
          borderBottom: `1px solid ${divider}`,
          "&:focus, &:focus-within": {
            outline: `2px solid ${PRIMARY}`,
            outlineOffset: -2,
          },
        },
        row: {
          "&:hover": { backgroundColor: isLight ? "rgba(0,76,255,0.03)" : "rgba(255,255,255,0.04)" },
          "&.Mui-selected": {
            backgroundColor: isLight ? "rgba(0,76,255,0.06)" : "rgba(255,255,255,0.08)",
            "&:hover": { backgroundColor: isLight ? "rgba(0,76,255,0.09)" : "rgba(255,255,255,0.12)" },
          },
        },
      },
    },

    /* ── surfaces ──────────────────────────────────────────────────── */
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          borderRadius: crmTokens.radius.lg,
          padding: crmTokens.spacing.cardPadding,
          border: `1px solid ${isLight ? BORDER_SOFT : "rgba(255,255,255,0.1)"}`,
          boxShadow: isLight ? crmTokens.shadow.card : crmTokens.shadow.cardDark,
          backgroundColor: paper,
          backgroundImage: "none",
        },
      },
    },

    MuiCardHeader: {
      styleOverrides: {
        root: { padding: 0, marginBottom: crmTokens.spacing.cardTitleMb },
        title: {
          fontFamily: FONT_STACK,
          fontSize: 13,
          fontWeight: 600,
          textTransform: "none",
          letterSpacing: crmTokens.letterSpacing.cardTitle,
          color: isLight ? INK : "#E8EAF2",
        },
      },
    },

    MuiCardContent: {
      styleOverrides: { root: { padding: 0, "&:last-child": { paddingBottom: 0 } } },
    },

    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: "none" },
        rounded: { borderRadius: crmTokens.radius.lg },
      },
    },

    MuiDialog: {
      styleOverrides: { paper: { borderRadius: crmTokens.radius.xxl, padding: 4 } },
    },

    MuiDialogTitle: {
      styleOverrides: {
        root: { fontFamily: FONT_STACK, fontSize: 18, fontWeight: 600, letterSpacing: "0.5px" },
      },
    },

    /* ── chips, tabs, misc ─────────────────────────────────────────── */
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          fontFamily: FONT_STACK,
          fontSize: 12,
          fontWeight: 500,
          textTransform: "none",
          height: 24,
        },
      },
      variants: crmTokens.tagPalette.map((entry, index) => ({
        props: {
          variant: (
            [
              "tagBlue",
              "tagPurple",
              "tagGreen",
              "tagOrange",
              "tagTeal",
              "tagPink",
              "tagLime",
              "tagRose",
            ] as const
          )[index],
        },
        style: { backgroundColor: entry.bg, color: entry.text, textTransform: "none" as const },
      })),
    },

    MuiTabs: {
      styleOverrides: {
        indicator: { height: 2, backgroundColor: PRIMARY },
      },
    },

    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontSize: 14,
          fontWeight: 500,
          minHeight: 44,
          color: MUTED,
          "&.Mui-selected": { color: isLight ? INK : "#FFFFFF" },
        },
      },
    },

    MuiAlert: {
      styleOverrides: { root: { borderRadius: crmTokens.radius.sm, fontSize: 14 } },
    },

    MuiTooltip: {
      styleOverrides: {
        tooltip: { backgroundColor: CHROME, fontSize: 12, borderRadius: crmTokens.radius.sm },
      },
    },

    MuiAvatar: { styleOverrides: { root: { width: 32, height: 32, fontSize: 13 } } },

    MuiSkeleton: { defaultProps: { animation: "wave" } },
  };
};

/* ─────────────────────────────── themes ───────────────────────────── */

export const lightThemeOptions: ThemeOptions = {
  palette: {
    mode: "light",
    primary: { main: PRIMARY, dark: PRIMARY_HOVER, light: "#4D82FF", contrastText: "#FFFFFF" },
    secondary: { main: MUTED, contrastText: "#FFFFFF" },
    error: { main: "#D92D46", contrastText: "#FFFFFF" },
    warning: { main: "#F5901E", contrastText: INK },
    info: { main: PRIMARY, contrastText: "#FFFFFF" },
    success: { main: "#0E9F6E", contrastText: "#FFFFFF" },
    grey: { ...crmTokens.neutral },
    background: { default: crmTokens.surface.bg, paper: "#FFFFFF" },
    text: { primary: INK, secondary: MUTED, disabled: "#9AA1B4" },
    divider: BORDER,
  },
  typography,
  shape,
  components: componentOverrides("light"),
};

export const darkThemeOptions: ThemeOptions = {
  palette: {
    mode: "dark",
    primary: { main: "#5B8BFF", dark: PRIMARY, light: "#8FB0FF", contrastText: "#00102E" },
    secondary: { main: "#A9B0C5", contrastText: "#00102E" },
    error: { main: "#FF6B82", contrastText: "#2A0008" },
    warning: { main: "#FFB65C", contrastText: "#2A1600" },
    info: { main: "#5B8BFF", contrastText: "#00102E" },
    success: { main: "#3FCF97", contrastText: "#00220F" },
    grey: { ...crmTokens.neutral },
    background: { default: "#0E111A", paper: "#151824" },
    text: { primary: "#F2F4F9", secondary: "#A9B0C5", disabled: "#6C7489" },
    divider: "rgba(255,255,255,0.12)",
  },
  typography,
  shape,
  components: componentOverrides("dark"),
};
