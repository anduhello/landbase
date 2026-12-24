import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 60000,
  use: {
    channel: "chrome",
    baseURL: "http://127.0.0.1:3139",
    viewport: { width: 1488, height: 1058 },
  },
  webServer: {
    command: "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3139",
    url: "http://127.0.0.1:3139/login",
    env: {
      LAND_DB: "data/browser-" + Date.now() + ".db",
      EMBED_API_KEY: "",
      LLM_API_KEY: "",
    },
  },
});
