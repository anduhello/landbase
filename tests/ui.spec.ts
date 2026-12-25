import { test, expect } from "@playwright/test";
test("注册到发布与撤销", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/login/);
  await click("没有账号？创建账号");
  await page.getByLabel("邮箱").fill("qa@example.test");
  await page.getByLabel("密码").fill("demo-test-2026");
  await click("注册并登录");
  await page.waitForURL("**/dashboard");
  await page.reload();
  await click("导入华工重机示例并评测");
  await expect(page.locator("tbody tr")).toHaveCount(20);
  await click("运行评测");
  await expect(page.getByLabel("对比版本")).toBeVisible();
  await page.screenshot({ path: "test-results/evals.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/mobile.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1488, height: 1058 });
  await page.getByPlaceholder("搜索题目关键词").fill("HJ-600");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.locator("tbody tr").click();
  await expect(page.locator(".overlay")).toContainText("90-180");
  await click("关闭");
  await click("知识库");
  await page.locator("input[name=q]").fill("HJ-600 处理能力");
  await click("检索");
  await expect(page.locator("article").first()).toContainText("90-180");
  await click("问答调试");
  await page.getByLabel("提问", { exact: true }).fill("HJ-750 功率");
  await click("发送");
  await expect(page.locator(".assistant").first()).toContainText("110kW");
  await page.reload();
  await expect(page.locator(".assistant").first()).toContainText("110kW");
  await click("工作流");
  await expect(page.locator(".react-flow__node")).toHaveCount(6);
  await click("保存工作流");
  await expect(page.getByText("草稿 v2")).toBeVisible();
  await click("发布交付");
  await click("发布新版本");
  const href = await page.getByText("打开分享页 ↗").getAttribute("href");
  const guest = await browser.newPage();
  await guest.goto(new URL(href!, page.url()).href);
  await guest.getByLabel("提问", { exact: true }).fill("你们董事长是谁？");
  await guest.getByText("发送").click();
  await expect(guest.locator(".assistant")).toContainText("转人工");
  for (const [name, v] of Object.entries({
    contact: "QA",
    email: "qa@example.test",
    country: "Test",
    model: "HJ-600",
  }))
    await guest.locator("input[name=" + name + "]").fill(v);
  await guest.getByText("提交询盘").click();
  await expect(guest.getByText("询盘已提交")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/收到的询盘/)).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await click("撤销");
  await expect(page.getByText("打开分享页 ↗")).toHaveCount(0);
  expect((await guest.reload())?.status()).toBe(404);
  await guest.close();
  await click("退出");
  await page.waitForURL("**/login");
  expect(errors).toEqual([]);
});
