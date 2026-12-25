import { test, expect } from "@playwright/test";
test("工作台空状态、真实趋势、发布状态和移动布局", async ({ page }) => {
  const api = async (data: object) => {
    const res = await page.request.post("/api", { data });
    expect(res.ok(), await res.text()).toBeTruthy();
    return res.json();
  };
  await api({
    op: "register",
    email: "workbench@example.test",
    password: "workbench-test",
  });
  await page.goto("/dashboard");
  await expect(page.locator(".blank")).toBeVisible();
  const { app, kb } = await api({ op: "demo" });
  const state = await api({ op: "state", app, kb });
  await page.reload();
  await expect(page.locator(".trend circle")).toHaveCount(1);
  const other = await api({
    op: "create",
    name: "外贸售后助手",
    brief: "查询售后流程",
  });
  await api({
    op: "saveBase",
    ...other,
    name: "售后服务手册",
    size: 512,
    overlap: 50,
    prefix: true,
  });
  await api({
    op: "upload",
    ...other,
    filename: "售后.md",
    body: "### 售后服务\n请提供设备型号及购买日期。\n### 维修登记\n请提交故障说明。",
  });
  await api({ op: "publish", ...other });
  const toggle = async (model: string) =>
    api({
      op: "toggle",
      kb,
      id: state.blocks.find((b: { source_label: string }) =>
        b.source_label.includes(model),
      ).id,
    });
  const models = ["HJ-600", "HJ-750", "HC-300", "HS-1860", "HC-200"];
  for (const model of models) await toggle(model);
  for (let i = 4; i >= 0; i--) {
    if (i < 4) await toggle(models[i + 1]);
    await api({ op: "eval", app, set: state.sets[0].id });
  }
  await page.setViewportSize({ width: 1586, height: 992 });
  await page.reload();
  await expect(page.locator(".count")).toContainText("4/6");
  await expect(page.locator(".trend circle")).toHaveCount(6);
  await expect(page.locator(".score")).toContainText("19 / 20");
  await expect(page.locator(".badge.live")).toHaveCount(1);
  await expect(page.locator(".baseRow").first()).toContainText("分块 9");
  await page.screenshot({
    path: "test-results/dashboard-v3.png",
    fullPage: true,
  });
  for (const width of [1100, 901, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (width === 390)
      await page.screenshot({
        path: "test-results/mobile-v3.png",
        fullPage: true,
      });
  }
  await page.getByText("查看全部", { exact: true }).click();
  await expect(page.getByRole("dialog").locator(".baseRow")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await toggle("HJ-600");
  const release = (await api({ op: "state", ...other })).releases[0];
  await api({ op: "revoke", ...other, id: release.id });
  await page.reload();
  await expect(page.getByText(/配置已变更/)).toBeVisible();
  await expect(page.locator(".badge.live")).toHaveCount(0);
  await page.getByText("查看报告").click();
  await expect(page.locator("tbody tr")).toHaveCount(20);
});
