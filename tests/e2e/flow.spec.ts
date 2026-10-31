import { test, expect } from "@playwright/test";

test("目录、报名、刷新、进度和管理汇总", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "课程目录", exact: true })).toBeVisible();
  await expect(page.locator(".course")).toHaveCount(15);
  const first = page.locator(".course").first();
  await expect(first.locator(".description").first()).toContainText("确认数据范围");
  await expect(page.locator("main")).not.toContainText("课程简介待讲师补充核准");
  await first.getByRole("button", { name: "展开课程目录" }).click();
  await expect(first.getByRole("heading", { level: 4 })).toHaveCount(5);
  await first.getByRole("button", { name: "收起课程目录" }).click();
  const card = page.locator(".course").filter({ has: page.getByRole("heading", { name: "Excel: 避免常见问题", exact: true }) });
  await card.getByRole("button", { name: "报名课程", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("报名成功");
  await page.getByRole("button", { name: "查看我的学习", exact: true }).click();
  await expect(page.locator(".learning-row")).toHaveCount(4);
  await page.reload();
  await page.getByRole("button", { name: "我的学习", exact: true }).click();
  await expect(page.locator(".learning-row")).toHaveCount(4);
  await page.getByRole("button", { name: "管理汇总", exact: true }).click();
  await expect(page.getByTestId("enrolled-total")).toHaveText("7");
  await expect(page.getByTestId("completed-total")).toHaveText("3");
  await expect(page.getByTestId("completion-rate")).toHaveText("42.9%");
  await expect(page.getByRole("cell", { name: "暂无数据", exact: true }).first()).toBeVisible();
});
