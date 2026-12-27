import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { parseDifyDsl } from "../src/lib/dify";
import { order } from "../src/lib/workflow/engine";

process.env.LAND_DB = ":memory:";
delete process.env.EMBED_API_KEY;
delete process.env.LLM_API_KEY;
const fixture = (name: string) => readFileSync("fixtures/dify/" + name, "utf8");

test("重工 RAG DSL 映射提示词、检索与模型参数", () => {
  const r = parseDifyDsl(fixture("重工RAG客服.dify.yml"));
  assert.equal(r.name, "华工重机询盘助手（Dify 导入）");
  assert.equal(r.mode, "advanced-chat");
  assert.match(r.prompt, /型号必须精确匹配/);
  assert.match(r.prompt, /\{context\}/);
  assert.match(r.prompt, /\{question\}/);
  assert.doesNotMatch(r.prompt, /\{\{#/);
  assert.deepEqual(r.retrieval, {
    topK: 4,
    scoreThreshold: 0.5,
    reranking: true,
    mode: "multiple",
  });
  assert.equal(r.datasetCount, 1);
  assert.equal(r.model.name, "deepseek-chat");
  assert.deepEqual(r.modelParams, { temperature: 0.2, max_tokens: 600 });
  assert.match(r.answerSuffix, /需要正式报价/);
  assert.equal(r.startVariables[0].variable, "customer_country");
  assert.equal(r.report.unsupported.length, 0);
  assert.ok(r.report.notes.some((n) => n.includes("reranking")));
  assert.ok(r.report.nextSteps.some((n) => n.includes("不含知识库文档")));
  order(r.graph);
});

test("不支持节点逐个报告，密钥不落入结果", () => {
  const r = parseDifyDsl(fixture("含不支持节点.dify.yml"));
  assert.deepEqual(
    r.report.unsupported.map((x) => x.type),
    ["code", "if-else", "tool"],
  );
  assert.ok(r.report.unsupported.every((x) => x.title && x.reason));
  assert.ok(r.report.notes.some((n) => n.includes("HTTP 节点")));
  assert.ok(r.report.notes.some((n) => n.includes("密钥值已丢弃")));
  assert.doesNotMatch(JSON.stringify(r), /demo-secret-value/);
  assert.match(r.prompt, /【请填写：询盘内容】/);
  order(r.graph);
});

test("非法 YAML、非 Dify 文件与过大文件被拒绝", () => {
  assert.throws(() => parseDifyDsl(fixture("非法DSL.yml")), /合法的 YAML/);
  assert.throws(() => parseDifyDsl("foo: bar\n"), /不是 Dify 应用 DSL/);
  assert.throws(
    () => parseDifyDsl("app:\n  name: x\n  mode: agent\n"),
    /暂不支持导入/,
  );
  assert.throws(() => parseDifyDsl("x".repeat(1_000_001)), /超过 1 MB/);
  const bomb =
    "a: &a [1,2,3,4,5,6,7,8,9]\n" +
    Array.from({ length: 60 }, (_, i) => `k${i}: *a`).join("\n");
  assert.throws(() => parseDifyDsl(bomb));
});

test("chat 模式 model_config 映射", () => {
  const r = parseDifyDsl(`
app:
  description: 简单客服
  icon: 🤖
  mode: chat
  name: 简单客服
kind: app
version: 0.1.5
model_config:
  dataset_configs:
    datasets:
      datasets:
      - dataset:
          enabled: true
          id: 00000000-0000-4000-8000-000000000001
    reranking_enable: false
    retrieval_model: multiple
    score_threshold: 0.3
    top_k: 3
  model:
    completion_params:
      temperature: 0.1
    mode: chat
    name: deepseek-chat
    provider: langgenius/deepseek/deepseek
  opening_statement: 您好
  pre_prompt: 只根据资料回答，资料外转人工。
  suggested_questions: []
  user_input_form: []
`);
  assert.equal(r.retrieval?.topK, 3);
  assert.equal(r.retrieval?.scoreThreshold, 0.3);
  assert.match(r.prompt, /只根据资料回答/);
  assert.match(r.prompt, /\{context\}/);
  assert.match(r.prompt, /\{question\}/);
  order(r.graph);
});

test("导入落库、绑定占位库、上传文档后可问答且参数生效", async () => {
  const { run, one } = await import("../src/lib/db");
  const { action, getApp } = await import("../src/lib/service");
  const { execute } = await import("../src/lib/workflow/engine");
  run("insert into users values(?,?,?,?)", "u", "u", "p", 0);
  process.env.PROVIDER_KEY = randomBytes(32).toString("hex");
  await action("u", {
    op: "provider",
    name: "DeepSeek",
    url: "https://api.deepseek.com/v1",
    key: "dummy",
    model: "deepseek-chat",
    pin: 1,
    pout: 2,
  });
  const { app, kb, report } = (await action("u", {
    op: "importDify",
    dsl: fixture("重工RAG客服.dify.yml"),
    kb: "",
  })) as any;
  assert.ok(report.mapped.some((n: string) => n.includes("自动匹配")));
  const imported = getApp("u", app);
  assert.notEqual(imported.model_id, "local");
  assert.equal(JSON.parse(imported.policies).retrieval.topK, 4);
  assert.equal(
    one("select count(*) n from documents where kb_id=?", kb).n,
    0,
    "占位知识库应为空，文档未被假装迁入",
  );
  await action("u", {
    op: "upload",
    kb,
    filename: "重工设备知识库-合并版v2.md",
    body: readFileSync("fixtures/重工设备知识库-合并版v2.md", "utf8"),
  });
  const original = global.fetch;
  let sentBody = "";
  try {
    global.fetch = async (_, opts) => {
      sentBody = String(opts?.body);
      return new Response(
        'data: {"choices":[{"delta":{"content":"HJ-600 处理能力 90-180 吨/小时 [1]"}}],"usage":{"prompt_tokens":10,"completion_tokens":4}}\n\ndata: [DONE]\n\n',
      );
    };
    const r = await execute(getApp("u", app), "HJ-600 处理能力多少？");
    assert.match(r.answer, /90-180/);
    assert.match(r.answer, /需要正式报价/);
    assert.equal(r.handoff, false);
    const body = JSON.parse(sentBody);
    assert.equal(body.temperature, 0.2);
    assert.equal(body.max_tokens, 600);
    assert.match(body.messages[0].content, /型号必须精确匹配/);
    const miss = await execute(getApp("u", app), "HJ-999 功率多少？");
    assert.ok(miss.handoff);
  } finally {
    global.fetch = original;
  }
  // 问答设置保存不能冲掉导入的检索与模型参数
  await action("u", {
    op: "save",
    app,
    kb,
    prompt: imported.prompt_template,
    model: imported.model_id,
    fallback: "",
    grounded: true,
    cite: true,
    transfer: true,
  });
  const policies = JSON.parse(getApp("u", app).policies);
  assert.equal(policies.retrieval.topK, 4);
  assert.equal(policies.modelParams.temperature, 0.2);
  await assert.rejects(
    action("u", { op: "importDify", dsl: fixture("非法DSL.yml"), kb: "" }),
    /合法的 YAML/,
  );
});
