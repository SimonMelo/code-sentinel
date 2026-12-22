'use client';

import { useEffect, useState } from 'react';
import { LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Dropdown, Space } from 'antd';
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
    <Dropdown
      menu={{
        items: [{ key: 'logout', label: 'Sair', icon: <LogoutOutlined />, onClick: logout }],
      }}
      trigger={['click']}
    >
      <Space className="user-menu" align="center">
        <Avatar size={28} src={me.avatarUrl} icon={<UserOutlined />} />
        <span>{me.login}</span>
      </Space>
    </Dropdown>
  );
}
