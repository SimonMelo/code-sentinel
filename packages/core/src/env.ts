import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { config } from 'dotenv';

let loaded = false;

/** Procura um .env subindo a partir do diretório atual (funciona rodando de qualquer workspace). */
export function loadEnv(): void {
  if (loaded) return;
  loaded = true;
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    const candidate = join(dir, '.env');
    if (existsSync(candidate)) {
      config({ path: candidate });
      process.env.CS_ENV_DIR ??= dir;
      return;
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
}

export function env(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Variável de ambiente ${name} não definida`);
  }
  return value;
}

export function envBool(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'sim', 'on'].includes(value.toLowerCase());
}

export function envInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Resolve caminhos relativos a partir da pasta onde está o .env. */
export function resolveFromEnvDir(path: string): string {
  return isAbsolute(path) ? path : resolve(process.env.CS_ENV_DIR ?? process.cwd(), path);
}
