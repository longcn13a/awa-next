import { Logger } from '@nestjs/common';
import { NestFastifyApplication } from '@nestjs/platform-fastify';

export function registerRequestLogging(app: NestFastifyApplication, logger: Pick<Logger, 'log'> = new Logger('HTTP')): void {
  const started = new WeakMap<object, bigint>();
  const server = app.getHttpAdapter().getInstance();
  server.addHook('onRequest', (request, _reply, done) => {
    started.set(request, process.hrtime.bigint());
    done();
  });
  server.addHook('onResponse', (request, reply, done) => {
    const start = started.get(request);
    const elapsed = start === undefined ? 0 : Number(process.hrtime.bigint() - start) / 1e6;
    const route = request.routeOptions.url ?? '[unmatched]';
    logger.log(`${request.method} ${route} ${reply.statusCode} ${elapsed.toFixed(1)} ms`);
    done();
  });
}
