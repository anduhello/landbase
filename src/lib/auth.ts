import { cookies } from "next/headers";
import { randomBytes, createHash } from "node:crypto";
import { hash, compare } from "bcryptjs";
import { one, run, check } from "./db";
import { z } from "zod";
import { nanoid } from "nanoid";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
async function current() {
  return digest((await cookies()).get("land")?.value || "");
}
export async function user() {
  return one(
    "select u.id,u.email from users u join sessions s on u.id=s.user_id where s.id=? and s.expires>?",
    await current(),
    Date.now(),
  );
}
export async function auth(action: string, email: string, password: string) {
  const jar = await cookies();
  if (action === "logout") {
    run("delete from sessions where id=?", await current());
    jar.delete("land");
    return;
  }
  check(
    z.email().safeParse(email).success &&
      typeof password === "string" &&
      password.length >= 8 &&
      Buffer.byteLength(password) <= 72,
    "请输入有效邮箱和至少 8 位密码（最多 72 字节）",
  );
  email = email.toLowerCase();
  if (action === "register") {
    check(!process.env.DISABLE_SIGNUP, "注册已关闭");
    check(
      run(
        "insert or ignore into users values(?,?,?,?)",
        nanoid(),
        email,
        await hash(password, 10),
        Date.now(),
      ).changes,
      "该邮箱已注册",
    );
  }
  const account = one("select * from users where email=?", email);
  check(
    account && (await compare(password, account.password_hash)),
    "邮箱或密码错误",
  );
  const token = randomBytes(32).toString("hex");
  run("delete from sessions where expires<=?", Date.now());
  run(
    "insert into sessions values(?,?,?)",
    digest(token),
    account.id,
    Date.now() + 604800000,
  );
  jar.set("land", token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "1",
    sameSite: "lax",
    maxAge: 604800,
    path: "/",
  });
}
