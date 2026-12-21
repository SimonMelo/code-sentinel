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

  /** Garante que o usuário tem acesso ao repositório (registrado quando ele ativou o monitoramento). */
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
    // Evita enfileirar duas vezes o mesmo commit/PR
    const existing = await prisma.scan.findFirst({
      where: {
        repositoryId: data.repositoryId,
        sha: data.sha,
        prNumber: data.prNumber ?? null,
        status: { in: ['queued', 'running'] },
      },
    });
    if (existing) return existing;
    const scan = await prisma.scan.create({ data });
    await this.queue.enqueue(scan.id);
    return scan;
  }
}
