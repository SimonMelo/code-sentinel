import { run, tail } from './exec';

/** Clona só o commit desejado (shallow), usando o token de instalação do GitHub App. */
export async function cloneAtSha(fullName: string, sha: string, token: string, dir: string): Promise<void> {
  const url = `https://x-access-token:${token}@github.com/${fullName}.git`;
  const env = { GIT_TERMINAL_PROMPT: '0' };
  const steps: string[][] = [
    ['init', '--quiet'],
    ['remote', 'add', 'origin', url],
    ['fetch', '--quiet', '--depth', '1', 'origin', sha],
    ['checkout', '--quiet', 'FETCH_HEAD'],
  ];
  for (const args of steps) {
    const r = await run('git', args, { cwd: dir, env, timeoutMs: 10 * 60_000 });
    if (r.code !== 0) {
      // Nunca deixar o token vazar em logs/erros
      const msg = tail(r.stderr).split(token).join('***');
      throw new Error(`git ${args[0]} falhou: ${msg}`);
    }
  }
}
