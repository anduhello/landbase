import { auth, user } from "@/lib/auth";
import { check, one, run, explain, tx, type Row } from "@/lib/db";
import { action, getApp } from "@/lib/service";
import { execute } from "@/lib/workflow/engine";
import { nanoid } from "nanoid";
import { z } from "zod";
export const runtime = "nodejs";
const limits = new Map<string, number[]>();
function limit(key: string, max: number) {
  const now = Date.now(),
    times = (limits.get(key) || []).filter((t) => now - t < 60000);
  check(times.length < max, "请求过于频繁，请稍后重试");
  limits.set(key, [...times, now]);
}
export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    check(
      !origin || new URL(origin).host === req.headers.get("host"),
      "来源不匹配",
    );
    check(Number(req.headers.get("content-length")) < 8000000, "上传过大");
    const b: Row = await req.json();
    if (["register", "login", "logout"].includes(b.op)) {
      if (b.op !== "logout") limit("login", 40);
      await auth(b.op, b.email, b.password);
      return Response.json({});
    }
    const u = await user();
    if (b.op === "inquiry") {
      const field = z.string().trim().min(1).max(120);
      const d = z
        .object({
          token: field,
          contact: field,
          email: z.email().max(254),
          country: field,
          model: field,
          question: z.string().max(500),
        })
        .parse(b);
      const release = one("select app_id from releases where id=?", d.token);
      check(release, "分享已失效");
      limit(d.token, 20);
      run(
        "insert into inquiries values(?,?,?,?,?,?,?,?)",
        nanoid(),
        release.app_id,
        d.contact,
        d.email,
        d.country,
        d.model,
        d.question,
        Date.now(),
      );
      return Response.json({});
    }
    if (b.op === "chat") {
      const q = z.string().trim().min(1).max(500).parse(b.q);
      let app: Row;
      if (b.token) {
        const r = one("select snapshot from releases where id=?", b.token);
        check(r, "链接已失效");
        limit(b.token, 20);
        app = JSON.parse(r.snapshot);
      } else {
        check(u, "请先登录");
        app = getApp(u.id, b.app);
      }
      return new Response(
        new ReadableStream({
          async start(controller) {
            const event = (obj: Row) =>
              controller.enqueue(
                new TextEncoder().encode(
                  "data: " + JSON.stringify(obj) + "\n\n",
                ),
              );
            try {
              const r = await execute(app, q, (delta) => event({ delta }));
              const id = nanoid();
              tx(() => {
                run(
                  "insert into conversations values(?,?,?)",
                  id,
                  app.id,
                  Date.now(),
                );
                for (const role of ["user", "assistant"])
                  run(
                    "insert into messages values(?,?,?,?,?,?,?,?)",
                    nanoid(),
                    app.id,
                    id,
                    role,
                    role === "user" ? q : r.answer,
                    role === "user" ? "[]" : JSON.stringify(r.citations),
                    role === "user" ? 0 : r.input,
                    role === "user" ? 0 : r.output,
                  );
              });
              event({
                done: true,
                citations: r.citations,
                model: r.model,
                handoff: r.handoff,
              });
            } catch (e) {
              event({ error: explain(e) });
            } finally {
              controller.close();
            }
          },
        }),
        {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-store",
            "X-Accel-Buffering": "no",
          },
        },
      );
    }
    if (!u) return Response.json({ error: "请先登录" }, { status: 401 });
    return Response.json(await action(u.id, b));
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof z.ZodError
            ? "输入格式不正确，请检查问题或题集"
            : explain(e),
      },
      { status: 400 },
    );
  }
}
