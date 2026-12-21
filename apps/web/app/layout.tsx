import type { Metadata } from 'next';
import Link from 'next/link';
import { UserMenu } from '@/components/UserMenu';
import './globals.css';

export const metadata: Metadata = {
  title: 'Code Sentinel',
  description: 'Segurança, vulnerabilidades e code review dos seus repositórios do GitHub',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <header className="topbar">
          <Link href="/repos" className="brand">
            <span className="brand-mark">◆</span> Code Sentinel
          </Link>
          <UserMenu />
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
