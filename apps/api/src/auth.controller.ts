import { BadRequestException, Controller, Get, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { encryptSecret, env, githubRequest, prisma, User } from '@cs/core';
import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { CurrentUser, isHttps, SESSION_COOKIE, SESSION_TTL_MS, SessionGuard, signSession } from './session';

const STATE_COOKIE = 'cs_oauth_state';

const callbackUrl = () => `${env('WEB_URL')}/api/auth/github/callback`;

@Controller('auth')
export class AuthController {
  /** Redireciona para o GitHub (login via OAuth do GitHub App). */
  @Get('github/login')
  login(@Res() res: Response) {
    const state = randomBytes(16).toString('hex');
    res.cookie(STATE_COOKIE, state, { httpOnly: true, sameSite: 'lax', secure: isHttps(), maxAge: 10 * 60_000 });
    const url = new URL('https://github.com/login/oauth/authorize');
    url.searchParams.set('client_id', env('GITHUB_APP_CLIENT_ID'));
    url.searchParams.set('redirect_uri', callbackUrl());
    url.searchParams.set('state', state);
    res.redirect(url.toString());
  }

  @Get('github/callback')
  async callback(@Query('code') code: string, @Query('state') state: string, @Req() req: Request, @Res() res: Response) {
    if (!code || !state || state !== req.cookies?.[STATE_COOKIE]) {
      throw new BadRequestException('Parâmetro state inválido — tente entrar de novo');
    }
    res.clearCookie(STATE_COOKIE);

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: env('GITHUB_APP_CLIENT_ID'),
        client_secret: env('GITHUB_APP_CLIENT_SECRET'),
        code,
        redirect_uri: callbackUrl(),
      }),
    });
    const token = (await tokenRes.json()) as { access_token?: string; error_description?: string };
    if (!token.access_token) throw new UnauthorizedException(token.error_description ?? 'Falha no login com o GitHub');

    const gh = await githubRequest<{ id: number; login: string; name: string | null; avatar_url: string }>(
      token.access_token,
      'GET',
      '/user',
    );
    const data = {
      login: gh.login,
      name: gh.name,
      avatarUrl: gh.avatar_url,
      githubToken: encryptSecret(token.access_token, env('SESSION_SECRET')),
    };
    const user = await prisma.user.upsert({ where: { githubId: gh.id }, create: { githubId: gh.id, ...data }, update: data });

    res.cookie(SESSION_COOKIE, signSession(user.id), {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps(),
      maxAge: SESSION_TTL_MS,
    });
    res.redirect(`${env('WEB_URL')}/repos`);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentUser() user: User) {
    return {
      id: user.id,
      login: user.login,
      name: user.name,
      avatarUrl: user.avatarUrl,
      installUrl: `https://github.com/apps/${env('GITHUB_APP_SLUG')}/installations/new`,
    };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE);
    return { ok: true };
  }
}
