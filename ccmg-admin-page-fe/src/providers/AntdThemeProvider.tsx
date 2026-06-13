import React from 'react';
import { App as AntdApp, ConfigProvider } from 'antd';
import { buildAntdThemeConfig, type AppThemeMode } from '../styles/antdTheme';

type AntdThemeProviderProps = {
  children: React.ReactNode;
};

const normalizeThemeMode = (value: string | null | undefined): AppThemeMode => (
  value === 'dark' ? 'dark' : 'light'
);

const readDocumentThemeMode = (): AppThemeMode => {
  if (typeof document === 'undefined') return 'light';
  return normalizeThemeMode(document.documentElement.getAttribute('data-theme'));
};

const AntdThemeProvider = ({ children }: AntdThemeProviderProps) => {
  const [themeMode, setThemeMode] = React.useState<AppThemeMode>(readDocumentThemeMode);

  React.useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const rootElement = document.documentElement;

    // Đồng bộ với source of truth hiện tại: AdminLayout cập nhật data-theme trên thẻ html.
    const syncThemeMode = () => {
      setThemeMode(readDocumentThemeMode());
    };

    syncThemeMode();

    // Theo dõi thay đổi data-theme để Ant Design tự đổi token khi người dùng bật/tắt dark mode.
    const observer = new MutationObserver(syncThemeMode);
    observer.observe(rootElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    return () => observer.disconnect();
  }, []);

  return (
    <ConfigProvider theme={buildAntdThemeConfig(themeMode)}>
      <AntdApp>{children}</AntdApp>
    </ConfigProvider>
  );
};

export default AntdThemeProvider;
