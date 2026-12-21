import './bootstrap-env';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

// checkRunId do GitHub excede o range de 32 bits (BigInt no Prisma); JSON.stringify não serializa BigInt nativamente
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

async function bootstrap() {
  // rawBody: necessário para validar a assinatura HMAC dos webhooks do GitHub
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port);
  console.log(`Code Sentinel API em http://localhost:${port}/api`);
}

bootstrap();
