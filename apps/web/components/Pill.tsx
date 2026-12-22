import type { CSSProperties, ReactNode } from 'react';

export function Pill({ color, children, style }: { color: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 10px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        lineHeight: '18px',
        whiteSpace: 'nowrap',
        color,
        background: `${color}1f`,
        border: `1px solid ${color}55`,
        ...style,
      }}
    >
      {children}
    </span>
  );
}
