import type { Config } from "@react-router/dev/config";

export default {
  // SPA mode: the dashboard runs fully in the browser and talks to the Fastify API
  // with an httpOnly session cookie. Flip to `true` to re-enable server rendering.
  ssr: false,
} satisfies Config;
