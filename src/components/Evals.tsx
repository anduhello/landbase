import { useState } from "react";
import {
  Upload,
  Play,
  Timer,
  CheckCircle2,
  XCircle,
  ChevronRight,
  Zap,
  Check,
  X,
  Search,
} from "lucide-react";
type R = Record<string, any>;
const pct = (a: number, b: number) =>
  b ? +((100 * a) / b).toFixed(1) + "%" : "—";
function values(m: R) {
  return [
    +((100 * m.correct) / m.total).toFixed(1),
    m.correct,
    m.total - m.correct,
    +(m.ms / m.total).toFixed(2),
  ];
}
const icons = [Timer, CheckCircle2, XCircle, Zap],
  colors = ["#10a142", "#307dff", "#ff790b", "#8954fa"];
function Comparison({ run, title }: { run: R; title: string }) {
  const { metrics: m, config: c } = run;
  return (
    <div className="compare">
      <b>
        {title} · {c.model === "local" ? "本地摘录" : c.model}
      </b>
      <small>
        {c.kb?.name}　{c.kb?.chunk_size}/{c.kb?.overlap}　前缀
        {c.kb?.entity_prefix ? "开" : "关"}　{c.blocks ?? "—"} 块
      </small>
      <dl>
        {[
          [m.k ? "Hit@3" : "旧版候选覆盖", pct(m.hits, m.normal)],
          ["引用率", pct(m.cited, m.normal)],
          ["资料外转人工", pct(m.transferred, m.manual)],
          ["平均耗时", (m.ms / m.total).toFixed(2) + " ms"],
          ["单题估算", "¥" + (m.cost / m.total).toFixed(6)],
          ["人工标注", (m.reviewed || 0) + " 题"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>
          工作流 v{c.version} · 提示词 {c.promptVersion || "历史版本"}
        </summary>
        <pre>{c.prompt}</pre>
        <small>
          语料 {c.corpus?.slice(0, 12)} · {c.embedding}
        </small>
      </details>
    </div>
  );
}
export default function Evals({ s, act, busy }: any) {
  const [set, pick] = useState<string>(s.reports[0]?.set_id || ""),
    [version, choose] = useState(""),
    [tab, filter] = useState(0),
    [query, search] = useState(""),
    [cat, category] = useState(""),
    [compare, setCompare] = useState(""),
    [detail, open] = useState<R>();
  const current = s.sets.find((x: R) => x.id === set) || s.sets[0];
  const list: R[] = s.reports.filter((r: R) => r.set_id === current?.id),
    r = list.find((x) => x.id === version) || list[0],
    index = list.indexOf(r),
    prev = list.find((x) => x.id === compare) || list[index + 1],
    m = r?.metrics;
  const options = list.map((x, i) => (
    <option key={x.id} value={x.id}>
      第 {list.length - i} 次 ·{" "}
      {x.config.model === "local" ? "本地摘录" : x.config.model}
    </option>
  ));
  const data: R[] = r?.results || [];
  const [onlyDiff, diffOnly] = useState(false);
  const before = (x: R) => prev?.results.find((y: R) => y.id === x.id);
  const changed = (x: R) => {
    const p = before(x);
    return (
      p &&
      (p.ok !== x.ok ||
        p.answer !== x.answer ||
        p.handoff !== x.handoff ||
        p.relevant !== x.relevant ||
        p.citations.join() !== x.citations.join() ||
        p.error !== x.error)
    );
  };
  const rows = data.filter(
    (x) =>
      (!prev || !onlyDiff || changed(x)) &&
      (!tab || (tab === 1) === x.ok) &&
      (!cat || cat === x.category) &&
      x.question.toLowerCase().includes(query.toLowerCase()),
  );
  const reset = () => {
    diffOnly(false);
    filter(0);
    category("");
    search("");
    open(undefined);
    choose("");
    setCompare("");
  };
  return (
    <>
      <div className="row heading">
        <h1>评测中心</h1>
        <label className="btn">
          <Upload />
          导入题集
          <input
            hidden
            type="file"
            accept=".json,.md"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                const out = await act({
                  op: "set",
                  name: f.name,
                  raw: await f.text(),
                });
                if (out) {
                  reset();
                  pick(out.set);
                }
              }
              e.target.value = "";
            }}
          />
        </label>
        <button
          disabled={busy || !current}
          className="blue"
          onClick={() => {
            reset();
            act({ op: "eval", set: current.id });
          }}
        >
          <Play fill="currentColor" />
          {busy ? "处理中…" : "运行评测"}
        </button>
      </div>
      <section>
        <div className="row">
          <h2>{current?.name || "导入 Markdown 或 JSON 题集"}</h2>
          {s.sets.length > 1 && (
            <select
              aria-label="题集"
              value={current.id}
              onChange={(e) => {
                reset();
                pick(e.target.value);
              }}
            >
              {s.sets.map((x: R) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          )}
          {r && (
            <>
              <small>评测版本</small>
              <select
                aria-label="评测版本"
                value={r.id}
                onChange={(e) => {
                  reset();
                  choose(e.target.value);
                }}
              >
                {options}
              </select>
            </>
          )}
        </div>
        {r && (
          <>
            <small>
              题目数量：{m.total}　 |　 评测时间：
              {new Date(r.created_at).toLocaleString("zh-CN", {
                hour12: false,
              })}
              　 |　 耗时：{m.ms} ms　 |　 估算 ¥{m.cost.toFixed(5)}
            </small>
            <div className="metrics">
              {["总体准确率", "回答正确数", "回答错误数", "平均响应时延"].map(
                (label, i) => {
                  const Icon = icons[i],
                    v = values(m)[i],
                    p = prev && values(prev.metrics)[i],
                    diff = +(v - p).toFixed(2),
                    series = list
                      .slice(index, index + 6)
                      .reverse()
                      .map((x) => values(x.metrics)[i]);
                  return (
                    <div
                      key={label}
                      style={{ "--tone": colors[i] } as React.CSSProperties}
                    >
                      <div className="row">
                        <Icon />
                        {label}
                      </div>
                      <strong>
                        {v}
                        {i === 0 ? "%" : i === 3 ? " ms" : " / " + m.total}
                      </strong>
                      {prev && (
                        <b
                          style={{
                            color: (i < 2 ? diff >= 0 : diff <= 0)
                              ? colors[0]
                              : colors[2],
                          }}
                        >
                          {" "}
                          {diff > 0 ? "+" : ""}
                          {diff}
                          {i === 0 ? " pp" : ""}
                        </b>
                      )}
                      <small>{prev ? "对比值　" + p : "首次评测"}</small>
                      <div className="bars">
                        {series.map((x, k) => (
                          <i
                            key={k}
                            title={String(x)}
                            style={{
                              height:
                                Math.max(
                                  7,
                                  (100 * x) / Math.max(1, ...series),
                                ) + "%",
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                },
              )}
            </div>
            <div className="row spread">
              评测结果分布
              <div className="strip">
                <div style={{ width: pct(m.correct, m.total) }}>
                  {m.correct > 0 && pct(m.correct, m.total)}
                </div>
              </div>
              正确 {m.correct}　错误 {m.total - m.correct}
            </div>
            <div className="row">
              <small>
                检索命中 {m.hits}/{m.normal}　 引用 {m.cited}/{m.normal}　
                正确转人工 {m.transferred}/{m.manual}　 ·　 块长{" "}
                {r.config.kb?.chunk_size} / 重叠 {r.config.kb?.overlap}
              </small>
              {list.length > 1 && (
                <>
                  <small>对比</small>
                  <select
                    aria-label="对比版本"
                    value={compare}
                    onChange={(e) => {
                      diffOnly(false);
                      setCompare(e.target.value);
                    }}
                  >
                    <option value="">上一次</option>
                    {options.filter((_, i) => i !== index)}
                  </select>
                </>
              )}
            </div>
            <div className="pair">
              <Comparison run={r} title="当前报告" />
              {prev && <Comparison run={prev} title="对比报告" />}
            </div>
          </>
        )}
      </section>
      {r && (
        <section>
          <div className="row">
            <h2>逐题明细</h2>
            {prev && (
              <label>
                <input
                  type="checkbox"
                  checked={onlyDiff}
                  onChange={(e) => diffOnly(e.target.checked)}
                />{" "}
                只看差异（{data.filter(changed).length}）
              </label>
            )}
          </div>
          <div className="row filters">
            {["全部", "回答正确", "回答错误"].map((t, i) => (
              <button
                key={t}
                className={tab === i ? "active" : ""}
                onClick={() => filter(i)}
              >
                {t}（{[m.total, m.correct, m.total - m.correct][i]}）
              </button>
            ))}
            <select
              aria-label="类别"
              value={cat}
              onChange={(e) => category(e.target.value)}
            >
              <option value="">全部类别</option>
              {[...new Set(data.map((x) => x.category))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <label className="find">
              <Search />
              <input
                placeholder="搜索题目关键词"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "序号",
                    "题目",
                    "评测结果",
                    "回答来源",
                    "响应时延",
                    "操作",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr
                    className={changed(x) ? "changed" : ""}
                    key={x.id}
                    onClick={() => open(x)}
                  >
                    <td>{data.indexOf(x) + 1}</td>
                    <td>
                      {x.question} {changed(x) && <b> · 有变化</b>}
                      {typeof x.review === "boolean" && " · 已复核"}
                    </td>
                    <td>
                      <span className={x.ok ? "good" : "bad"}>
                        {x.ok ? <Check /> : <X />}
                        {x.ok ? "回答正确" : "回答错误"}
                      </span>
                    </td>
                    <td>
                      <em>
                        {x.citations[0]?.split(" · ").pop() ||
                          (x.error
                            ? "执行失败"
                            : x.handoff
                              ? "人工转接"
                              : "无引用")}
                      </em>
                    </td>
                    <td>{x.ms} ms</td>
                    <td>
                      <button className="icon" aria-label="查看明细">
                        <ChevronRight />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && <p>没有匹配的题目</p>}
        </section>
      )}
      {detail && (
        <div className="overlay" onClick={() => open(undefined)}>
          <section onClick={(e) => e.stopPropagation()}>
            <div className="row">
              <h2>{detail.question}</h2>
              <button onClick={() => open(undefined)}>关闭</button>
            </div>
            <p>期望　{detail.should ? "转人工" : detail.expected}</p>
            <p>{detail.error || detail.answer}</p>
            {m.k && (
              <div className="row">
                <small>
                  自动判定 {(detail.automatic ?? detail.ok) ? "正确" : "错误"} ·
                  命中{" "}
                  {detail.should ? "不适用" : detail.relevant ? "是" : "否"}
                </small>
                {["标为正确", "标为错误", "清除标注"].map((label, i) => (
                  <button
                    key={label}
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await act({
                          op: "review",
                          id: r.id,
                          caseId: detail.id,
                          verdict: [true, false, null][i],
                        })
                      )
                        open(undefined);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <small>{detail.citations.join(" / ")}</small>
            {prev && (
              <p>
                对比回答　
                {before(detail)?.answer || before(detail)?.error}{" "}
                <small>{before(detail)?.citations.join(" / ")}</small>
              </p>
            )}
            <pre>{JSON.stringify(detail.trace, null, 2)}</pre>
          </section>
        </div>
      )}
    </>
  );
}
