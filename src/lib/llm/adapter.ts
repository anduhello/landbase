import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { check, one, run, type Row } from "../db";
import { nanoid } from "nanoid";
function secret() {
  const key = Buffer.from(process.env.PROVIDER_KEY || "", "hex");
  check(key.length === 32, "请先配置 32 字节十六进制 PROVIDER_KEY");
  return key;
}
export function seal(value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", secret(), iv);
  return Buffer.concat([
    iv,
    cipher.update(value),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function open(value: string) {
  const b = Buffer.from(value, "base64"),
    d = createDecipheriv("aes-256-gcm", secret(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString();
}
export function allowed(base: string) {
  const u = new URL(base);
  check(
    u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      (
        process.env.PROVIDER_HOSTS ||
        "api.deepseek.com,api.openai.com,dashscope.aliyuncs.com"
      )
        .split(",")
        .includes(u.host),
    "请使用允许的 HTTPS 服务地址",
  );
}
export async function stream(
  base: string,
  key: string,
  model: string,
  prompt: string,
  send: (s: string) => void,
  params: Record<string, number> = {},
) {
  const r = await fetch(base + "/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
    },
    signal: AbortSignal.timeout(30000),
    redirect: "error",
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: Math.min(8000, Math.max(1, params.max_tokens || 800)),
      ...(params.temperature !== undefined
        ? { temperature: params.temperature }
        : {}),
      ...(params.top_p !== undefined ? { top_p: params.top_p } : {}),
    }),
  });
  check(r.ok && r.body, "模型服务返回 " + r.status);
  let buffer = "",
    answer = "",
    usage,
    done = false;
  for await (const part of r.body.pipeThrough(new TextDecoderStream()) as any) {
    buffer += part;
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const s = line.slice(5).trim();
      if (s === "[DONE]") {
        done = true;
        break;
      }
      const event = JSON.parse(s);
      usage = event.usage || usage;
      const delta = event.choices?.[0]?.delta?.content;
      if (delta) {
        answer += delta;
        send(delta);
      }
    }
    if (done) break;
  }
  check(answer && done, "流式响应中断或为空");
  return {
    answer,
    input: usage?.prompt_tokens ?? Math.ceil(prompt.length / 2),
    output: usage?.completion_tokens ?? Math.ceil(answer.length / 2),
  };
}
export async function generate(
  app: Row,
  q: string,
  hits: Row[],
  send: (s: string) => void,
) {
  const rules = app.policies ? JSON.parse(app.policies) : {};
  const prompt = [
    rules.grounded ? "仅依据资料回答。" : "",
    rules.cite ? "必须用 [1] 等序号引用资料。" : "",
    rules.transfer ? "证据不足时明确转人工，不附引用。" : "",
    app.prompt_template,
  ]
    .join("\n")
    .replace(/\{context\}|\{question\}/g, (k: string) =>
      k === "{context}"
        ? hits
            .map(
              (h, i) =>
                "[" + (i + 1) + "] " + h.source_label + "\n" + h.content,
            )
            .join("\n")
        : q,
    );
  for (const id of [...new Set([app.model_id, app.fallback].filter(Boolean))]) {
    const start = Date.now();
    let model = id,
      input = 0,
      output = 0,
      cost = 0,
      status = "failed",
      sent = false;
    try {
      if (id === "local") {
        check(
          hits.length,
          "本地摘录模式需要知识库资料，请先上传文档或配置模型",
        );
        const answer =
          hits[0].content.replace(/^.*?｜/, "").replace(/^#+\s*/, "") + " [1]";
        send(answer);
        status = "ok";
        return { answer, input, output, cost, model };
      }
      const p =
        id === "env"
          ? {
              base_url: process.env.LLM_BASE_URL,
              models: process.env.LLM_MODEL,
            }
          : one(
              "select * from model_providers where id=? and user_id=?",
              id,
              app.user_id,
            );
      check(p?.base_url, "模型未配置");
      model = p.models;
      const key = id === "env" ? process.env.LLM_API_KEY : open(p.api_key_enc);
      check(key, "未配置 LLM_API_KEY");
      const result = await stream(
        p.base_url,
        key,
        model,
        prompt,
        (d) => {
          sent = true;
          send(d);
        },
        rules.modelParams || {},
      );
      input = result.input;
      output = result.output;
      cost =
        (input * Number(p.price_in ?? process.env.PRICE_IN ?? 0) +
          output * Number(p.price_out ?? process.env.PRICE_OUT ?? 0)) /
        1e6;
      status = "ok";
      return { ...result, cost, model };
    } catch (e) {
      if (
        sent ||
        id === app.fallback ||
        !app.fallback ||
        app.model_id === app.fallback
      )
        throw e instanceof Error && e.message.startsWith("提示：")
          ? e
          : Error("提示：模型超时或响应异常，请检查连接");
    } finally {
      run(
        "insert into usage_logs values(?,?,?,?,?,?,?,?,?,?)",
        nanoid(),
        app.user_id,
        app.id,
        model,
        input,
        output,
        cost,
        status,
        Date.now() - start,
        Date.now(),
      );
    }
  }
  throw Error("提示：无可用模型");
}
