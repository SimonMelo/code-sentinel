import { Controller, Headers, HttpCode, Logger, Post, Req, UnauthorizedException } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { env, prisma, verifyWebhookSignature } from '@cs/core';
import type { Request } from 'express';
import { ScanService } from './scan.service';

/* eslint-disable @typescript-eslint/no-explicit-any */

const PR_ACTIONS = new Set(['opened', 'synchronize', 'reopened', 'ready_for_review']);

@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(private readonly scans: ScanService) {}

  @Post('github')
  @HttpCode(202)
  async github(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-github-event') event: string,
    @Headers('x-hub-signature-256') signature: string,
  ) {
    if (!req.rawBody || !verifyWebhookSignature(env('GITHUB_WEBHOOK_SECRET'), req.rawBody, signature)) {
      throw new UnauthorizedException('Assinatura do webhook inválida');
    }
    const payload = req.body as any;

    switch (event) {
      case 'pull_request':
        return this.onPullRequest(payload);
      case 'push':
        return this.onPush(payload);
      case 'installation_repositories': {
        const removed: number[] = (payload.repositories_removed ?? []).map((r: any) => r.id);
        if (removed.length) await prisma.repository.updateMany({ where: { githubId: { in: removed } }, data: { enabled: false } });
        return { ok: true };
      }
      case 'installation':
        if (payload.action === 'deleted' || payload.action === 'suspend') {
          await prisma.repository.updateMany({ where: { installationId: payload.installation.id }, data: { enabled: false } });
        }
        return { ok: true };
      default:
        return { ignored: event };
    }
  }

  private async findRepo(payload: any) {
    const repo = await prisma.repository.findUnique({ where: { githubId: payload.repository?.id } });
    if (!repo?.enabled) return null;
    if (payload.installation?.id && payload.installation.id !== repo.installationId) {
      return prisma.repository.update({ where: { id: repo.id }, data: { installationId: payload.installation.id } });
    }
    return repo;
  }

  private async onPullRequest(payload: any) {
    if (!PR_ACTIONS.has(payload.action)) return { ignored: payload.action };
    const repo = await this.findRepo(payload);
    if (!repo) return { ignored: 'repositório não monitorado' };
    const pr = payload.pull_request;
    const scan = await this.scans.create({
      repositoryId: repo.id,
      ref: pr.head.ref,
      sha: pr.head.sha,
      prNumber: pr.number,
      trigger: 'pull_request',
    });
    this.logger.log(`PR #${pr.number} em ${repo.fullName} → scan ${scan.id}`);
    return { scanId: scan.id };
  }

  private async onPush(payload: any) {
    const repo = await this.findRepo(payload);
    if (!repo) return { ignored: 'repositório não monitorado' };
    if (payload.deleted || payload.ref !== `refs/heads/${repo.defaultBranch}` || /^0+$/.test(payload.after)) {
      return { ignored: 'push fora da branch principal' };
    }
    const scan = await this.scans.create({ repositoryId: repo.id, ref: repo.defaultBranch, sha: payload.after, trigger: 'push' });
    this.logger.log(`push em ${repo.fullName}@${repo.defaultBranch} → scan ${scan.id}`);
    return { scanId: scan.id };
  }
}
