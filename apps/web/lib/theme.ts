import { theme, type ThemeConfig } from 'antd';

export const palette = {
  bg: '#0a0c16',
  bgElevated: '#12152a',
  panel: '#161a33',
  border: '#272c52',
  text: '#edeefa',
  muted: '#8d90b8',
  accent: '#c98f42',
  accent2: '#8a7cf0',
  critical: '#ef4b5f',
  high: '#f0893a',
  medium: '#e8c04a',
  low: '#3fcf8e',
  info: '#8d90b8',
};

export const severityColor: Record<string, string> = {
  critical: palette.critical,
  high: palette.high,
  medium: palette.medium,
  low: palette.low,
  info: palette.info,
};

export const statusColor: Record<string, string> = {
  queued: palette.muted,
  running: palette.accent2,
  completed: palette.low,
  failed: palette.critical,
};

export const gateColor: Record<string, string> = {
  success: palette.low,
  failure: palette.critical,
  neutral: palette.muted,
};

export const toolColor: Record<string, string> = {
  ok: palette.muted,
  skipped: palette.muted,
  error: palette.critical,
};

export const antdTheme: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: palette.accent,
    colorLink: palette.accent2,
    colorBgBase: palette.bg,
    colorBgContainer: palette.panel,
    colorBgElevated: palette.bgElevated,
    colorBgLayout: palette.bg,
    colorBorder: palette.border,
    colorBorderSecondary: palette.border,
    colorText: palette.text,
    colorTextSecondary: palette.muted,
    colorTextTertiary: palette.muted,
    colorError: palette.critical,
    colorWarning: palette.medium,
    colorSuccess: palette.low,
    colorInfo: palette.accent2,
    borderRadius: 10,
    fontFamily: "'Trebuchet MS', 'Segoe UI', ui-sans-serif, system-ui, -apple-system, Roboto, sans-serif",
    fontSize: 14,
  },
  components: {
    Layout: { headerBg: palette.panel, bodyBg: palette.bg },
    Table: { headerBg: palette.bgElevated, rowHoverBg: palette.bgElevated },
    Card: { colorBgContainer: palette.panel },
    Tag: { borderRadiusSM: 999 },
    Alert: {
      colorErrorBg: 'rgba(239, 75, 95, 0.12)',
      colorErrorBorder: 'rgba(239, 75, 95, 0.35)',
      colorWarningBg: 'rgba(232, 192, 74, 0.12)',
      colorWarningBorder: 'rgba(232, 192, 74, 0.35)',
      colorInfoBg: 'rgba(138, 124, 240, 0.12)',
      colorInfoBorder: 'rgba(138, 124, 240, 0.35)',
      colorSuccessBg: 'rgba(63, 207, 142, 0.12)',
      colorSuccessBorder: 'rgba(63, 207, 142, 0.35)',
    },
    Tooltip: { colorBgSpotlight: palette.bgElevated, colorTextLightSolid: palette.text },
  },
};
