import 'reflect-metadata';
import type { IncomingMessage, ServerResponse } from 'http';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { applySecurityHardening } from './app.security';
import { DatabaseService } from './db/database.service';
import { runMigrations } from './db/migrator';
import { runSeed } from './db/seed';

type RequestHandler = (req: IncomingMessage, res: ServerResponse) => void;

let handlerPromise: Promise<RequestHandler> | null = null;

async function createHandler(): Promise<RequestHandler> {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  applySecurityHardening(app);

  const allowedOrigin = process.env.WEB_ORIGIN
    ? process.env.WEB_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
    : undefined;

  if (allowedOrigin && allowedOrigin.length > 0) {
    app.enableCors({
      origin: allowedOrigin,
      credentials: true,
    });
  }

  // In production on Vercel + Neon, run migrations explicitly via `npm run migrate`
  // against DATABASE_URL_UNPOOLED before traffic cutover. Set AUTO_MIGRATE_ON_BOOT=true
  // only for ephemeral preview/sandbox environments.
  if (process.env.AUTO_MIGRATE_ON_BOOT === 'true') {
    const db = app.get(DatabaseService);
    await runMigrations(db);
    if (process.env.ENABLE_DEMO_SANDBOX === 'true') {
      await runSeed(db);
    }
  }

  await app.init();
  return app.getHttpAdapter().getInstance() as RequestHandler;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!handlerPromise) {
    handlerPromise = createHandler().catch((err) => {
      handlerPromise = null;
      throw err;
    });
  }
  const expressHandler = await handlerPromise;
  expressHandler(req, res);
}
