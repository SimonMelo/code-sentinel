import { Injectable, NotFoundException } from '@nestjs/common';
import { getInstallationToken, githubRequest, prisma, Repository } from '@cs/core';
import { QueueService } from './queue.service';

interface NewScan {
  repositoryId: string;
  ref: string;
  sha: string;
  prNumber?: number;
  trigger: string;
}

@Injectable()
export class ScanService {
  constructor(private readonly queue: QueueService) {}

  async assertAccess(userId: string, repositoryId: string): Promise<Repository> {
    const repo = await prisma.repository.findFirst({
      where: { id: repositoryId, access: { some: { userId } } },
    });
    if (!repo) throw new NotFoundException('Repositório não encontrado');
    return repo;
  }

  async scanDefaultBranch(repo: Repository, trigger: string) {
    const token = await getInstallationToken(repo.installationId);
    const commit = await githubRequest<{ sha: string }>(
      token,
      'GET',
      `/repos/${repo.fullName}/commits/${encodeURIComponent(repo.defaultBranch)}`,
    );
    return this.create({ repositoryId: repo.id, ref: repo.defaultBranch, sha: commit.sha, trigger });
  }

  async create(data: NewScan) {
    const lockKey = `${data.repositoryId}:${data.sha}:${data.prNumber ?? ''}`;
    const { scan, created } = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      const existing = await tx.scan.findFirst({
        where: {
          repositoryId: data.repositoryId,
          sha: data.sha,
          prNumber: data.prNumber ?? null,
          status: { in: ['queued', 'running'] },
        },
      });
      if (existing) return { scan: existing, created: false };
      return { scan: await tx.scan.create({ data }), created: true };
    });
    if (created) await this.queue.enqueue(scan.id);
    return scan;
  }
}
