import { test, expect } from "@playwright/test";
test("自建应用、文件上传、重建索引与重新登录", async ({ page }) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const email = "author@example.test",
    password = "demo-author-test";
  expect(
    (await page.request.post("/api", { data: { op: "state" } })).status(),
  ).toBe(401);
  expect(
    (
      await page.request.post("/api", {
        data: { op: "register", email, password },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/dashboard");
  await click("需求调研");
  await click("创建应用草稿");
  await expect(page.getByLabel("提问", { exact: true })).toBeVisible();
  await click("知识库");
  await page
    .locator("input[type=file]")
    .setInputFiles("fixtures/重工设备知识库-合并版v2.md");
  await expect(page.locator("summary")).toContainText("ready");
  await expect(page.getByText("文档与分块 · 9")).toBeVisible();
  await page.locator("input[name=size]").fill("80");
  await page.locator("input[name=overlap]").fill("16");
  page.once("dialog", (d) => d.accept());
  await click("保存并重建");
  await expect(page.getByText("文档与分块 · 9", { exact: true })).toHaveCount(
    0,
  );
  await click("评测中心");
  await page
    .locator("input[type=file]")
    .setInputFiles("fixtures/04-评测问题集.md");
  await click("运行评测");
  await expect(page.locator("tbody tr")).toHaveCount(20);
  console.log("80/16", await page.locator(".metrics strong").allTextContents());
  await click("退出");
  await page.getByLabel("邮箱").fill(email);
  await page.getByLabel("密码").fill("invalid-password");
  await click("登录");
  await expect(page.locator("main [role=alert]")).toContainText(
    "邮箱或密码错误",
  );
  await page.getByLabel("密码").fill(password);
  await click("登录");
  await expect(page.locator(".item").first()).toContainText("外贸询盘助手");
});
