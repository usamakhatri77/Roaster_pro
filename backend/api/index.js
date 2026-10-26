import { buildApp } from '../src/app.js';

/**
 * Vercel serverless entry. The app (and its MongoDB connection) is built once per
 * cold start and reused by every request that instance handles.
 * `vercel.json` rewrites every path here, so Fastify still does all the routing.
 */
const app = await buildApp();
await app.ready();

export default function handler(req, res) {
  app.server.emit('request', req, res);
}
