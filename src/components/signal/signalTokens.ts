/**
 * Signal platform look, measured from the Signal Hub reference (screenshot at ~1.28x, Inter).
 * The franchise report sits inside that portal, so it follows these values instead of the FilterGo tokens;
 * only the accent is FilterGo green.
 */
export const sg = {
  // Text
  ink: '#1E1E1E', // titles, breadcrumb values, stat values
  black: '#000000', // side panel labels
  body: '#414141', // user name, nav links, table cells
  heading: '#404040', // section heading
  label: '#575759', // stat labels
  muted: '#666666', // subtitle, filter dropdowns
  value: '#68676A', // side panel values
  subtle: '#858487', // user role, breadcrumb prefixes
  th: '#616161', // table header text
  icon: '#65646B', // bell, chevrons
  slash: '#ACACAC', // breadcrumb separators
  // Surfaces and lines
  paper: '#FFFFFF',
  panel: '#F9F9F9', // left panel
  tile: '#F6F6F6', // stat icon tiles, table header row
  line: '#E7E7E7',
  // Accent (FilterGo green in place of Signal blue)
  accent: '#2DA551',
  accentHover: '#259647',
  accentSoft: 'rgba(45, 165, 81, 0.10)',
} as const;

export const sgSize = {
  headerHeight: 85,
  breadcrumbHeight: 76,
  headerPx: 44,
  gutter: 36,
  panelWidth: 268,
  panelTitleHeight: 72,
  titleRowHeight: 77,
  statsHeight: 90,
} as const;
