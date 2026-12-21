import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { QueueService } from './queue.service';
import { ReposController } from './repos.controller';
import { ScanService } from './scan.service';
import { ScansController } from './scans.controller';
import { SessionGuard } from './session';
import { WebhooksController } from './webhooks.controller';

@Module({
  controllers: [AuthController, ReposController, ScansController, WebhooksController],
  providers: [QueueService, ScanService, SessionGuard],
})
export class AppModule {}
