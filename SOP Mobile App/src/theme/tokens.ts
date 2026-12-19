export interface ThemeColors {
  paper: string;
  secondary: string;
  card: string;
  ink: string;
  muted: string;
  border: string;
  saffron: string;
  saffronPressed: string;
  saffronText: string;
  success: string;
  successSoft: string;
  successText: string;
  late: string;
  lateSoft: string;
  lateText: string;
  missed: string;
  missedSoft: string;
  missedText: string;
  pending: string;
  pendingSoft: string;
  pendingText: string;
}

export const LIGHT_COLORS: ThemeColors = {
  paper: '#F4F1EA',
  secondary: '#ECE7DA',
  card: '#FFFFFF',
  ink: '#10303A',
  muted: '#6A7F84',
  border: '#E4E0D4',
  saffron: '#E8A317',
  saffronPressed: '#D48E0D',
  saffronText: '#10303A',
  success: '#2F8F5B',
  successSoft: 'rgba(47, 143, 91, 0.14)',
  successText: '#247348',
  late: '#D9822B',
  lateSoft: 'rgba(217, 130, 43, 0.14)',
  lateText: '#A85F16',
  missed: '#C0392B',
  missedSoft: 'rgba(192, 57, 43, 0.14)',
  missedText: '#9F2B1F',
  pending: '#6A7F84',
  pendingSoft: 'rgba(106, 127, 132, 0.14)',
  pendingText: '#495C61',
};

export const DARK_COLORS: ThemeColors = {
  paper: '#0B1B1F',
  secondary: '#0F2328',
  card: '#142C32',
  ink: '#EEF4F2',
  muted: '#8FA8AC',
  border: '#244047',
  saffron: '#E8A317',
  saffronPressed: '#F2BC4B',
  saffronText: '#10303A',
  success: '#38A86C',
  successSoft: 'rgba(56, 168, 108, 0.18)',
  successText: '#66DBA0',
  late: '#E6933E',
  lateSoft: 'rgba(230, 147, 62, 0.18)',
  lateText: '#F5B06C',
  missed: '#E05244',
  missedSoft: 'rgba(224, 82, 68, 0.18)',
  missedText: '#F68478',
  pending: '#8FA8AC',
  pendingSoft: 'rgba(143, 168, 172, 0.16)',
  pendingText: '#B7CBCE',
};

export const RADIUS = {
  sm: 10,
  md: 12,
  lg: 16,
  pill: 999,
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};
