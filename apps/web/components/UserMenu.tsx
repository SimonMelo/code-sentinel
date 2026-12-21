'use client';

import { useEffect, useState } from 'react';
import type { Me } from '@/lib/types';

export function UserMenu() {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then(setMe)
      .catch(() => setMe(null));
  }, []);

  if (!me) return null;

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    window.location.href = '/';
  }

  return (
    <div className="user">
      {me.avatarUrl && <img src={me.avatarUrl} alt="" className="avatar" />}
      <span>{me.login}</span>
      <button className="btn ghost small" onClick={logout}>
        Sair
      </button>
    </div>
  );
}
