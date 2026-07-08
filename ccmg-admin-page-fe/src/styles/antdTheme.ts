import { theme, type ThemeConfig } from 'antd';

export type AppThemeMode = 'light' | 'dark';

// Token màu trung tâm giúp Ant Design đồng bộ với nhận diện giao diện hiện tại.
const baseTokens: ThemeConfig['token'] = {
  colorPrimary: '#1f6fb5',
  borderRadius: 10,
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
};

// Token sáng giữ nền sạch, phù hợp các màn hình quản trị dạng bảng và form.
const lightTokens: ThemeConfig['token'] = {
  colorBgLayout: '#f5f7fb',
  colorBgContainer: '#ffffff',
  colorText: '#1f2937',
  colorTextSecondary: '#64748b',
  colorBorder: '#d8e0ec',
};

// Token tối thay thế dần các override trong darkTheme.css bằng theme chính thức của Ant Design.
const darkTokens: ThemeConfig['token'] = {
  colorBgLayout: '#0f172a',
  colorBgContainer: '#101b30',
  colorBgElevated: '#14233a',
  colorText: '#e6eef9',
  colorTextSecondary: '#9fb0c7',
  colorBorder: '#243753',
};

// Cấu hình theme mặc định của ứng dụng
export const buildAntdThemeConfig = (mode: AppThemeMode): ThemeConfig => ({
  algorithm: mode === 'dark' ? theme.darkAlgorithm : theme.defaultAlgorithm,
  token: {
    ...baseTokens,
    ...(mode === 'dark' ? darkTokens : lightTokens),
  },
});
