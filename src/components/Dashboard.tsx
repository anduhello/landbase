import { useRef, useState } from "react";
import {
  BookOpen,
  Box,
  Check,
  ChevronRight,
  Ellipsis,
  Plus,
  Upload,
  Layers,
} from "lucide-react";

type Metrics = {
  correct: number;
  total: number;
  normal: number;
  manual: number;
  hits: number;
  cited: number;
  transferred: number;
  k?: number;
};
type Run = { id: string; set_id: string; metrics: Metrics };
type App = {
  id: string;
  name: string;
  kb_id: string;
  liveVersion: number | null;
  survey?: string;
};
type Base = { id: string; name: string; documents: number; chunks: number };
export type State = {
  list: App[];
  a: {
    id: string;
    model_id: string;
    kb_id: string;
    fallback?: string;
    prompt_template: string;
  } | null;
  bases: Base[];
  reports: Run[];
  progress: null | {
    blocks: number;
    ran: boolean;
    current: boolean;
    postReleaseUsage: boolean;
  };
};
type Go = (page: number, app?: string, kb?: string) => void;
type Act = (data: Record<string, unknown>) => Promise<any>;
type Report = {
  mapped: string[];
  unsupported: { title: string; type: string; reason: string }[];
  notes: string[];
  nextSteps: string[];
};

