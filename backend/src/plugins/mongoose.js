import fp from 'fastify-plugin';
import mongoose from 'mongoose';

/** Opens the MongoDB connection at boot and closes it when the server shuts down. */
export default fp(
  async function mongo(app) {
    await mongoose.connect(app.config.MONGODB_URI);
    // Build the indexes declared on the schemas (unique email, token TTL, …).
    await mongoose.syncIndexes();
    app.log.info('MongoDB connected');

    app.decorate('mongoose', mongoose);
    app.addHook('onClose', () => mongoose.disconnect());
  },
  { name: 'mongoose', dependencies: ['@fastify/env'] },
);
