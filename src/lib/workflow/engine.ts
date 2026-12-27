import { check, run, explain, type Row } from "../db";
import { nanoid } from "nanoid";
import { labels, transfer } from "./nodes";
import { generate } from "../llm/adapter";
import { retrieve } from "../rag/retrieve";
export function order(graph: Row) {
  const nodes: Row[] = graph.nodes,
    edges: Row[] = graph.edges;
  const ids = new Set(nodes.map((n) => n.id));
  check(
    nodes.length <= 30 &&
      ids.size === nodes.length &&
      edges.every((e) => ids.has(e.source) && ids.has(e.target)),
    "节点或连线无效",
  );
  const sorted: Row[] = [];
  const pending = new Set(nodes);
  while (pending.size) {
    const node = [...pending].find(
      (n) =>
        !edges.some(
          (e) =>
            e.target === n.id && [...pending].some((p) => p.id === e.source),
        ),
    );
    check(node, "工作流存在环路");
    const kind = node.data.label,
      out = edges.filter((e) => e.source === node.id);
    check(
      labels.includes(kind) &&
        (kind === "开始"
          ? sorted.length === 0
          : edges.some((e) => e.target === node.id)),
      "请从唯一开始节点连通所有节点",
    );
    if (kind === "条件分支")
      check(
        out.every(
          (e) =>
            !e.sourceHandle ||
            e.sourceHandle === (e.label === "命中" ? "hit" : "miss"),
        ),
        "分支出口和连线标签不一致",
      );
    check(
      kind === "结束"
        ? out.length === 0
        : kind === "条件分支"
          ? out.length === 2 &&
            ["命中", "未命中"].every((x) => out.some((e) => e.label === x))
          : out.length === 1,
      "检查出口数量与命中、未命中标签",
    );
    pending.delete(node);
    sorted.push(node);
  }
  return sorted;
}
export async function execute(
  app: Row,
  q: string,
  send: (d: string) => void = () => {},
) {
  const trace: Row[] = [],
    active = new Set<string>(),
    start = Date.now(),
    graph = app.graph;
  const policies = app.policies ? JSON.parse(app.policies) : {};
  const topK = Math.min(
    10,
    Math.max(1, Math.round(policies.retrieval?.topK) || 3),
  );
  let hits: Row[] = [],
    answer = "",
    handoff = false,
    sawRetrieval = false,
    status = "failed",
    input = 0,
    output = 0,
    cost = 0,
    model = "",
    http = "";
  try {
    for (const node of order(graph)) {
      const kind = node.data.label;
      if (kind !== "开始" && !active.has(node.id)) continue;
      const t = Date.now(),
        step: Row = {
          nodeId: node.id,
          kind,
          input:
            kind === "条件分支" || kind === "LLM"
              ? { question: q, sources: hits.map((h) => h.source_label) }
              : answer || q,
          tokens: 0,
        };
      trace.push(step);
      try {
        if (kind === "知识检索") {
          sawRetrieval = true;
          const threshold = policies.retrieval?.scoreThreshold;
          hits = (await retrieve(app.kb_id, q, app.frozen, Math.max(5, topK)))
            .filter((h) => h.eligible)
            .filter(
              (h) =>
                !threshold ||
                !process.env.EMBED_API_KEY ||
                h.vector >= threshold,
            )
            .slice(0, topK);
        }
        if (kind === "HTTP") {
          const url = process.env.WORKFLOW_HTTP_URL;
          check(url, "管理员未设置 WORKFLOW_HTTP_URL");
          const res = await fetch(url, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(5000),
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: q }),
          });
          check(res.ok, "HTTP 节点失败");
          http = (await res.text()).slice(0, 2000);
        }
        if (
          kind === "人工转接" ||
          (kind === "LLM" && sawRetrieval && !hits.length)
        ) {
          handoff = true;
          answer = transfer;
          send(answer);
        } else if (kind === "LLM") {
          if (policies.answerPrefix) send(policies.answerPrefix);
          const result = await generate(
            app,
            q + (http ? "\n补充信息：" + http : ""),
            hits,
            send,
          );
          if (policies.answerSuffix) send(policies.answerSuffix);
          step.tokens = result.input + result.output;
          step.model = result.model;
          answer =
            (policies.answerPrefix || "") +
            result.answer +
            (policies.answerSuffix || "");
          model = result.model;
          input += result.input;
          output += result.output;
          cost += result.cost;
          handoff =
            /未收录|转人工|not available|human agent/i.test(answer) &&
            !/\[\d+\]/.test(answer);
        }
        const branch = hits.length ? "命中" : "未命中";
        step.output =
          kind === "知识检索"
            ? hits.map((x) => x.source_label)
            : kind === "条件分支"
              ? branch
              : kind === "HTTP"
                ? http
                : answer || q;
        for (const e of graph.edges)
          if (
            e.source === node.id &&
            (kind !== "条件分支" || e.label === branch)
          )
            active.add(e.target);
      } catch (e) {
        step.error = explain(e);
        throw e;
      } finally {
        step.ms = Date.now() - t;
      }
    }
    check(answer, "请连接 LLM 或人工转接节点");
    const citations = handoff
      ? []
      : hits
          .filter((_, i) => answer.includes("[" + (i + 1) + "]"))
          .map((h) => h.source_label);
    status = "ok";
    return {
      answer,
      handoff,
      citations,
      input,
      output,
      cost,
      model,
      hit: hits[0]?.source_label,
      evidence: hits.map((x) => ({ source: x.source_label, text: x.content })),
      ms: Date.now() - start,
      trace,
    };
  } catch (e) {
    if (!trace.at(-1)?.error) trace.push({ error: explain(e) });
    throw e;
  } finally {
    run(
      "insert into workflow_runs values(?,?,?,?,?,?)",
      nanoid(),
      app.id,
      status,
      JSON.stringify(trace),
      app.version,
      start,
    );
  }
}
