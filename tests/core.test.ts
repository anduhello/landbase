import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { chunk } from "../src/lib/rag/chunk";
import { initial } from "../src/lib/workflow/nodes";
process.env.LAND_DB = ":memory:";
delete process.env.EMBED_API_KEY;
delete process.env.LLM_API_KEY;
test("隔离内存库回归", async (t) => {
  const { run, one, rows } = await import("../src/lib/db");
  const { action, getApp } = await import("../src/lib/service");
  const { order, execute } = await import("../src/lib/workflow/engine");
  const { cosine, retrieve } = await import("../src/lib/rag/retrieve");
  for (const id of ["a", "b"])
    run("insert into users values(?,?,?,?)", id, id, "p", 0);
  const { app, kb } = (await action("a", { op: "demo" })) as any;
  const api = (op: string, args = {}) =>
    action("a", { app, kb, op, ...args }) as Promise<any>;
  const a = getApp("a", app);
  await t.test("标题边界与重叠", () => {
    const c = chunk(
      "### HJ-600\n" + "a".repeat(180) + "\n### HJ-400\n测试",
      "a",
      80,
      10,
    );
    assert.ok(
      c.every(
        (x) =>
          x.content.length <= 80 &&
          !(x.content.includes("HJ-600") && x.content.includes("HJ-400")),
      ),
    );
    assert.throws(() => chunk("a", "a", 100, 100));
    assert.equal(cosine([1, 0], [0, 1]), 0);
  });
  await t.test("v2 原题完整性和逐题证据", async () => {
    const r = (await api("state")).reports[0];
    assert.deepEqual(
      [
        r.metrics.total,
        r.metrics.correct,
        r.metrics.hits,
        r.metrics.cited,
        r.metrics.transferred,
      ],
      [20, 20, 17, 17, 3],
    );
    assert.equal(new Set(r.results.map((x: any) => x.question)).size, 20);
    if (process.env.EVIDENCE)
      writeFileSync(
        "docs/results.json",
        JSON.stringify(
          {
            metrics: r.metrics,
            results: r.results.map(
              ({
                question,
                category,
                expected,
                should,
                hit,
                citations,
                answer,
                handoff,
                ok,
                ms,
              }: any) => ({
                question,
                category,
                expected,
                should,
                hit,
                citations,
                answer,
                handoff,
                ok,
                ms,
              }),
            ),
          },
          null,
          2,
        ),
      );
  });
  await t.test("FTS5 与向量同命中，型号不串扰", async () => {
    const [h] = await retrieve(kb, "HJ-600 处理能力");
    assert.ok(h.lexical > 0 && h.vector > 0);
    assert.match(h.content, /90-180/);
    assert.doesNotMatch(h.content, /HJ-400/);
    assert.match((await execute(a, "HJ-750 功率")).answer, /110kW/);
    assert.ok((await execute(a, "HJ-999 功率")).handoff);
  });
  await t.test("跨账号读写拒绝", async () => {
    assert.throws(() => getApp("b", app));
    await assert.rejects(action("b", { op: "deleteBase", kb }));
    assert.equal(
      ((await action("b", { op: "state", app, kb })) as any).list.length,
      0,
    );
  });
  await t.test("DAG 拒环与分支轨迹", async () => {
    assert.throws(() =>
      order({
        ...initial,
        edges: [...initial.edges, { source: "5", target: "0" }],
      }),
    );
    const r = await execute(a, "你们董事长是谁？");
    assert.deepEqual(
      r.trace.map((x) => x.kind),
      ["开始", "知识检索", "条件分支", "人工转接", "结束"],
    );
  });
  await t.test("发布后禁用分块，快照不变，复测显示回归", async () => {
    await api("publish");
    const frozen = JSON.parse(one("select snapshot from releases").snapshot);
    const id = one(
      "select id from chunks where source_label like '%HJ-600%'",
    ).id;
    await api("toggle", { id });
    assert.ok((await execute(a, "HJ-600 处理能力")).handoff);
    assert.match((await execute(frozen, "HJ-600 处理能力")).answer, /90-180/);
    const r = await api("eval", { set: one("select id from eval_sets").id });
    assert.equal(r.metrics.correct, 19);
    await api("toggle", { id });
  });
  await t.test("模拟 401 后降级，使用密文、流式增量和单价落账", async () => {
    process.env.PROVIDER_KEY = randomBytes(32).toString("hex");
    const original = global.fetch;
    try {
      for (const model of ["bad", "ok"])
        await api("provider", {
          model,
          name: model,
          url: "https://api.deepseek.com/v1",
          key: "dummy",
          pin: 1,
          pout: 2,
        });
      const [bad, ok] = rows("select * from model_providers");
      assert.ok(!bad.api_key_enc.includes("dummy"));
      global.fetch = async (_, opts) => {
        assert.equal((opts?.headers as any).Authorization, "Bearer dummy");
        return String(opts?.body).includes('"bad"')
          ? new Response("", { status: 401 })
          : new Response(
              'data: {"choices":[{"delta":{"content":"90-"}}]}\n\ndata: {"choices":[{"delta":{"content":"180 [1]"}}],"usage":{"prompt_tokens":10,"completion_tokens":4}}\n\ndata: [DONE]\n\n',
            );
      };
      const parts: string[] = [];
      const r = await execute(
        { ...a, model_id: bad.id, fallback: ok.id },
        "HJ-600 处理能力",
        (x) => parts.push(x),
      );
      assert.equal(r.cost, 18 / 1e6);
      assert.deepEqual(parts, ["90-", "180 [1]"]);
      assert.deepEqual(
        rows("select status from usage_logs order by rowid desc limit 2").map(
          (x) => x.status,
        ),
        ["ok", "failed"],
      );
    } finally {
      global.fetch = original;
    }
  });
  await t.test("多文档来源、删除触发器及空库", async () => {
    const { kb: other } = await api("base", { name: "多文档" });
    for (const filename of [
      "01-产品目录.md",
      "02-交易条款.md",
      "03-售后与FAQ.md",
    ])
      await api("upload", {
        kb: other,
        filename,
        body: readFileSync("fixtures/" + filename, "utf8"),
      });
    assert.equal(
      new Set(
        rows("select source_label from chunks where kb_id=?", other).map(
          (x) => x.source_label.split(" · ")[0],
        ),
      ).size,
      3,
    );
    await api("deleteBase", { kb: other });
    assert.equal(
      one("select count(*) n from chunks_fts").n,
      one("select count(*) n from chunks").n,
    );
    assert.equal((await retrieve(other, "设备")).length, 0);
  });
});
