"use client";
import { Download, Printer } from "lucide-react";
function ratio(a: number, b: number) {
  return b
    ? a + "/" + b + "（" + ((100 * a) / b).toFixed(1) + "%）"
    : "无适用题目";
}
const date = (t: number) =>
  new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC";
export default function Delivery({ data: d }: { data: Record<string, any> }) {
  const u = d.usage,
    e = d.evaluation,
    m = e?.metrics;
  const sections = [
    [
      "应用说明",
      d.description,
      "发布版本 v" + d.version + " · " + date(d.date),
      "知识库共 " +
        d.documents +
        " 份已就绪文档，" +
        d.blocks +
        " 个启用分块。",
      "生成方式 " +
        (d.model === "local" ? "本地摘录" : d.model) +
        " · 提示词版本 " +
        d.promptVersion,
    ],
    [
      "最近一次评测",
      ...(!e
        ? ["尚未评测，本次交付没有验收成绩。"]
        : [
            e.matches
              ? "评测配置与发布版本一致"
              : "注意：最近评测配置与发布版本不同或无法核实，以下仅供回顾。",
            e.name + " · " + date(e.date) + " · " + e.model,
            "判定通过 " +
              ratio(m.correct, m.total) +
              "，其中人工标注 " +
              (m.reviewed || 0) +
              " 题。",
            (m.k ? "Hit@3 " : "旧版候选覆盖 ") +
              ratio(m.hits, m.normal) +
              " · 引用 " +
              ratio(m.cited, m.normal) +
              " · 资料外转人工 " +
              ratio(m.transferred, m.manual),
            "平均耗时 " +
              (m.ms / m.total).toFixed(2) +
              " ms · 单题估算 ¥" +
              (m.cost / m.total).toFixed(6),
          ]),
    ],
    [
      "用量与费用",
      "截至发布时累计生成尝试 " +
        u.n +
        " 次，失败 " +
        u.failures +
        " 次，共 " +
        u.tokens +
        " Tokens，估算 ¥" +
        u.cost.toFixed(6) +
        "。",
      "已含评测调用。未配置单价时按零估算，向量服务另计，实际以服务商账单为准。",
    ],
    [
      "使用与转人工",
      "打开随附的分享链接，输入型号与具体问题，核对回答下方的来源。",
      d.rule,
    ],
    [
      "适用范围",
      "华工重机示例为虚构资料。单机演示，单库最多一万块。命中按前三块是否包含预期要点计算，引用率只统计有效来源序号。本地摘录不代表生成质量。",
    ],
  ];
  function download() {
    const clean = (x: string) =>
      x.replace(/[\\`*_{}[\]<>#!|]/g, "\\$&").replace(/[\r\n]+/g, " ");
    const body =
      "# " +
      clean(d.title) +
      " · 交付报告\n\n" +
      sections
        .map(
          ([h, ...lines]) =>
            "## " + h + "\n\n" + lines.map((x) => "- " + clean(x)).join("\n"),
        )
        .join("\n\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([body], { type: "text/markdown;charset=utf-8" }),
    );
    link.download = "交付报告-v" + d.version + ".md";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <main className="public report">
      <div className="row">
        <h1>{d.title} · 交付报告</h1>
        <button onClick={download}>
          <Download />
          导出 Markdown
        </button>
        <button className="blue" onClick={() => window.print()}>
          <Printer />
          打印 / 存为 PDF
        </button>
      </div>
      {sections.map(([title, ...lines]) => (
        <section key={title}>
          <h2>{title}</h2>
          {lines.map((x, i) => (
            <p key={i}>{x}</p>
          ))}
        </section>
      ))}
    </main>
  );
}
