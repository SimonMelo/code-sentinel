'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BrandMark } from '@/components/BrandMark';
import { UserMenu } from '@/components/UserMenu';

export function AppHeader() {
  const pathname = usePathname();
  if (pathname === '/') return null;

  return (
    <header className="topbar">
      <Link href="/repos" className="brand">
        <BrandMark size={26} />
        <span>Code Sentinel</span>
      </Link>
      <UserMenu />
    </header>
  );
}
