import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { env, githubPaginate, githubRequest, prisma, TriageStatus, User } from '@cs/core';
import { asUser, CurrentUser, SessionGuard, userGithubToken } from './session';
import { ScanService } from './scan.service';

interface GhRepo {
  id: number;
  full_name: string;
  private: boolean;
  default_branch: string;
  language: string | null;
}

const TRIAGE_STATUSES = Object.values(TriageStatus) as string[];

@Controller('repos')
@UseGuards(SessionGuard)
export class ReposController {
  constructor(private readonly scans: ScanService) {}

  /** Repositórios que o usuário enxerga através das instalações do GitHub App. */
  @Get('available')
  async available(@CurrentUser() user: User) {
    const token = userGithubToken(user);
    return asUser(async () => {
      const { installations } = await githubRequest<{ installations: Array<{ id: number; account?: { login: string } }> }>(
        token,
        'GET',
        '/user/installations?per_page=100',
      );
      const monitored = await prisma.repository.findMany({ where: { enabled: true }, select: { id: true, githubId: true } });
      const monitoredByGh = new Map(monitored.map((r) => [r.githubId, r.id]));

      const repositories = [];
      for (const inst of installations) {
        const repos = await githubPaginate<GhRepo>(token, `/user/installations/${inst.id}/repositories`, 'repositories');
        for (const r of repos) {
          repositories.push({
            githubId: r.id,
            fullName: r.full_name,
            private: r.private,
            defaultBranch: r.default_branch,
            language: r.language,
            installationId: inst.id,
            account: inst.account?.login,
            monitoredId: monitoredByGh.get(r.id) ?? null,
          });
        }
      }
      return {
        installUrl: `https://github.com/apps/${env('GITHUB_APP_SLUG')}/installations/new`,
        repositories,
      };
    });
  }

  /** Repositórios monitorados pelo usuário, com o último scan. */
  @Get()
  async list(@CurrentUser() user: User) {
    const repos = await prisma.repository.findMany({
      where: { enabled: true, access: { some: { userId: user.id } } },
      include: { scans: { orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { fullName: 'asc' },
    });
    return repos.map(({ scans, ...repo }) => ({ ...repo, lastScan: scans[0] ?? null }));
  }

  /** Ativa o monitoramento e dispara a primeira varredura. */
  @Post()
  async enable(@CurrentUser() user: User, @Body() body: { githubId?: number; installationId?: number }) {
    const githubId = Number(body?.githubId);
    const installationId = Number(body?.installationId);
    if (!githubId || !installationId) throw new BadRequestException('githubId e installationId são obrigatórios');

    const token = userGithubToken(user);
    const repos = await asUser(() =>
      githubPaginate<GhRepo>(token, `/user/installations/${installationId}/repositories`, 'repositories'),
    );
    const gh = repos.find((r) => r.id === githubId);
    if (!gh) throw new ForbiddenException('Você não tem acesso a esse repositório pelo GitHub App');

    const data = {
      fullName: gh.full_name,
      installationId,
      defaultBranch: gh.default_branch,
      private: gh.private,
      enabled: true,
    };
    const repo = await prisma.repository.upsert({ where: { githubId }, create: { githubId, ...data }, update: data });
    await prisma.repositoryAccess.upsert({
      where: { userId_repositoryId: { userId: user.id, repositoryId: repo.id } },
      create: { userId: user.id, repositoryId: repo.id },
      update: {},
    });
    const scan = await this.scans.scanDefaultBranch(repo, 'initial');
    return { repository: repo, scanId: scan.id };
  }

  @Get(':id')
  async detail(@CurrentUser() user: User, @Param('id') id: string) {
    const repository = await this.scans.assertAccess(user.id, id);
    const scans = await prisma.scan.findMany({
      where: { repositoryId: id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    return { repository, scans };
  }

  @Delete(':id')
  async disable(@CurrentUser() user: User, @Param('id') id: string) {
    await this.scans.assertAccess(user.id, id);
    await prisma.repository.update({ where: { id }, data: { enabled: false } });
    return { ok: true };
  }

  @Post(':id/scans')
  async scanNow(@CurrentUser() user: User, @Param('id') id: string) {
    const repo = await this.scans.assertAccess(user.id, id);
    return this.scans.scanDefaultBranch(repo, 'manual');
  }

  /** Triagem: marca o achado como triado, falso positivo ou corrigido (vale para as próximas varreduras). */
  @Patch(':id/findings/:fingerprint')
  async triage(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Param('fingerprint') fingerprint: string,
    @Body() body: { status?: string; note?: string },
  ) {
    await this.scans.assertAccess(user.id, id);
    if (body?.status && !TRIAGE_STATUSES.includes(body.status)) {
      throw new BadRequestException(`status deve ser um de: ${TRIAGE_STATUSES.join(', ')}`);
    }
    const data = {
      ...(body?.status ? { status: body.status as TriageStatus } : {}),
      ...(body?.note !== undefined ? { note: String(body.note).slice(0, 2000) } : {}),
    };
    return prisma.findingTriage.upsert({
      where: { repositoryId_fingerprint: { repositoryId: id, fingerprint } },
      create: { repositoryId: id, fingerprint, ...data },
      update: data,
    });
  }
}