function ImportDify({
  s,
  go,
  busy,
  act,
}: {
  s: State;
  go: Go;
  busy: boolean;
  act: Act;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const reportDialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [dsl, setDsl] = useState("");
  const [kb, setKb] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    app: string;
    kb: string;
    report: Report;
  }>();
  const list = (title: string, items: string[]) =>
    items.length > 0 && (
      <>
        <h3>{title}</h3>
        <ul>
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </>
    );
  return (
    <>
      <button disabled={busy} onClick={() => dialog.current?.showModal()}>
        <Upload />
        导入 Dify DSL
      </button>
      <dialog className="guide wide" ref={dialog}>
        <h2>导入 Dify DSL</h2>
        <p>
          在 Dify 应用菜单中导出 DSL（.yml / .yaml），上传文件或粘贴内容。
          提示词、知识检索参数和模型参数会映射为 Landbase 应用；DSL
          不含知识库文档，导入后需上传文档或绑定已有知识库。
          不支持的节点会在导入报告中逐个列明。
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="stack">
          <div>
            <button type="button" onClick={() => fileInput.current?.click()}>
              <Upload />
              {fileName || "选择 DSL 文件"}
            </button>
            <input
              ref={fileInput}
              hidden
              type="file"
              accept=".yml,.yaml"
              aria-label="选择 DSL 文件"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (f.size > 1_000_000) {
                  setError("DSL 文件超过 1 MB，已拒绝导入");
                  return;
                }
                setError("");
                setFileName(f.name);
                setDsl(await f.text());
              }}
            />
          </div>
          <label>
            或粘贴 DSL 内容
            <textarea
              value={dsl}
              onChange={(e) => setDsl(e.target.value)}
              placeholder={"app:\n  mode: advanced-chat\n  name: 我的应用\n..."}
            />
          </label>
          <label>
            绑定知识库
            <select value={kb} onChange={(e) => setKb(e.target.value)}>
              <option value="">自动创建占位知识库（导入后上传文档）</option>
              {s.bases.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}（文档 {b.documents}）
                </option>
              ))}
            </select>
          </label>
        </div>
        <form method="dialog">
          <button
            type="button"
            className="blue"
            disabled={busy || !dsl.trim()}
            onClick={async () => {
              const d = await act({ op: "importDify", dsl, kb });
              if (d?.report) {
                setResult(d);
                dialog.current?.close();
                reportDialog.current?.showModal();
              }
            }}
          >
            {busy ? "导入中…" : "解析并导入"}
          </button>
          <button>取消</button>
        </form>
      </dialog>
      <dialog className="guide wide" ref={reportDialog}>
        <h2>Dify DSL 导入报告</h2>
        {result && (
          <>
            {list("已映射", result.report.mapped)}
            {result.report.unsupported.length > 0 && (
              <>
                <h3>未迁移节点</h3>
                <ul>
                  {result.report.unsupported.map((x, i) => (
                    <li key={i}>
                      {x.title}（{x.type}）：{x.reason}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {list("降级与提示", result.report.notes)}
            {list("下一步", result.report.nextSteps)}
          </>
        )}
        <form method="dialog">
          <button
            type="button"
            className="blue"
            onClick={() => result && go(2, result.app, result.kb)}
          >
            去知识库上传文档
          </button>
          <button
            type="button"
            onClick={() => result && go(3, result.app, result.kb)}
          >
            去问答调试
          </button>
          <button>关闭</button>
        </form>
      </dialog>
    </>
  );
}
const rate = (m: Metrics) => +((100 * m.correct) / m.total).toFixed(1);
function Trend({ runs }: { runs: Run[] }) {
  const values = runs.map((r) => rate(r.metrics));
  const floor = Math.min(60, Math.floor(Math.min(...values) / 20) * 20);
  const y = (v: number) => 14 + (132 * (100 - v)) / (100 - floor);
  const points = values.map((v, i) => ({
    v,
    x: values.length === 1 ? 280 : 78 + (i * 400) / (values.length - 1),
    y: y(v),
  }));
  const line = points.map((p) => p.x + "," + p.y).join(" ");
  return (
    <svg
      className="trend"
      viewBox="0 0 510 180"
      role="img"
      aria-label={"同一题集最近通过率 " + values.join("%、") + "%"}
    >
      <defs>
        <linearGradient id="shade" x2="0" y2="1">
          <stop stopColor="#1462ff" stopOpacity=".33" />
          <stop offset="1" stopColor="#1462ff" stopOpacity=".025" />
        </linearGradient>
      </defs>
      {Array.from({ length: 5 }, (_, i) => 100 - (i * (100 - floor)) / 4).map(
        (v) => (
          <g key={v}>
            <text x="38" y={y(v) + 5} textAnchor="end">
              {v}%
            </text>
            <path
              d={"M49 " + y(v) + "H508"}
              stroke="#bfd1f2"
              strokeDasharray={v === floor ? "" : "3 3"}
            />
          </g>
        ),
      )}
      {points.length > 1 && (
        <>
          <polygon points={"78,146 " + line + " 478,146"} fill="url(#shade)" />
          <polyline
            points={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </>
      )}
      {points.map((p, i) => (
        <g key={runs[i].id}>
          <circle
            cx={p.x}
            cy={p.y}
            r={i === points.length - 1 ? 6 : 4.4}
            stroke={i === points.length - 1 ? "white" : "currentColor"}
            strokeWidth="2"
            fill={i === points.length - 1 ? "currentColor" : "white"}
          >
            <title>
              {p.v}% · {runs[i].metrics.correct}/{runs[i].metrics.total}
            </title>
          </circle>
          <text x={p.x} y="172" textAnchor="middle">
            {i === points.length - 1
              ? "最近"
              : "前" + (points.length - i - 1) + "次"}
          </text>
        </g>
      ))}
    </svg>
  );
}
function Recent({ s, go }: { s: State; go: Go }) {
  const latest = s.reports[0];
  const m = latest?.metrics;
  const bars: [string, number, number][] = m
    ? [
        [m.k ? "检索命中" : "候选覆盖", m.hits, m.normal],
        ["引用覆盖", m.cited, m.normal],
        ["转人工", m.transferred, m.manual],
      ]
    : [];
  return (
    <section className="recent">
      <div className="cap">
        <h2>最近评测</h2>
        {m && (
          <button className="link" onClick={() => go(6)}>
            查看报告
            <ChevronRight />
          </button>
        )}
      </div>
      {m ? (
        <>
          {!s.progress?.current && <small>配置已变更，以下为历史结果</small>}
          <div className="score">
            <b>{rate(m)}%</b>
            <span>
              {m.correct} / {m.total} 题通过
            </span>
          </div>
          <Trend
            runs={s.reports
              .filter((r) => r.set_id === latest.set_id)
              .slice(0, 6)
              .reverse()}
          />
          {bars.map(([label, n, d]) => (
            <div className="measure" key={label}>
              {label}
              <i>
                <span style={{ width: (d ? (100 * n) / d : 0) + "%" }} />
              </i>
              <span>{d ? n + " / " + d : "—"}</span>
            </div>
          ))}
        </>
      ) : (
        <div className="blank">
          暂无评测记录
          <p>
            {s.a
              ? "进入评测中心导入题集，运行后即可查看通过率和引用情况。"
              : "导入示例即可体验 20 题评测。"}
          </p>
          {s.a && <button onClick={() => go(6)}>开始评测</button>}
        </div>
      )}
    </section>
  );
}
function AppRow({
  app: x,
  base,
  go,
  index,
}: {
  app: App;
  base?: Base;
  go: Go;
  index: number;
}) {
  const menu = useRef<HTMLDialogElement>(null);
  const Icon = index % 2 ? Layers : Box;
  const survey = x.survey ? JSON.parse(x.survey) : null;
  return (
    <div className="item">
      <span className="tile">
        <Icon />
      </span>
      <div className="desc">
        <b>{x.name}</b>
        <small>
          {base?.name || "未绑定"} ·{" "}
          {x.liveVersion ? "v" + x.liveVersion : "草稿"}
        </small>
      </div>
      <span className={x.liveVersion ? "badge live" : "badge"}>
        {x.liveVersion ? "已发布" : "草稿"}
      </span>
      <button className="link" onClick={() => go(3, x.id)}>
        调试
      </button>
      <button className="link" onClick={() => go(6, x.id)}>
        评测
      </button>
      <button
        className="icon"
        aria-label={x.name + "更多操作"}
        onClick={() => menu.current?.showModal()}
      >
        <Ellipsis />
      </button>
      <dialog className="guide" ref={menu}>
        <h2>{x.name}</h2>
        {survey && survey.source === "dify-dsl" && (
          <details>
            <summary>查看 Dify 导入信息</summary>
            <p>
              来源　Dify DSL（{survey.mode}，版本 {survey.version}）
            </p>
            <p>
              原模型　{survey.difyModel?.provider} / {survey.difyModel?.name}
            </p>
            <p>原知识库引用　{survey.datasetCount} 个（文档需另行上传）</p>
            {survey.openingStatement && (
              <p>开场白　{survey.openingStatement}</p>
            )}
          </details>
        )}
        {survey && survey.source !== "dify-dsl" && (
          <details>
            <summary>查看需求记录</summary>
            {[
              ["scene", "场景"],
              ["sources", "资料来源"],
              ["examples", "典型问题"],
              ["rule", "转人工规则"],
            ].map(([k, label]) => (
              <p key={k}>
                {label}　{survey[k] || "未填写"}
              </p>
            ))}
          </details>
        )}
        <form method="dialog">
          <button type="button" onClick={() => go(4, x.id)}>
            工作流
          </button>
          <button type="button" onClick={() => go(8, x.id)}>
            发布交付
          </button>
          <button>关闭</button>
        </form>
      </dialog>
    </div>
  );
}
export default function Dashboard({
  s,
  go,
  busy,
  act,
}: {
  s: State;
  go: Go;
  busy: boolean;
  act: Act;
}) {
  const current = s.list.find((x) => x.id === s.a?.id);
  const p = s.progress;
  const done = [
    !!current,
    !!p?.blocks,
    !!p?.ran,
    !!p?.current,
    !!current?.liveVersion,
    !!p?.postReleaseUsage,
  ];
  const links = [1, 2, 4, 6, 8, 7];
  const all = useRef<HTMLDialogElement>(null);
  const baseRow = (b: Base) => (
    <button className="baseRow" key={b.id} onClick={() => go(2, s.a?.id, b.id)}>
      <span className="tile">
        <BookOpen />
      </span>
      <span className="desc">
        <b>{b.name}</b>
        <small>
          文档 {b.documents}　 |　 分块 {b.chunks}
        </small>
      </span>
      <ChevronRight />
    </button>
  );
  return (
    <div className="dash">
      <div className="cap actions">
        <h1>工作台</h1>
        <button
          aria-label="导入华工重机示例并评测"
          title="导入华工重机示例并评测"
          disabled={busy}
          onClick={() => act({ op: "demo" })}
        >
          <Upload />
          {busy ? "导入中…" : "导入示例"}
        </button>
        <ImportDify s={s} go={go} busy={busy} act={act} />
        <button className="blue" onClick={() => go(1)}>
          <Plus />
          新建应用
        </button>
      </div>
      <section className="journey">
        <div className="glass" />
        <div className="route">
          <div className="cap">
            <h2>{current?.name || "创建第一个应用"}</h2>
            {current && (
              <span>
                {current.liveVersion
                  ? "已发布 v" + current.liveVersion
                  : "草稿"}
              </span>
            )}
          </div>
          <div className="count">
            实施进度 <b>{done.filter(Boolean).length}/6</b>
          </div>
          <div className="steps">
            {[
              "需求调研",
              "知识入库",
              "工作流试跑",
              "配置评测",
              "版本交付",
              "用量复盘",
            ].map((name, i) => (
              <button
                key={name}
                aria-label={"前往" + name + (done[i] ? "，已有记录" : "")}
                className={
                  done[i]
                    ? "complete"
                    : i === done.indexOf(false)
                      ? "nextStep"
                      : ""
                }
                onClick={() =>
                  go(
                    !current && i > 1 ? 1 : links[i],
                    current?.id,
                    current?.kb_id,
                  )
                }
              >
                <span>{done[i] ? <Check /> : i + 1}</span>
                {name}
              </button>
            ))}
          </div>
        </div>
      </section>
      <div className="dashGrid">
        <div>
          <section>
            <h2>我的应用</h2>
            {s.list.map((x, i) => (
              <AppRow
                key={x.id}
                app={x}
                index={i}
                base={s.bases.find((b) => b.id === x.kb_id)}
                go={go}
              />
            ))}
            {!current && <p>从「新建应用」填写需求，或导入华工重机示例。</p>}
          </section>
          <section>
            <div className="cap">
              <h2>知识库</h2>
              <button className="link" onClick={() => all.current?.showModal()}>
                查看全部
                <ChevronRight />
              </button>
            </div>
            {s.bases.slice(0, 2).map(baseRow)}
            {!s.bases.length && (
              <button onClick={() => go(2)}>创建知识库</button>
            )}
            <dialog className="guide" ref={all}>
              <h2>全部知识库</h2>
              {s.bases.map(baseRow)}
              <form method="dialog">
                <button className="blue" type="button" onClick={() => go(2)}>
                  管理知识库
                </button>
                <button>关闭</button>
              </form>
            </dialog>
          </section>
        </div>
        <Recent s={s} go={go} />
      </div>
    </div>
  );
}
