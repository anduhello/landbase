import { z } from "zod";
import { execute } from "./workflow/engine";
import { explain, type Row } from "./db";
const expected = [
  "90-180",
  "110kW",
  "38吨",
  "3层",
  "HJ-400",
  "340mm",
  "铁矿石|中细碎",
  "1500×4800",
  "单台",
  "30天|45-60",
  "30%|T/T",
  "防锈|木箱",
  "12个月",
  "三分之二",
  "500小时",
  "图纸编号",
  "24小时",
];
export function parseSet(raw: string) {
  const data = raw.trim().startsWith("[")
    ? JSON.parse(raw)
    : raw.split(/\r?\n/).flatMap((line) =>
        Array.from(line.matchAll(/(?:^|[：\s])(\d+)\s+(.+?[?？])/g), (m) => ({
          category: line.split("：")[0],
          question: m[2],
          expected: expected[+m[1] - 1] || "",
          handoff: +m[1] >= 18,
        })),
      );
  return z
    .array(
      z
        .object({
          category: z.string().default("通用"),
          question: z.string().trim().min(1).max(500),
          expected: z.string(),
          handoff: z.boolean().default(false),
        })
        .refine((x) => x.handoff || x.expected.trim()),
    )
    .min(1)
    .max(100)
    .parse(data);
}
const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s/g, "")
    .replace(/[–—~至]/g, "-")
    .replace(/×/g, "x");
export async function evaluate(app: Row, cases: Row[]) {
  const results: Row[] = [];
  for (const item of cases) {
    const c = { ...item, should: !!item.handoff } as Row;
    const t = Date.now();
    try {
      const r = await execute(app, c.question);
      const ok = c.handoff
        ? r.handoff
        : !r.handoff &&
          c.expected
            .split("|")
            .every((s: string) => clean(r.answer).includes(clean(s)));
      const relevant = r.evidence.some((h) =>
        c.expected
          .split("|")
          .every((v: string) => clean(h.text).includes(clean(v))),
      );
      results.push({
        ...c,
        ...r,
        ok,
        relevant,
        evidence: r.evidence.map((h) => h.source),
      });
    } catch (e) {
      results.push({
        ...c,
        handoff: false,
        error: explain(e),
        ok: false,
        ms: Date.now() - t,
        citations: [],
      });
    }
  }
  return { results, metrics: summarize(results) };
}
export function summarize(results: Row[]) {
  const normal = results.filter((x) => !x.should),
    manual = results.filter((x) => x.should);
  const metrics = {
    total: results.length,
    correct: results.filter((x) => x.ok).length,
    normal: normal.length,
    hits: normal.filter((x) => x.relevant).length,
    k: 3,
    reviewed: results.filter((x) => typeof x.review === "boolean").length,
    cited: normal.filter((x) => x.citations.length).length,
    manual: manual.length,
    transferred: manual.filter((x) => !x.error && x.handoff).length,
    ms: results.reduce((s, x) => s + x.ms, 0),
    cost: results.reduce((s, x) => s + (x.cost || 0), 0),
  };
  return metrics;
}
