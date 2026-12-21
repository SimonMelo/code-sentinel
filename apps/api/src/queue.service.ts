import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { env, SCAN_QUEUE, ScanJobData } from '@cs/core';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly connection = new IORedis(env('REDIS_URL'), { maxRetriesPerRequest: null });
  private readonly queue = new Queue<ScanJobData>(SCAN_QUEUE, { connection: this.connection });

  async enqueue(scanId: string) {
    await this.queue.add('scan', { scanId }, { jobId: scanId, removeOnComplete: 1000, removeOnFail: 1000 });
  }

  async onModuleDestroy() {
    await this.queue.close();
    this.connection.disconnect();
  }
}
