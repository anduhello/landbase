import { test, expect } from "@playwright/test";
test("实施进度、重连、轨迹、人工判定和快照交付", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const api = async (data: object) => {
    const res = await page.request.post("/api", { data });
    expect(res.ok()).toBeTruthy();
    return res.json();
  };
  await api({
    op: "register",
    email: "delivery@example.test",
    password: "temporary-testing",
  });
  const { app, kb } = await api({ op: "demo" });
  const state = () => api({ op: "state", app, kb });
  await page.goto("/dashboard");
  await expect(page.locator(".steps button")).toHaveCount(6);
  await page.screenshot({ path: "test-results/dashboard-v2.png" });
  await click("工作流");
  const node = (id: number) =>
    page.locator('.react-flow__node[data-id="' + id + '"]');
  await expect(node(1)).toBeVisible();
  const drag = async (from: any, dx: number, dy: number) => {
    const box = await from.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 20 });
    await page.mouse.up();
  };
  await drag(node(1), -65, 5);
  const edge = page
    .locator(
      '.react-flow__edge[data-testid="rf__edge-23"],.react-flow__edge[data-id="23"]',
    )
    .first();
  await expect(edge).toBeAttached();
  await expect(edge.locator("text").first()).toBeVisible();
  expect(
    await edge.evaluate(
      (el) => el.closest("svg")!.getBoundingClientRect().width,
    ),
  ).toBeGreaterThan(0);
  await edge.locator("text").first().click({ force: true });
  if (!(await edge.evaluate((e) => e.classList.contains("selected")))) {
    await edge.focus();
    await page.keyboard.press("Enter");
  }
  await page.keyboard.press("Delete");
  await expect(page.locator(".react-flow__edge")).toHaveCount(5);
  const source = node(2).locator('[data-handleid="hit"]'),
    target = node(3).locator(".target");
  await source.dragTo(target, { steps: 20 });
  await expect(page.locator(".react-flow__edge")).toHaveCount(6);
  await click("保存工作流");
  await expect(page.getByText("草稿 v2")).toBeVisible();
  const a = (await state()).a;
  expect(a.graph.nodes[1].position.x).toBeLessThan(-10);
  expect(
    a.graph.edges.some(
      (e: any) =>
        e.sourceHandle === "hit" && e.target === "3" && e.label === "命中",
    ),
  ).toBe(true);
  await page.reload();
  await expect(page.locator(".react-flow__edge")).toHaveCount(6);
  expect((await node(1).boundingBox())!.x).toBeLessThan(
    (await node(0).boundingBox())!.x - 15,
  );
  await click("运行");
  await expect(page.locator(".tracePanel")).toContainText("条件分支 · 命中");
  await page.screenshot({ path: "test-results/workflow-v2.png" });
  await page.getByLabel("试跑问题").fill("你们董事长是谁？");
  await click("运行");
  await expect(page.locator(".tracePanel")).toContainText("条件分支 · 未命中");
  await click("知识库");
  await page.locator("input[name=q]").fill("HJ-600 处理能力");
  await click("检索");
  await expect(
    page.locator("article").filter({ hasText: "HJ-400" }),
  ).toContainText("型号不符");
  await page.getByRole("button", { name: "禁用并重查" }).first().click();
  await expect(
    page.locator("article").filter({ hasText: "HJ-600" }),
  ).toHaveCount(0);
  await click("评测中心");
  await click("运行评测");
  await expect(page.getByText(/只看差异/)).toBeVisible();
  await expect(page.locator("tr.changed")).toHaveCount(1);
  await page.screenshot({ path: "test-results/compare-v2.png" });
  await page.locator("tr.changed").click();
  await click("标为错误");
  await expect(page.locator("tbody")).toContainText("已复核");
  await click("发布交付");
  await click("发布新版本");
  const link = page.getByText("交付报告 ↗");
  await expect(link).toBeVisible();
  const url = new URL((await link.getAttribute("href"))!, page.url()).href;
  const guest = await browser.newPage();
  await guest.goto(url);
  await expect(guest.locator("main")).toContainText("19/20");
  await expect(guest.locator("main")).toContainText("16/17");
  const u = (await state()).summary;
  await expect(guest.locator("main")).toContainText(
    "累计生成尝试 " + u.n + " 次",
  );
  const download = guest.waitForEvent("download");
  await guest.getByText("导出 Markdown").click();
  expect((await download).suggestedFilename()).toContain(".md");
  await guest.pdf({
    path: "test-results/sample-report.pdf",
    format: "A4",
    margin: { top: "12mm", bottom: "12mm", left: "15mm", right: "15mm" },
  });
  await guest.screenshot({ path: "test-results/delivery-v2.png", fullPage: true });
  const reportBefore = await guest.locator("main").innerText();
  const last = (await state()).reports[0];
  await api({
    op: "review",
    app,
    id: last.id,
    caseId: last.results[0].id,
    verdict: true,
  });
  expect((await state()).reports[0].metrics.correct).toBe(20);
  await guest.reload();
  expect(await guest.locator("main").innerText()).toBe(reportBefore);
  page.once("dialog", (d) => d.accept());
  await click("撤销");
  await expect(link).toHaveCount(0);
  expect((await guest.reload())?.status()).toBe(404);
  await guest.close();
  expect(errors).toEqual([]);
});
