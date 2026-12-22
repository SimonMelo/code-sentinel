import { Space, Tooltip } from 'antd';
import { Pill } from '@/components/Pill';
import { SEVERITIES, SEVERITY_LABEL } from '@/lib/format';
import { severityColor } from '@/lib/theme';
import type { Severity } from '@/lib/types';

export function SeverityCounts({ counts }: { counts: Partial<Record<Severity, number>> }) {
  return (
    <Space size={6} wrap>
      {SEVERITIES.filter((s) => s !== 'info' && counts[s]).map((s) => (
        <Tooltip key={s} title={SEVERITY_LABEL[s]}>
          <span>
            <Pill color={severityColor[s]}>{counts[s]}</Pill>
          </span>
        </Tooltip>
      ))}
    </Space>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Pill color={severityColor[severity]}>{SEVERITY_LABEL[severity]}</Pill>;
}
