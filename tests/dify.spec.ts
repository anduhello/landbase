import { test, expect } from "@playwright/test";

test("工作台上传 Dify DSL 并查看导入报告", async ({ page }) => {
  const res = await page.request.post("/api", {
    data: {
      op: "register",
      email: "dify-import@example.test",
      password: "password-123",
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "导入 Dify DSL" }).click();
  await page
    .locator('input[type="file"][accept=".yml,.yaml"]')
    .setInputFiles("fixtures/dify/重工RAG客服.dify.yml");
  await expect(page.locator("textarea")).toHaveValue(/advanced-chat/);
  await page.getByRole("button", { name: "解析并导入" }).click();
  await expect(
    page.getByRole("heading", { name: "Dify DSL 导入报告" }),
  ).toBeVisible();
  await expect(page.getByText(/top_k=4/)).toBeVisible();
  await expect(page.getByText(/不含知识库文档/)).toBeVisible();
  await page.getByRole("button", { name: "去知识库上传文档" }).click();
  await expect(page.getByText("上传文档")).toBeVisible();
  await expect(page.getByText(/待上传/)).toBeVisible();
});
