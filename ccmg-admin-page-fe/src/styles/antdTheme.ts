import { theme, type ThemeConfig } from 'antd';

export type AppThemeMode = 'light' | 'dark';

// Token màu trung tâm giúp Ant Design đồng bộ với nhận diện giao diện hiện tại.
const baseTokens: ThemeConfig['token'] = {
  colorPrimary: '#2563eb', // Solid Blue hiện đại
  colorSuccess: '#10b981', // Solid Emerald
  colorWarning: '#f59e0b', // Solid Amber
  colorError: '#ef4444',   // Solid Red
  colorInfo: '#0ea5e9',    // Solid Sky
  borderRadius: 8,         // Vuông vức, cứng cáp hơn (Flat Design)
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
};

// Token sáng giữ nền sạch, phù hợp các màn hình quản trị dạng bảng và form.
const lightTokens: ThemeConfig['token'] = {
  colorBgLayout: '#e2e8f0', // Nền xám đậm hơn (Slate 200) để làm nổi bật Sidebar trắng và Card trắng
  colorBgContainer: '#ffffff', // Card nền trắng tinh
  colorText: '#0f172a',     // Slate 900 cho text chính
  colorTextSecondary: '#64748b',
  colorBorder: '#cbd5e1',   // Viền xám nhạt (Slate 300)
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
