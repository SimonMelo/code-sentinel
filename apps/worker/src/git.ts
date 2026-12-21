import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, tail } from './exec';

export async function cloneAtSha(fullName: string, sha: string, token: string, dir: string): Promise<void> {
  const url = `https://x-access-token@github.com/${fullName}.git`;
  const askpassDir = await mkdtemp(join(tmpdir(), 'cs-askpass-'));
  const askpassPath = join(askpassDir, 'askpass.sh');
  await writeFile(askpassPath, '#!/bin/sh\necho "$CS_GIT_TOKEN"\n', { mode: 0o700 });
  const env = { GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: askpassPath, CS_GIT_TOKEN: token };
  try {
    const steps: string[][] = [
      ['init', '--quiet'],
      ['remote', 'add', 'origin', url],
      ['fetch', '--quiet', '--depth', '1', 'origin', sha],
      ['checkout', '--quiet', 'FETCH_HEAD'],
    ];
    for (const args of steps) {
      const r = await run('git', args, { cwd: dir, env, timeoutMs: 10 * 60_000 });
      if (r.code !== 0) {
        const msg = tail(r.stderr).split(token).join('***');
        throw new Error(`git ${args[0]} falhou: ${msg}`);
      }
    }
  } finally {
    await rm(askpassDir, { recursive: true, force: true });
  }
}
