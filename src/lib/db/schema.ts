import {
  sqliteTable as table,
  text,
  integer,
  real,
} from "drizzle-orm/sqlite-core";
const id = () => text().primaryKey(),
  str = () => text().notNull(),
  num = () => integer().notNull().default(0),
  time = () => integer().notNull();
export const users = table("users", {
  id: id(),
  email: str().unique(),
  password_hash: str(),
  created_at: time(),
});
const owner = () => str().references(() => users.id, { onDelete: "cascade" });
export const sessions = table("sessions", {
  id: id(),
  user_id: owner(),
  expires: time(),
});
export const bases = table("knowledge_bases", {
  id: id(),
  user_id: owner(),
  name: str(),
  chunk_size: integer().default(512),
  overlap: integer().default(50),
  entity_prefix: integer().default(1),
});
const kb = () => str().references(() => bases.id, { onDelete: "cascade" });
export const documents = table("documents", {
  id: id(),
  kb_id: kb(),
  filename: str(),
  status: str(),
  error: text(),
  created_at: time(),
  body: str(),
  original: text(),
});
export const chunks = table("chunks", {
  id: id(),
  doc_id: str().references(() => documents.id, { onDelete: "cascade" }),
  kb_id: kb(),
  content: str(),
  source_label: str(),
  embedding: str(),
  enabled: integer().default(1),
});
export const apps = table("apps", {
  id: id(),
  user_id: owner(),
  kb_id: text().references(() => bases.id, { onDelete: "set null" }),
  name: str(),
  prompt_template: str(),
  model_id: str(),
  fallback: text(),
  published_version: num(),
  brief: text(),
  survey: text(),
  policies: text(),
});
const app = () => str().references(() => apps.id, { onDelete: "cascade" });
export const conversations = table("conversations", {
  id: id(),
  app_id: app(),
  created_at: time(),
});
export const messages = table("messages", {
  id: id(),
  app_id: app(),
  conversation_id: str().references(() => conversations.id, {
    onDelete: "cascade",
  }),
  role: str(),
  content: str(),
  citations: str(),
  tokens_in: num(),
  tokens_out: num(),
});
export const workflows = table("workflows", {
  id: id(),
  app_id: app().unique(),
  graph: str(),
  version: num(),
});
export const runs = table("workflow_runs", {
  id: id(),
  app_id: app(),
  status: str(),
  trace: str(),
  version: num(),
  created_at: time(),
});
export const sets = table("eval_sets", {
  id: id(),
  app_id: app(),
  name: str(),
});
export const cases = table("eval_cases", {
  id: id(),
  set_id: str().references(() => sets.id, { onDelete: "cascade" }),
  question: str(),
  expected: str(),
  category: str(),
  handoff: num(),
});
export const reports = table("eval_runs", {
  id: id(),
  app_id: app(),
  set_id: str(),
  results: str(),
  metrics: str(),
  config: str(),
  created_at: time(),
});
export const logs = table("usage_logs", {
  id: id(),
  user_id: owner(),
  app_id: app(),
  model: str(),
  tokens_in: num(),
  tokens_out: num(),
  cost_est: real(),
  status: str(),
  latency_ms: num(),
  created_at: time(),
});
export const providers = table("model_providers", {
  id: id(),
  user_id: owner(),
  name: str(),
  base_url: str(),
  api_key_enc: str(),
  models: str(),
  price_in: real(),
  price_out: real(),
});
export const releases = table("releases", {
  id: id(),
  app_id: app(),
  snapshot: str(),
  delivery: text(),
  report_token: text().unique(),
  version: num(),
  created_at: time(),
});

export const inquiries = table("inquiries", {
  id: id(),
  app_id: app(),
  contact: str(),
  email: str(),
  country: str(),
  model: str(),
  question: str(),
  created_at: time(),
});
