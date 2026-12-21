import { SEVERITIES, SEVERITY_LABEL } from '@/lib/format';
import type { Severity } from '@/lib/types';

export function SeverityCounts({ counts }: { counts: Partial<Record<Severity, number>> }) {
  return (
    <div className="sev-counts">
      {SEVERITIES.filter((s) => s !== 'info').map((s) => (
        <span key={s} className={`sev-count sev-${s}`} title={SEVERITY_LABEL[s]}>
          {counts[s] ?? 0}
        </span>
      ))}
    </div>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={`badge sev-${severity}`}>{SEVERITY_LABEL[severity]}</span>;
}
