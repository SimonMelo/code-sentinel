import type { Metadata } from 'next';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { ConfigProvider } from 'antd';
import { AppHeader } from '@/components/AppHeader';
import { antdTheme } from '@/lib/theme';
import './globals.css';

export const metadata: Metadata = {
  title: 'Code Sentinel',
  description: 'Segurança, vulnerabilidades e code review dos seus repositórios do GitHub',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <AntdRegistry>
          <ConfigProvider theme={antdTheme}>
            <div className="app-shell">
              <AppHeader />
              <main className="container">{children}</main>
            </div>
          </ConfigProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
