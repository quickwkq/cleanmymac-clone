import { test, expect } from "@playwright/test";
test("desktop preview is honest, navigable, and has no overflow", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "智能检查", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "扫描", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("浏览器界面预览");
  await page.getByRole("button", { name: "关闭提示" }).click();
  await page.screenshot({
    animations: "disabled",
    path: "docs/screenshots/smart-care.png",
  });
  for (const name of [
    "空间清理",
    "安全保护",
    "性能维护",
    "应用管理",
    "文件整理",
    "空间透镜",
    "云端清理",
    "我的工具",
    "活动记录",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "我的工具", exact: true }).click();
  await page.screenshot({
    animations: "disabled",
    path: "docs/screenshots/tools.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "查看功能进度" }).click();
  await expect(page.getByRole("dialog")).toContainText("功能实现进度");
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("narrow preview remains readable", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "扫描", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("small Mac usable area keeps the full scan button above the fold", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "扫描", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  const scan = await page
    .getByRole("button", { name: "扫描", exact: true })
    .boundingBox();
  expect(scan!.y + scan!.height).toBeLessThanOrEqual(640);
  await page.screenshot({
    animations: "disabled",
    path: "docs/screenshots/small-display.png",
  });
});

test("scan button stays centered through hover and press", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "扫描", exact: true });
  await page.locator(".page-body").evaluate(async (element) => {
    await Promise.all(
      element.getAnimations().map((animation) => animation.finished),
    );
  });
  const initial = await button.boundingBox();
  await button.hover();
  const hover = await button.boundingBox();
  expect(hover!.x).toBeCloseTo(initial!.x, 1);
  expect(hover!.y).toBeCloseTo(initial!.y, 1);
  await page.mouse.down();
  const pressed = await button.boundingBox();
  expect(pressed!.x).toBeCloseTo(initial!.x, 1);
  expect(pressed!.y).toBeCloseTo(initial!.y, 1);
  await page.mouse.up();
});
