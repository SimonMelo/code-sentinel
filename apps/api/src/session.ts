import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { decryptSecret, env, GitHubError, prisma, User } from '@cs/core';
import type { Request } from 'express';
import jwt from 'jsonwebtoken';

export const SESSION_COOKIE = 'cs_session';
/** O token de usuário de um GitHub App expira em 8h; a sessão acompanha. */
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

export const isHttps = () => (process.env.WEB_URL ?? '').startsWith('https://');

export function signSession(userId: string): string {
  return jwt.sign({ sub: userId }, env('SESSION_SECRET'), { algorithm: 'HS256', expiresIn: SESSION_TTL_MS / 1000 });
}

export type AuthedRequest = Request & { user: User };

@Injectable()
export class SessionGuard implements CanActivate {
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token: string | undefined = req.cookies?.[SESSION_COOKIE];
    if (!token) throw new UnauthorizedException('Faça login com o GitHub');
    let userId: string;
    try {
      userId = (jwt.verify(token, env('SESSION_SECRET'), { algorithms: ['HS256'] }) as { sub: string }).sub;
    } catch {
      throw new UnauthorizedException('Sessão expirada');
    }
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Sessão inválida');
    req.user = user;
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): User => ctx.switchToHttp().getRequest<AuthedRequest>().user,
);

export function userGithubToken(user: User): string {
  if (!user.githubToken) throw new UnauthorizedException('Faça login novamente');
  return decryptSecret(user.githubToken, env('SESSION_SECRET'));
}

/** Chamadas com o token do usuário: 401 do GitHub vira 401 da API (força novo login). */
export async function asUser<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof GitHubError && e.status === 401) throw new UnauthorizedException('Token do GitHub expirou');
    throw e;
  }
}
