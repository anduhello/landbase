import { test, expect } from "@playwright/test";
test("录制本地演示", async ({ browser, baseURL }) => {
  test.skip(!process.env.RECORD_DEMO);
  test.setTimeout(110000);
  const size = { width: 1440, height: 900 };
  const ctx = await browser.newContext({
    baseURL,
    viewport: size,
    recordVideo: { dir: "test-results/demo", size },
  });
  await ctx.request.post("/api", {
    data: {
      op: "register",
      email: "demo@example.test",
      password: "only-a-test",
    },
  });
  const page = await ctx.newPage();
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const see = (ms = 5000) => page.waitForTimeout(ms);
  await page.goto("/dashboard");
  await see(3000);
  await click("导入华工重机示例并评测");
  await expect(page.locator("tbody tr")).toHaveCount(20);
  await see(4500);
  await click("知识库");
  await see(3000);
  await page.locator("summary").first().click();
  await see();
  await page.locator("summary").first().click();
  await page
    .locator("input[name=q]")
    .pressSequentially("HJ-600 处理能力", { delay: 110 });
  await click("检索");
  await page.locator("article:visible").first().scrollIntoViewIfNeeded();
  await see();
  await click("问答调试");
  for (const q of ["HJ-750 功率是多少？", "你们董事长是谁？"]) {
    await page
      .getByLabel("提问", { exact: true })
      .pressSequentially(q, { delay: 100 });
    await click("发送");
    await see(4200);
  }
  await click("工作流");
  await click("运行");
  await expect(page.locator(".tracePanel")).toContainText("条件分支 · 命中");
  await see();
  await click("评测中心");
  await click("运行评测");
  await expect(page.getByLabel("对比版本")).toBeVisible();
  await see(4000);
  await page.locator("tbody tr").first().click();
  await see(4500);
  await click("关闭");
  await click("用量计费");
  await see(3000);
  await click("发布交付");
  await click("发布新版本");
  await see(2000);
  const href = await page.getByText("交付报告 ↗").getAttribute("href");
  await page.goto(href!);
  await see(4200);
  await ctx.close();
  await page.video()!.saveAs("data/demo-v2.webm");
});
