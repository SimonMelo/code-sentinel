import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { parseSeverity, prisma, severityRank, User } from '@cs/core';
import { CurrentUser, SessionGuard } from './session';
import { ScanService } from './scan.service';

const MAX_FINDINGS = 5000;

@Controller('scans')
@UseGuards(SessionGuard)
export class ScansController {
  constructor(private readonly scans: ScanService) {}

  @Get(':id')
  async get(@CurrentUser() user: User, @Param('id') id: string) {
    const scan = await prisma.scan.findUnique({ where: { id } });
    if (!scan) throw new NotFoundException();
    await this.scans.assertAccess(user.id, scan.repositoryId);
    return scan;
  }

  /** Achados do scan + estado de triagem. Os filtros por tag são feitos no dashboard. */
  @Get(':id/findings')
  async findings(@CurrentUser() user: User, @Param('id') id: string) {
    const scan = await prisma.scan.findUnique({ where: { id } });
    if (!scan) throw new NotFoundException();
    await this.scans.assertAccess(user.id, scan.repositoryId);

    const [findings, triage] = await Promise.all([
      prisma.finding.findMany({ where: { scanId: id }, take: MAX_FINDINGS }),
      prisma.findingTriage.findMany({ where: { repositoryId: scan.repositoryId } }),
    ]);
    const triageByFp = new Map(triage.map((t) => [t.fingerprint, t]));

    const enriched = findings
      .map((f) => {
        const t = triageByFp.get(f.fingerprint);
        return { ...f, triageStatus: t?.status ?? 'open', issueNumber: t?.issueNumber ?? null, note: t?.note ?? null };
      })
      .sort(
        (a, b) =>
          severityRank(parseSeverity(b.severity, 'info')) - severityRank(parseSeverity(a.severity, 'info')) ||
          Number(b.isNew) - Number(a.isNew) ||
          (a.file ?? '').localeCompare(b.file ?? ''),
      );

    return { scan, findings: enriched, truncated: findings.length === MAX_FINDINGS };
  }
}
