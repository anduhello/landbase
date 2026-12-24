"use client";
import { useState, useEffect } from "react";
import {
  Layers,
  House,
  ClipboardList,
  BookOpen,
  MessageSquareMore,
  Workflow,
  Box,
  ChartNoAxesColumn,
  Database,
  Send,
  LogOut,
  Menu,
  ArrowRight,
} from "lucide-react";
import { Chat } from "./Chat";
import { Journey, Block, Ranking, Totals, Policy } from "./Implementation";
import Flow from "./Flow";
import Evals from "./Evals";
type R = Record<string, any>;
const names = [
  "工作台",
  "需求调研",
  "知识库",
  "问答调试",
  "工作流",
  "模型接入",
  "评测中心",
  "用量计费",
  "发布交付",
];
const icons = [
  House,
  ClipboardList,
  BookOpen,
  MessageSquareMore,
  Workflow,
  Box,
  ChartNoAxesColumn,
  Database,
  Send,
];
const logo = (
  <div className="logo">
    <Layers />
    <div>
      落地台<small>Landbase</small>
    </div>
  </div>
);
async function post(b: R) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(b),
  });
  const d = await res.json();
  if (res.status === 401) location.replace("/login");
  if (d.error) throw Error(d.error);
  return d;
}
export default function Studio({
  email,
  path,
}: {
  email: string;
  path: string[];
}) {
  const [s, set] = useState<R>(),
    [err, fail] = useState(""),
    [busy, wait] = useState(false),
    [reg, register] = useState(false),
    [hits, show] = useState<R[]>(),
    [menu, expand] = useState(false);
  const [lastQuery, remember] = useState("");
  const a = s?.a,
    k = s?.k,
    app = a?.id,
    kb = k?.id;
  const links = [
    "dashboard",
    "survey",
    "knowledge",
    "chat",
    "workflow",
    "models",
    "evals",
    "usage",
    "publish",
  ];
  const page = Math.max(
    0,
    links.indexOf(path[0] === "apps" ? path[2] : path[0]),
  );
  function go(i: number, id = app, key = kb) {
    if (id) localStorage.setItem("app", id);
    // Full navigation resets all app-scoped client state, including unsaved graphs.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.assign(
      "/" +
        ([3, 4].includes(i) && id ? "apps/" + id + "/" : "") +
        links[i] +
        (i === 2 && key ? "/" + key : ""),
    );
  }
  async function act(b: R) {
    wait(true);
    fail("");
    try {
      const d = await post({ app, kb, ...b });
      if (["login", "register", "logout"].includes(b.op)) {
        location.href = b.op === "logout" ? "/login" : "/dashboard";
        return;
      }
      if (b.op === "demo") {
        go(6, d.app, d.kb);
        return;
      }
      if (b.op === "create") {
        go(3, d.app, d.kb);
        return;
      }
      if (b.op === "search") {
        remember(b.q);
        show(d.hits);
        return;
      }
      if (b.op === "base") {
        go(2, app, d.kb);
        return;
      }
      if (b.op === "deleteBase") {
        go(0);
        return;
      }
      const next =
        b.op === "state" ? d : await post({ op: "state", app, kb: b.kb ?? kb });
      set(next);
      show(undefined);
      if (["save", "saveBase", "graph", "provider", "upload"].includes(b.op))
        fail("已保存");
      return d;
    } catch (e) {
      fail(e instanceof Error ? e.message : "连接失败");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (email)
      act({
        op: "state",
        app: path[0] === "apps" ? path[1] : localStorage.getItem("app") || "",
        kb: path[0] === "knowledge" ? path[1] : "",
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const form = (op: string) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    act({ op, ...Object.fromEntries(new FormData(f)) }).then((d) => {
      if (d && ["provider", "base"].includes(op)) f.reset();
    });
  };
  const alert = err && (
    <div
      role="alert"
      style={
        err === "已保存" ? { color: "#087832", background: "#e5fae8" } : {}
      }
      onClick={() => fail("")}
    >
      {err}　×
    </div>
  );
  if (!email)
    return (
      <main className="login">
        <section>
          {logo}
          <h1>{reg ? "创建账号" : "登录工作空间"}</h1>
          {alert}
          <form className="stack" onSubmit={form(reg ? "register" : "login")}>
            <label>
              邮箱
              <input
                type="email"
                required
                name="email"
                placeholder="name@company.com"
              />
            </label>
            <label>
              密码
              <input
                type="password"
                autoComplete={reg ? "new-password" : "current-password"}
                required
                name="password"
                minLength={8}
                placeholder="至少 8 位"
              />
            </label>
            <button disabled={busy} className="blue">
              {reg ? "注册并登录" : "登录"}
              <ArrowRight />
            </button>
          </form>
          <button className="link" onClick={() => register(!reg)}>
            {reg ? "已有账号，返回登录" : "没有账号？创建账号"}
          </button>
        </section>
      </main>
    );
  if (!s) return <main>{alert || "正在载入工作空间…"}</main>;
  const bases = s.bases.map((x: R) => (
    <option key={x.id} value={x.id}>
      {x.name}
    </option>
  ));
  const models = (
    <>
      <option value="local">本地摘录</option>
      <option value="env">环境变量 · LLM_MODEL</option>
      {s.providers.map((x: R) => (
        <option key={x.id} value={x.id}>
          {x.name} / {x.models}
        </option>
      ))}
    </>
  );
  return (
    <>
      <aside className={menu ? "open" : ""}>
        {logo}
        <nav>
          {names.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                key={i}
                className={page === i ? "selected" : ""}
                onClick={() => go(i)}
              >
                <Icon />
                {name}
              </button>
            );
          })}
        </nav>
        <footer>
          <b>{email[0].toUpperCase()}</b>
          <span>{email}</span>
          <button
            aria-label="退出"
            className="icon"
            onClick={() => act({ op: "logout" })}
          >
            <LogOut />
          </button>
        </footer>
      </aside>
      <header>
        <button
          className="mobile icon"
          aria-label="菜单"
          onClick={() => expand(!menu)}
        >
          <Menu />
        </button>
        <small>工作空间　/</small>
        {a && (
          <select
            aria-label="当前应用"
            value={app}
            onChange={(e) => go(page, e.target.value, "")}
          >
            {s.list.map((x: R) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        )}
        <span className="good">
          ●　{a && a.model_id !== "local" ? "模型模式" : "本地模式"}
        </span>
      </header>
      <main className="workspace">
        {alert}
        {(page !== 6 || !app) && <h1>{names[page]}</h1>}
        {page === 0 && (
          <>
            <Journey s={s} go={go} />
            <section>
              <div className="row">
                <h2>我的应用</h2>
                <button disabled={busy} onClick={() => act({ op: "demo" })}>
                  导入华工重机示例并评测
                </button>
                <button className="blue" onClick={() => go(1)}>
                  ＋ 新建应用
                </button>
              </div>
              {!app && (
                <p>从外贸调研模板开始，或导入虚构设备资料，体验 20 题评测。</p>
              )}
              {s.list.map((x: R) => (
                <div className="item" key={x.id}>
                  <Box />
                  <b>{x.name}</b>
                  <small>
                    {s.bases.find((y: R) => y.id === x.kb_id)?.name || "未绑定"}{" "}
                    ·{" "}
                    {x.published_version
                      ? "发布过 v" + x.published_version
                      : "草稿"}
                  </small>
                  <button onClick={() => go(3, x.id)}>调试</button>
                  <button onClick={() => go(6, x.id)}>评测</button>
                </div>
              ))}
            </section>
            <section>
              <h2>知识库</h2>
              {s.bases.map((x: R) => (
                <button key={x.id} onClick={() => go(2, app, x.id)}>
                  <BookOpen />
                  {x.name}
                </button>
              ))}
              <button onClick={() => go(2, app, "")}>管理知识库 →</button>
            </section>
          </>
        )}
        {page === 1 && (
          <section>
            <h2>外贸询盘模板</h2>
            <form className="stack" onSubmit={form("create")}>
              <label>
                应用名称
                <input name="name" defaultValue="外贸询盘助手" required />
              </label>
              <label>
                知识库
                <select name="kb">
                  <option value="">自动创建空库</option>
                  {bases}
                </select>
              </label>
              <label>
                业务场景与目标客户
                <textarea
                  name="brief"
                  defaultValue="面向海外采购商，解答产品规格、交易条款和售后问题。"
                />
              </label>
              <label>
                资料来源
                <input
                  name="sources"
                  required
                  defaultValue="产品目录、交易条款、售后手册"
                />
              </label>
              <label>
                典型问题
                <input
                  name="examples"
                  required
                  defaultValue="设备的处理能力是多少？交期多久？"
                />
              </label>
              <label>
                转人工规则
                <input
                  name="rule"
                  required
                  defaultValue="资料不足时收集姓名、邮箱、国家和型号，交给销售跟进。"
                />
              </label>
              <button className="blue" disabled={busy}>
                创建应用草稿
              </button>
            </form>
          </section>
        )}
        {page === 2 && (
          <>
            <section>
              <form onSubmit={form("base")}>
                <input name="name" placeholder="新知识库名称" required />
                <button className="blue">＋ 创建知识库</button>
              </form>
            </section>
            {k && (
              <>
                <section>
                  <div className="row">
                    <select
                      aria-label="当前知识库"
                      value={kb}
                      onChange={(e) => go(2, app, e.target.value)}
                    >
                      {bases}
                    </select>
                    <button
                      className="danger"
                      onClick={() =>
                        confirm("删除知识库和全部文档？") &&
                        act({ op: "deleteBase" })
                      }
                    >
                      删除库
                    </button>
                  </div>
                  <form
                    onSubmit={(e) => {
                      if (
                        confirm("重建会覆盖手动编辑并重新启用所有分块，继续？")
                      )
                        form("saveBase")(e);
                      else e.preventDefault();
                    }}
                  >
                    <input name="name" defaultValue={k.name} />
                    <label>
                      块长{" "}
                      <input
                        type="number"
                        name="size"
                        defaultValue={k.chunk_size}
                      />
                    </label>
                    <label>
                      重叠{" "}
                      <input
                        type="number"
                        name="overlap"
                        defaultValue={k.overlap}
                      />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="prefix"
                        defaultChecked={!!k.entity_prefix}
                      />{" "}
                      实体前缀
                    </label>
                    <button disabled={busy}>保存并重建</button>
                  </form>
                </section>
                <section>
                  <div className="row">
                    <h2>文档与分块 · {s.blocks.length}</h2>
                    <label className="btn blue">
                      {busy ? "处理中…" : "上传文档"}
                      <input
                        hidden
                        type="file"
                        disabled={busy}
                        accept=".md,.txt,.pdf,.docx"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          if (f.size > 5000000) {
                            fail("文件请控制在 5 MB 以内");
                            return;
                          }
                          const binary = /\.(pdf|docx)$/i.test(f.name);
                          let original = null;
                          if (binary) {
                            const buf = new Uint8Array(await f.arrayBuffer());
                            let raw = "";
                            for (let i = 0; i < buf.length; i += 16000)
                              raw += String.fromCharCode(
                                ...buf.slice(i, i + 16000),
                              );
                            original = btoa(raw);
                          }
                          e.target.value = "";
                          await act({
                            op: "upload",
                            filename: f.name,
                            original,
                            body: binary ? "" : await f.text(),
                          });
                        }}
                      />
                    </label>
                  </div>
                  {s.docs.map((d: R) => (
                    <details key={d.id}>
                      <summary>
                        {d.filename}　{d.status} {d.error}
                      </summary>
                      <button
                        onClick={() =>
                          confirm("删除文档？") &&
                          act({ op: "deleteDoc", id: d.id })
                        }
                      >
                        删除文档
                      </button>
                      {s.blocks
                        .filter((c: R) => c.doc_id === d.id)
                        .map((c: R) => (
                          <Block key={c.id} c={c} act={act} />
                        ))}
                    </details>
                  ))}
                </section>
                <section>
                  <h2>检索调试台</h2>
                  <form onSubmit={form("search")}>
                    <input
                      name="q"
                      required
                      maxLength={500}
                      placeholder="HJ-600 处理能力"
                    />
                    <button className="blue">检索</button>
                  </form>
                  {hits && <Ranking hits={hits} q={lastQuery} act={act} />}
                  {hits && !hits.length && <p>没有可检索的分块</p>}
                </section>
              </>
            )}
          </>
        )}
        {!app && [3, 4, 6, 7, 8].includes(page) && (
          <section>
            <button onClick={() => go(0)}>请先在工作台创建应用 →</button>
          </section>
        )}
        {a && page === 3 && (
          <>
            <Chat app={app} history={s.history} />
            <section>
              <h2>问答设置</h2>
              <form className="stack" onSubmit={form("save")}>
                <label>
                  绑定知识库
                  <select name="kb" defaultValue={a.kb_id || ""}>
                    {bases}
                  </select>
                </label>
                <label>
                  主模型
                  <select name="model" defaultValue={a.model_id}>
                    {models}
                  </select>
                </label>
                <label>
                  失败降级
                  <select name="fallback" defaultValue={a.fallback || ""}>
                    <option value="">关闭</option>
                    {models}
                  </select>
                </label>
                <label>
                  提示词
                  <textarea name="prompt" defaultValue={a.prompt_template} />
                </label>
                <Policy a={a} />
                <button className="blue">保存设置</button>
              </form>
            </section>
          </>
        )}
        {a && page === 4 && <Flow s={s} act={act} />}
        {page === 5 && (
          <section>
            <h2>OpenAI 兼容服务</h2>
            {s.providers.map((p: R) => (
              <p key={p.id}>
                {p.name} · {p.models} · ••••••••
              </p>
            ))}
            <form className="stack" onSubmit={form("provider")}>
              {[
                "服务名称",
                "Base URL",
                "模型 ID",
                "API Key",
                "输入单价（元 / 百万 Token）",
                "输出单价（元 / 百万 Token）",
              ].map((t, i) => (
                <label key={t}>
                  {t}
                  <input
                    required
                    name={["name", "url", "model", "key", "pin", "pout"][i]}
                    type={
                      ["text", "url", "text", "password", "number", "number"][i]
                    }
                    min="0"
                    step="any"
                    placeholder={i === 1 ? "https://api.deepseek.com/v1" : ""}
                  />
                </label>
              ))}
              <button className="blue">加密保存</button>
            </form>
            <small>
              服务端需配置 PROVIDER_KEY。保存后在问答调试中选择模型。
            </small>
          </section>
        )}
        {a && page === 6 && <Evals s={s} act={act} busy={busy} />}
        {a && page === 7 && <Totals s={s} />}
        {a && page === 7 && (
          <section>
            <h2>
              调用 {s.summary.n} 次 · 失败 {s.summary.failures || 0} 次 ·{" "}
              {s.summary.tokens || 0} Tokens · 估算 ¥
              {(s.summary.cost || 0).toFixed(6)}
            </h2>
            <p>最近 100 条生成调用。未配置单价时按 0 计，向量费用另计。</p>
            {s.logs.map((x: R) => (
              <div className="item" key={x.id}>
                {new Date(x.created_at).toLocaleString()}
                <b>{x.model}</b>
                {x.status}　↑ {x.tokens_in}　↓ {x.tokens_out}　{x.latency_ms}{" "}
                ms　¥{x.cost_est.toFixed(6)}
              </div>
            ))}
          </section>
        )}
        {a && page === 8 && (
          <section>
            <h2>发布只读快照</h2>
            {s.inquiries.length > 0 && (
              <details>
                <summary>收到的询盘（最近 {s.inquiries.length} 条）</summary>
                {s.inquiries.map((x: R) => (
                  <article key={x.id}>
                    {x.contact} · {x.email} · {x.country} · {x.model}
                    <p>{x.question}</p>
                  </article>
                ))}
              </details>
            )}
            <p>
              持有链接的人可提问并消耗模型额度。快照包含当前提示词、工作流和已启用的分块。
            </p>
            <button className="blue" onClick={() => act({ op: "publish" })}>
              发布新版本
            </button>
            <p>
              报告链接单独授权，包含场景说明、转人工规则和累计费用。撤销版本会同时撤销报告。旧版本需重新发布才会生成报告。
            </p>
            {s.releases.map((x: R) => (
              <div className="item" key={x.id}>
                <b>v{x.version}</b>
                <a href={"/share/" + x.id} target="_blank">
                  打开分享页 ↗
                </a>
                {x.report_token && (
                  <a href={"/report/" + x.report_token} target="_blank">
                    交付报告 ↗
                  </a>
                )}
                <button
                  onClick={() =>
                    navigator.clipboard.writeText(
                      location.origin + "/share/" + x.id,
                    )
                  }
                >
                  复制链接
                </button>
                <button
                  onClick={() =>
                    confirm("停止此版本分享？") &&
                    act({ op: "revoke", id: x.id })
                  }
                >
                  撤销
                </button>
              </div>
            ))}
          </section>
        )}
      </main>
    </>
  );
}
