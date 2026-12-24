import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const rootDir = new URL("../..", import.meta.url).pathname;

export default defineConfig(({ mode }) => {
  // The empty prefix reads API_PORT here only. It is never sent to the browser.
  const env = loadEnv(mode, decodeURIComponent(rootDir), "");

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      strictPort: true,
      // One address for the website and API, the same as in production.
      proxy: { "/api": `http://127.0.0.1:${env.API_PORT ?? "3001"}` },
    },
  };
});
