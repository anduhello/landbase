"use client";
import { useState } from "react";
import Markdown from "react-markdown";
import { Send } from "lucide-react";
export function Chat({
  token,
  app,
  history = [],
}: {
  token?: string;
  app?: string;
  history?: any[];
}) {
  const [messages, set] = useState<any[]>(history),
    [q, ask] = useState(""),
    [busy, wait] = useState(false);
  const [lead, collect] = useState(""),
    [notice, notify] = useState("");
  async function submit() {
    if (!q.trim() || busy) return;
    collect("");
    notify("");
    wait(true);
    ask("");
    const past = [...messages, { role: "user", content: q }],
      msg = { role: "assistant", content: "", citations: "[]", model: "" };
    set([...past, msg]);
    try {
      const res = await fetch("/api", {
        method: "POST",
        body: JSON.stringify({ op: "chat", token, app, q }),
      });
      if (!res.ok) throw Error((await res.json()).error);
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        buffer += part.value;
        const events = buffer.split("\n\n");
        buffer = events.pop()!;
        for (const e of events) {
          const d = JSON.parse(e.slice(6));
          if (d.error) throw Error(d.error);
          if (d.delta) msg.content += d.delta;
          if (d.done) {
            msg.citations = JSON.stringify(d.citations);
            msg.model = d.model;
            if (token && d.handoff) collect(q);
          }
          set([...past, { ...msg }]);
        }
      }
    } catch (e) {
      msg.content += "\n" + (e instanceof Error ? e.message : "连接失败");
      set([...past, msg]);
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <h2>{token ? "在线咨询" : "问答调试"}</h2>
      <div className="talk">
        {!messages.length && (
          <p>
            输入问题，查看回答与引用来源。
            {token && " 提问将被记录，请勿提供敏感信息。"}
          </p>
        )}
        {[...messages].reverse().map((m, i) => (
          <article key={i} className={m.role}>
            <Markdown skipHtml components={{ img: () => null }}>
              {m.content || "正在检索…"}
            </Markdown>
            <small>
              {[m.model, ...JSON.parse(m.citations || "[]")]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </article>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          aria-label="提问"
          value={q}
          maxLength={500}
          onChange={(e) => ask(e.target.value)}
          placeholder="HJ-600 处理能力是多少？"
        />
        <button className="blue" disabled={busy}>
          <Send />
          发送
        </button>
      </form>
      {lead && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const response = await fetch("/api", {
                method: "POST",
                body: JSON.stringify({
                  op: "inquiry",
                  token,
                  question: lead,
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                }),
              });
              if (response.ok) {
                collect("");
                notify("询盘已提交");
              } else notify((await response.json()).error);
            } catch {
              notify("提交失败，请重试");
            }
          }}
        >
          <p>提交后，应用所有者可查看以下联系信息。</p>
          {["姓名", "邮箱", "国家", "需求型号"].map((label, i) => (
            <input
              key={label}
              name={["contact", "email", "country", "model"][i]}
              type={i === 1 ? "email" : "text"}
              placeholder={label}
              required
              maxLength={120}
            />
          ))}
          <button>提交询盘</button>
        </form>
      )}
      {notice && <p>{notice}</p>}
    </section>
  );
}
