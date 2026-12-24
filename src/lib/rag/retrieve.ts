import { rows, check } from "../db";
import { norm, words, embed } from "./embed";
export function cosine(a: number[], b: number[]) {
  check(a.length === b.length, "向量维度变化，请重建索引");
  const dot = (x: number[], y: number[]) =>
    x.reduce((s, v, i) => s + v * y[i], 0);
  return dot(a, b) / (Math.sqrt(dot(a, a) * dot(b, b)) || 1);
}
export async function retrieve(
  kb: string,
  q: string,
  frozen?: any[],
  limit = 5,
) {
  const n = norm(q),
    models: string[] = n.match(/[a-z]+-\d+/g) || [],
    tokens = [...new Set(words(q))].filter(
      (t) =>
        ![
          "多少",
          "多久",
          "什么",
          "怎么",
          "你们",
          "the",
          "is",
          "of",
          "do",
          "you",
        ].includes(t),
    );
  const terms =
    n
      .match(/[a-z]+-\d+|[a-z]{3,}|[\u4e00-\u9fff]{3,}/g)
      ?.flatMap((w) =>
        /^[a-z]/.test(w)
          ? w
          : Array.from({ length: w.length - 2 }, (_, i) => w.slice(i, i + 3)),
      ) || [];
  const scores = new Map<string, number>();
  if (!frozen && terms.length)
    for (const x of rows(
      "select c.id,-bm25(chunks_fts) score from chunks_fts join chunks c on c.rowid=chunks_fts.rowid where chunks_fts match ? and c.kb_id=? and enabled=1",
      terms
        .slice(0, 48)
        .map((t) => '"' + t + '"')
        .join(" OR "),
      kb,
    ))
      scores.set(x.id, x.score);
  const data =
    frozen || rows("select * from chunks where kb_id=? and enabled=1", kb);
  if (!data.length) return [];
  const [query] = await embed([q]);
  const list = data.map(({ id, content, source_label, embedding }) => {
    const s = content.toLowerCase(),
      exact =
        models.length > 0 &&
        models.some((m) => new RegExp(m + "(?![0-9])").test(s));
    const count = tokens.filter(
      (t) => !models.includes(t) && s.includes(t),
    ).length;
    const lexical = frozen
      ? terms.filter((t) => s.includes(t)).length
      : scores.get(id) || 0;
    const vector = Math.max(0, cosine(query, JSON.parse(embedding)));
    const eligible =
      (!models.length || exact) &&
      (count > 0 ||
        (exact && tokens.length === models.length) ||
        (!!process.env.EMBED_API_KEY && vector >= 0.7));
    return {
      id,
      content,
      source_label,
      vector,
      lexical,
      eligible,
      count,
      exact,
    };
  });
  const top = Math.max(...list.map((x) => x.lexical), 1e-12),
    max = Math.max(...list.map((x) => x.vector), 1e-12);
  const blended = list
    .map((x) => ({
      ...x,
      blend: (0.45 * x.vector) / max + (0.25 * x.lexical) / top,
    }))
    .sort((a, b) => b.blend - a.blend);
  return blended
    .map((x, i) => ({
      ...x,
      before: i + 1,
      score:
        x.blend +
        (x.exact ? 2 : 0) +
        (0.3 * x.count) / Math.max(tokens.length, 1),
      reason:
        models.length && !x.exact
          ? "型号不符"
          : !x.eligible
            ? "证据不足"
            : (x.exact ? "匹配型号 +2 · " : "") + "命中 " + x.count + " 个词项",
    }))
    .sort(
      (a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score,
    )
    .slice(0, limit)
    .map((x, i) => ({ ...x, rank: i + 1, selected: x.eligible && i < 3 }));
}
