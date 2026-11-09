import fp from 'fastify-plugin';
import mongoose from 'mongoose';

/** Opens the MongoDB connection at boot and closes it when the server shuts down. */
export default fp(
  async function mongo(app) {
    await mongoose.connect(app.config.MONGODB_URI);
    // Build the indexes declared on the schemas (unique email, token TTL, …) — in parallel, as
    // one model at a time takes ~10 s against a remote cluster.
    await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
    app.log.info('MongoDB connected');

    app.decorate('mongoose', mongoose);
    app.addHook('onClose', () => mongoose.disconnect());
  },
  { name: 'mongoose', dependencies: ['@fastify/env'] },
);
