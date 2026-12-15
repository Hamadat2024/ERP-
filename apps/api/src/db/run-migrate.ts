import { DatabaseService } from './database.service';
import { runMigrations } from './migrator';

async function main() {
  const db = new DatabaseService();
  try {
    const applied = await runMigrations(db);
    console.log(`Migrations complete (${db.getEngineMode()}). Newly applied:`, applied);
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
