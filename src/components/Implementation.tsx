import { useState } from "react";
export function Block({ c, act }: any) {
  const [editing, edit] = useState(false);
  return (
    <article>
      <small>{c.source_label}</small>
      {editing ? (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await act({
                op: "editBlock",
                id: c.id,
                content: new FormData(e.currentTarget).get("content"),
              })
            )
              edit(false);
          }}
        >
          <textarea
            name="content"
            required
            defaultValue={c.content}
            maxLength={2048}
          />
          <small>会同步更新向量与全文索引。整库重建会按原文覆盖编辑。</small>
          <button>保存分块</button>
          <button type="button" onClick={() => edit(false)}>
            取消
          </button>
        </form>
      ) : (
        <>
          <p>{c.content}</p>
          <button onClick={() => edit(true)}>编辑分块</button>{" "}
          <button onClick={() => act({ op: "toggle", id: c.id })}>
            {c.enabled ? "禁用" : "启用"}
          </button>
        </>
      )}
    </article>
  );
}
export function Ranking({ hits, act, q }: any) {
  return (
    <>
      <p>
        按向量与全文最高分分别归一化，权重为 0.45 和
        0.25。重排再计入词项覆盖与型号，保留最多 3 块进入提示词。
      </p>
      {hits.map((h: any) => (
        <article key={h.id}>
          <div className="row">
            <b>
              #{h.before} → #{h.rank}
            </b>
            <b>{h.source_label}</b>
            <span className={h.selected ? "good" : "muted"}>
              {h.selected
                ? "上下文 [" + h.rank + "]"
                : h.eligible
                  ? "候补"
                  : "已过滤"}
            </span>
          </div>
          <p>
            {h.reason}　向量 {h.vector.toFixed(4)}　FTS5 {h.lexical.toFixed(5)}
            　加权 {h.blend.toFixed(4)}　重排 {h.score.toFixed(4)}
          </p>
          <details open={h.rank === 1}>
            <summary>查看分块原文</summary>
            <pre>{h.content}</pre>
          </details>
          <button
            onClick={async () => {
              if (await act({ op: "toggle", id: h.id }))
                await act({ op: "search", q });
            }}
          >
            禁用并重查
          </button>
        </article>
      ))}
    </>
  );
}
export function Totals({ s }: any) {
  const [model, setModel] = useState(""),
    [day, setDay] = useState("");
  const filtered = s.totals.filter(
    (t: any) => (!model || model === t.model) && (!day || day === t.day),
  );
  const sum = (k: string) =>
    filtered.reduce((n: number, t: any) => n + (t[k] || 0), 0);
  return (
    <section>
      <div className="row">
        <h2>{s.a.name} · 用量汇总</h2>
        <select
          aria-label="用量模型"
          value={model}
          onChange={(e) => setModel(e.target.value)}
        >
          <option value="">全部模型</option>
          {Array.from(new Set<string>(s.totals.map((x: any) => x.model))).map(
            (m) => (
              <option key={m}>{m}</option>
            ),
          )}
        </select>
        <input
          aria-label="统计日期"
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      </div>
      <p>
        {sum("n")} 次调用　失败率{" "}
        {sum("n") ? ((100 * sum("failures")) / sum("n")).toFixed(1) + "%" : "—"}
        　{sum("tokens")} Tokens　估算 ¥{sum("cost").toFixed(6)}
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {["日期", "模型", "生成尝试", "失败", "Token", "费用估算"].map(
                (x) => (
                  <th key={x}>{x}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {filtered.map((x: any) => (
              <tr key={x.day + x.model}>
                <td>{x.day}</td>
                <td>{x.model}</td>
                <td>{x.n}</td>
                <td>{x.failures}</td>
                <td>{x.tokens}</td>
                <td>¥{x.cost.toFixed(6)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function Policy({ a }: any) {
  const flags = JSON.parse(a.policies || "{}");
  return (
    <div>
      <small>附加提示词约束 · 保留模板中已有的要求，不改变工作流分支。</small>
      <div className="row">
        {["grounded", "cite", "transfer"].map((key, i) => (
          <label key={key}>
            <input
              type="checkbox"
              name={key}
              defaultChecked={flags[key] ?? true}
            />{" "}
            {["仅据资料", "强制引用", "资料外转人工"][i]}
          </label>
        ))}
      </div>
    </div>
  );
}
