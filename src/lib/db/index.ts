import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/sqlite-proxy";
export type Row = Record<string, any>;
mkdirSync("data", { recursive: true });
export const db = new DatabaseSync(process.env.LAND_DB || "data/landbase.db");
db.exec(
  "PRAGMA busy_timeout=5000;PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON;CREATE TABLE IF NOT EXISTS __drizzle_migrations(id INTEGER PRIMARY KEY,hash TEXT,created_at NUMERIC)",
);
export const run = (s: string, ...a: SQLInputValue[]) =>
  db.prepare(s).run(...a);
export const rows = (s: string, ...a: SQLInputValue[]) =>
  db.prepare(s).all(...a) as Row[];
export const one = (s: string, ...a: SQLInputValue[]) => rows(s, ...a)[0];
export function tx<T>(fn: () => T) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
tx(() => {
  for (const m of readMigrationFiles({ migrationsFolder: "drizzle" })) {
    if (
      one(
        "select 1 from __drizzle_migrations where created_at=?",
        m.folderMillis,
      )
    )
      continue;
    for (const sql of m.sql) db.exec(sql);
    run(
      "insert into __drizzle_migrations(hash,created_at) values(?,?)",
      m.hash,
      m.folderMillis,
    );
  }
});
export const orm = drizzle(async (sql, args, method) => {
  const stmt = db.prepare(sql);
  if (method === "run") {
    stmt.run(...args);
    return { rows: [] };
  }
  stmt.setReturnArrays(true);
  return { rows: stmt.all(...args) };
});
export function check(ok: unknown, msg = "资源不存在或无权限"): asserts ok {
  if (!ok) throw new Error("提示：" + msg);
}
export function explain(e: unknown) {
  return e instanceof Error && e.message.startsWith("提示：")
    ? e.message.slice(3)
    : "操作失败，请检查数据、服务连接或模型配置";
}
