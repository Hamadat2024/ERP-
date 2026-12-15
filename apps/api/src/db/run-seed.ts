import { DatabaseService } from './database.service';
import { runMigrations } from './migrator';
import { runSeed } from './seed';

async function main() {
  const db = new DatabaseService();
  try {
    await runMigrations(db);
    await runSeed(db);
    console.log(`Deterministic seed complete (${db.getEngineMode()}).`);
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
