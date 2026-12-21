import { env, envInt, loadEnv, SCAN_QUEUE, ScanJobData } from '@cs/core';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { processScan } from './pipeline';

loadEnv();

const connection = new IORedis(env('REDIS_URL'), { maxRetriesPerRequest: null });

const worker = new Worker<ScanJobData>(SCAN_QUEUE, (job) => processScan(job.data.scanId), {
  connection,
  concurrency: envInt('WORKER_CONCURRENCY', 2),
  lockDuration: 120_000,
});

worker.on('ready', () => console.log(`[worker] aguardando scans (fila "${SCAN_QUEUE}")`));
worker.on('completed', (job) => console.log(`[worker] scan ${job.data.scanId} concluído`));
worker.on('failed', (job, err) => console.error(`[worker] scan ${job?.data.scanId} falhou:`, err.message));

async function shutdown() {
  await worker.close();
  connection.disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
