import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [tailwindcss(), reactRouter()],
    resolve: {
      tsconfigPaths: true,
    },
    server: {
      // `/api` is forwarded to the Fastify API so the session cookie stays first-party.
      proxy: {
        "/api": env.API_PROXY_TARGET || "http://localhost:4000",
      },
    },
  };
});
