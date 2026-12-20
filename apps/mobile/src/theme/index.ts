export const colors = {
  background: '#0f0d14',
  surface: '#1b1824',
  surfaceRaised: '#262233',
  border: '#3a3448',
  text: '#f2eff7',
  textMuted: '#a59fb4',
  textFaint: '#6f6880',
  accent: '#9b6bff',
  accentText: '#ffffff',
  danger: '#ff5c7a',
  warning: '#ffb547',
  success: '#4fd18b',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 16,
  pill: 999,
} as const;

export const fontSizes = {
  caption: 12,
  body: 15,
  subtitle: 17,
  title: 22,
  hero: 30,
} as const;

/** Team and category colors offered when hosting a game. */
export const PALETTE = [
  '#9b6bff',
  '#4fd18b',
  '#ff8a3d',
  '#3db8ff',
  '#ff5c7a',
  '#ffd23d',
  '#3dffd8',
  '#d36bff',
] as const;
