import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { registerRequestLogging } from './request-logging';

async function bootstrap(): Promise<void> {
  const rawPort = process.env.PORT ?? '3000';
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter());
  registerRequestLogging(app);
  app.enableShutdownHooks();
  await app.listen(port, process.env.HOST ?? '127.0.0.1');
  Logger.log(`API đang chạy tại ${await app.getUrl()}`, 'Bootstrap');
}

void bootstrap();
