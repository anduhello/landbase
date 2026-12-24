import { createHash } from "node:crypto";
import { one, rows, type Row } from "./db";
function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export function capture(a: Row) {
  const kb = one("select * from knowledge_bases where id=?", a.kb_id);
  const content = rows(
    "select id,content,source_label from chunks where kb_id=? and enabled=1 order by rowid",
    a.kb_id,
  );
  const resolve = (id: string) =>
    id === "env"
      ? process.env.LLM_MODEL
      : id === "local"
        ? "local"
        : one(
            "select models from model_providers where id=? and user_id=?",
            id || "",
            a.user_id,
          )?.models;
  const config = {
    kb,
    version: a.version,
    graph: a.graph,
    model: resolve(a.model_id),
    provider: a.model_id,
    fallback: a.fallback,
    backup: resolve(a.fallback),
    prompt: a.prompt_template,
    policies: a.policies,
    embedding: process.env.EMBED_API_KEY ? process.env.EMBED_MODEL : "hash-512",
    blocks: content.length,
    corpus: fingerprint(content),
  };
  return {
    ...config,
    promptVersion: fingerprint([config.prompt, config.policies]).slice(0, 8),
    signature: fingerprint(config),
  };
}
export function usage(app: string) {
  return one(
    "select count(*) n,coalesce(sum(tokens_in+tokens_out),0) tokens,coalesce(sum(cost_est),0) cost,coalesce(sum(status='failed'),0) failures from usage_logs where app_id=?",
    app,
  );
}
export function delivery(a: Row) {
  const latest = one(
    "select r.config,r.metrics,r.created_at,s.name from eval_runs r join eval_sets s on s.id=r.set_id where r.app_id=? order by r.rowid desc limit 1",
    a.id,
  );
  const config = capture(a),
    survey = JSON.parse(a.survey || "{}");
  const evaluated = latest && JSON.parse(latest.config);
  return {
    title: a.name,
    version: a.published_version + 1,
    date: Date.now(),
    description:
      survey.scene ||
      a.brief ||
      "基于已发布的知识库回答问题，提供来源和询盘入口。",
    rule:
      survey.rule || "无可用资料时，提示转人工并收集姓名、邮箱、国家和型号。",
    documents: one(
      "select count(*) n from documents where kb_id=? and status='ready'",
      a.kb_id,
    ).n,
    blocks: config.blocks,
    usage: usage(a.id),
    model: config.model,
    promptVersion: config.promptVersion,
    evaluation: latest
      ? {
          name: latest.name,
          date: latest.created_at,
          metrics: JSON.parse(latest.metrics),
          matches: evaluated.signature === config.signature,
          model: evaluated.model,
        }
      : null,
  };
}
