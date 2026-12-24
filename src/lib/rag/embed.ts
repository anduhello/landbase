import { check } from "../db";
export function norm(q: string) {
  return q
    .toLowerCase()
    .replace(/motor power|功率/g, "电机功率")
    .replace(/screen size/g, "筛面")
    .replace(/payment terms/g, "付款")
    .replace(/多重/g, "整机重量")
    .replace(/几层筛/g, "筛分")
    .replace(/颚破/g, "颚式破碎机")
    .replace(/什么时候换/g, "更换")
    .replace(/适合/g, "适用")
    .replace(/([a-z]+)\s*-?\s*(\d+)/g, "$1-$2");
}
export function words(q: string) {
  const s = norm(q),
    list = s.match(/[a-z]+-\d+|[a-z]+|\d+|[\u4e00-\u9fff]+/g) || [];
  return list.flatMap((w) =>
    /^[\u4e00-\u9fff]/.test(w)
      ? Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2))
      : w,
  );
}
export async function embed(texts: string[]): Promise<number[][]> {
  if (!process.env.EMBED_API_KEY)
    return texts.map((t) => {
      const v = Array(512).fill(0);
      for (const w of words(t)) {
        let h = 0;
        for (const c of w) h = (h * 31 + c.charCodeAt(0)) >>> 0;
        v[h % 512] += w.includes("-") ? 3 : 1;
      }
      return v;
    });
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += 10) {
    const input = texts.slice(i, i + 10);
    const r = await fetch(process.env.EMBED_BASE_URL + "/embeddings", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.EMBED_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: process.env.EMBED_MODEL, input }),
      signal: AbortSignal.timeout(20000),
      redirect: "error",
    });
    check(r.ok, "向量服务返回 " + r.status);
    const data = (await r.json()).data.sort(
      (a: { index: number }, b: { index: number }) => a.index - b.index,
    );
    check(
      data.length === input.length &&
        data.every(
          (d: { embedding: number[] }) =>
            d.embedding?.length && d.embedding.every(Number.isFinite),
        ),
      "向量数据异常",
    );
    vectors.push(...data.map((d: { embedding: number[] }) => d.embedding));
  }
  return vectors;
}
