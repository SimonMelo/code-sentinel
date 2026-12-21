import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import jwt from 'jsonwebtoken';
import { env, resolveFromEnvDir } from './env';

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly body?: unknown,
  ) {
    super(message);
  }
}

let cachedKey: string | undefined;

function privateKey(): string {
  if (cachedKey) return cachedKey;
  const inline = process.env.GITHUB_APP_PRIVATE_KEY;
  cachedKey = inline
    ? inline.replace(/\\n/g, '\n')
    : readFileSync(resolveFromEnvDir(env('GITHUB_APP_PRIVATE_KEY_PATH')), 'utf8');
  return cachedKey;
}

/** JWT do próprio GitHub App (válido por ~9 min), usado para gerar tokens de instalação. */
export function createAppJwt(): string {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({ iat: now - 60, exp: now + 9 * 60, iss: env('GITHUB_APP_ID') }, privateKey(), {
    algorithm: 'RS256',
  });
}

const tokenCache = new Map<number, { token: string; expiresAt: number }>();

/** Token de instalação (escopo: só os repositórios onde o App foi instalado). */
export async function getInstallationToken(installationId: number): Promise<string> {
  const cached = tokenCache.get(installationId);
  if (cached && cached.expiresAt - Date.now() > 5 * 60_000) return cached.token;
  const res = await githubRequest<{ token: string; expires_at: string }>(
    createAppJwt(),
    'POST',
    `/app/installations/${installationId}/access_tokens`,
  );
  tokenCache.set(installationId, { token: res.token, expiresAt: new Date(res.expires_at).getTime() });
  return res.token;
}

export async function githubRequest<T = any>( // eslint-disable-line @typescript-eslint/no-explicit-any
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(path.startsWith('http') ? path : `${API}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'code-sentinel',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: unknown = undefined;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = (data as { message?: string } | undefined)?.message ?? text.slice(0, 200);
    throw new GitHubError(res.status, `GitHub ${method} ${path.split('?')[0]} → ${res.status}: ${msg}`, data);
  }
  return data as T;
}

export async function githubPaginate<T>(token: string, path: string, key?: string): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; page <= 50; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const data = await githubRequest<Record<string, T[]> | T[]>(token, 'GET', `${path}${sep}per_page=100&page=${page}`);
    const items = (key ? (data as Record<string, T[]>)[key] : (data as T[])) ?? [];
    all.push(...items);
    if (items.length < 100) break;
  }
  return all;
}

export function verifyWebhookSignature(secret: string, payload: Buffer, header?: string): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(payload).digest('hex')}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
