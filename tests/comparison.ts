import { readFileSync, writeFileSync } from "node:fs";
import { chunk } from "../src/lib/rag/chunk";
import { nanoid } from "nanoid";
import assert from "node:assert/strict";
process.env.LAND_DB = ":memory:";
delete process.env.EMBED_API_KEY;
delete process.env.LLM_API_KEY;
async function compare() {
  const { action } = await import("../src/lib/service");
  const { run, rows, one } = await import("../src/lib/db");
  const { embed } = await import("../src/lib/rag/embed");
  const { retrieve } = await import("../src/lib/rag/retrieve");
  run(
    "insert into users values(?,?,?,?)",
    "qa",
    "compare@example.test",
    "unused",
    0,
  );
  const { app, kb } = (await action("qa", { op: "demo" })) as any;
  const set = one("select id from eval_sets").id;
  const evidence = [];
  for (const [version, path] of [
    ["v1", process.argv[2]],
    ["v2", "fixtures/重工设备知识库-合并版v2.md"],
  ]) {
    assert(path, "请指定 v1 虚构资料路径");
    const blocks = chunk(readFileSync(path, "utf8"), version + ".md");
    const vectors = await embed(blocks.map((b) => b.content));
    run("delete from documents where kb_id=?", kb);
    run(
      "insert into documents values(?,?,?,'ready',null,?,'',null)",
      version,
      kb,
      version + ".md",
      0,
    );
    for (const [i, b] of blocks.entries())
      run(
        "insert into chunks values(?,?,?,?,?,?,1)",
        nanoid(),
        version,
        kb,
        b.content,
        b.source_label,
        JSON.stringify(vectors[i]),
      );
    const { metrics, results } = (await action("qa", {
      op: "eval",
      app,
      set,
    })) as any;
    const ranking = (await retrieve(kb, "HJ-600 处理能力", undefined, 50)).map(
      ({ source_label, before, rank, reason, vector, lexical, score }) => ({
        source_label,
        before,
        rank,
        reason,
        vector,
        lexical,
        score,
      }),
    );
    evidence.push({
      version,
      blocks: blocks.length,
      metrics,
      ranking,
      results: results.map((x: any) => ({
        question: x.question,
        expected: x.expected,
        should: x.should,
        hit: x.hit,
        relevant: x.relevant,
        answer: x.answer,
        citations: x.citations,
        ok: x.ok,
      })),
    });
    console.log(
      version,
      metrics,
      ranking.filter((x) => x.source_label.match(/HJ-400|HJ-600/)),
      results.filter((x: any) => !x.ok).map((x: any) => x.question),
    );
  }
  assert.equal(rows("select * from eval_runs").length, 3);
  writeFileSync("docs/comparison.json", JSON.stringify(evidence, null, 2));
}
compare().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
