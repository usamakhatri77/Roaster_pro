/**
 * Runs the API against a throwaway in-memory MongoDB with demo data — no Mongo install needed.
 *   npm run dev:memory
 * Data is lost when the process stops. Other settings still come from .env when present.
 */
import { MongoMemoryServer } from 'mongodb-memory-server';
import { buildApp } from '../src/app.js';
import { DEMO_SUMMARY, seedDemo } from './demo-data.js';

const mongo = await MongoMemoryServer.create();
const app = await buildApp({
  env: {
    MONGODB_URI: mongo.getUri('rosterpro'),
    JWT_SECRET: process.env.JWT_SECRET ?? 'dev-only-secret-dev-only-secret-dev-only',
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY ?? '0'.repeat(64),
  },
});

await seedDemo({ encryptionKey: app.config.ENCRYPTION_KEY, appUrl: app.config.APP_URL });
await app.listen({ host: app.config.HOST, port: app.config.PORT });
app.log.info(`In-memory MongoDB ready.\n${DEMO_SUMMARY}`);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await app.close();
    await mongo.stop();
    process.exit(0);
  });
}
