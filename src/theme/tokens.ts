/**
 * FilterGo design tokens.
 * Extracted from the live FilterGo portal (filtergo-proposal-tweaks.vercel.app).
 * Every color/size used in components should come from here or from the MUI theme.
 */

export const colors = {
  // Brand
  green: '#2DA551', // primary actions, links, active tab, logo
  greenHover: '#259647',
  greenSoft: 'rgba(45, 165, 81, 0.10)', // note cards, soft chips, selected rows
  lime: '#8BEE6B', // active sidebar item, Web/Mob toggle

  // Neutrals (ink → paper)
  ink: '#262527', // primary text, sidebar background
  ink800: '#444446', // section titles, sidebar borders
  inkCell: '#374151', // medium-weight table keys
  gray900: '#111827', // invoice # links in the bills register
  gray500: '#6B7280', // bill date cells
  ink700: '#6A6A70', // secondary text, icons
  ink600: '#86868B', // labels, muted text
  ink500: '#AEAEB2', // disabled, placeholders
  ink400: '#D0CFD2', // hover borders
  line: '#E6E6E7', // borders, dividers
  lineSoft: '#EEEEEF', // row rules inside a container: `line` 30% lighter
  lineFaint: '#F4F4F5', // rules between rows of one group, so the group reads as one block
  surface: '#F5F5F6', // inactive stepper, muted fills
  surfaceAlt: '#F6F6F8', // table header
  rowHover: '#FAFAFA', // neutral grey behind a hovered table row
  totalFill: '#FAFAFA', // background of total lines in bills and tables
  paper: '#FFFFFF',

  // Status
  red: '#B32318',
  redSoft: '#FEF3F2',
  amber: '#B54708',
  amberSoft: '#FFFAEB',
  amberTint: '#FFFAEB', // amber tag fill = warning 50; tags pair a 50 fill with 700 text, like blue (#EFF8FF / #175CD3)
  // Yellow from the same status palette: yellow 700 text on yellow 50, the same 50/700 pairing as the blue tag.
  // Amber icon tile (alert-style badge): warning 100 fill, warning 600 glyph.
  amberIcon: '#DC6803',
  amberIconSoft: '#FEF0C7',
  // Neutral chip text: a step darker than ink700 so grey tags read clearly on their grey fill.
  chipNeutral: '#5B5B5F',
  yellow: '#A15C07',
  yellowSoft: '#FEFBE8',
  blue: '#175CD3',
  blueSoft: '#EFF8FF',
  purple: '#7A5AF8',
  purpleSoft: '#F4F3FF',
  greenText: '#067647',
  greenTextSoft: '#ECFDF3',
} as const;

export const radius = {
  sm: 6,
  md: 8, // inputs, buttons, nav items
  lg: 12, // cards
  pill: 999,
} as const;

export const layout = {
  sidebarWidth: 76,
  sidebarExpandedWidth: 232,
  topBarHeight: 55,
  contentPadding: 32,
} as const;

/**
 * Type scale. Labels: tabs, table headers, stat and field labels, group rows, pills. Body: table entries and text.
 * Sizes differ only between these steps; within a step, weight and colour carry the difference.
 */
export const type = { label: 12, body: 13, heading: 16, title: 24 } as const;

export const fontFamily = 'Inter, ui-sans-serif, system-ui, sans-serif';

/**
 * Motion: one set of timings and one easing for every micro-interaction. Only opacity, transform, colour, border and
 * shadow animate, so nothing shifts the layout. Closing runs about 30% faster than opening.
 */
export const motion = {
  /** Hover and press. */
  fast: 120,
  /** Small things appearing or closing: menus, tooltips, tags. */
  base: 180,
  /** Panels and drawers. */
  panel: 240,
  ease: 'cubic-bezier(0.2, 0, 0, 1)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
} as const;

/** `transition` for the given CSS properties at a motion duration. */
export const transition = (props: string[], ms: number = motion.fast) => props.map((p) => `${p} ${ms}ms ${motion.ease}`).join(', ');

export const shadows = {
  xs: '0px 1px 2px rgba(16, 24, 40, 0.05)',
  focusRing: '0 0 0 4px rgba(45, 165, 81, 0.16)',
  menu: '0px 12px 16px -4px rgba(16, 24, 40, 0.08), 0px 4px 6px -2px rgba(16, 24, 40, 0.03)',
} as const;
