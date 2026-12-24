import { defineConfig } from "drizzle-kit";
import { mkdirSync } from "node:fs";
mkdirSync("data", { recursive: true });
export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  dialect: "sqlite",
  dbCredentials: { url: "data/landbase.db" },
});
