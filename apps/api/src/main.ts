import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { applySecurityHardening } from './app.security';
import { DatabaseService } from './db/database.service';
import { runMigrations } from './db/migrator';
import { runSeed } from './db/seed';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  applySecurityHardening(app);
  app.enableCors({
    origin: process.env.WEB_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });

  const db = app.get(DatabaseService);
  await runMigrations(db);
  if (process.env.ENABLE_DEMO_SANDBOX !== 'false') {
    await runSeed(db);
  }

  const port = Number(process.env.API_PORT || 4000);
  await app.listen(port);
  console.log(`ERP+ API listening on http://localhost:${port} (engine: ${db.getEngineMode()})`);
}

bootstrap();
