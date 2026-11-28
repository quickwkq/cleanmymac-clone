import { test, expect, type Page } from "@playwright/test";
// Test-only IPC fixture. Never bundled in the app and never a native filesystem test.
async function fixture(page: Page) {
  await page.addInitScript(() => {
    const host = window as any;
    host.isTauri = true;
    host.testCalls = [];
    const files = Array.from({ length: 24 }, (_, i) => ({
      id: String(i),
      root: "/test-fixture",
      path: `/test-fixture/${i % 2 ? "Logs" : "Caches"}/sample-${i}.dat`,
      name: `sample-${i}.dat`,
      size: (i === 1 ? 24 : 24 - i) * 1024 * 1024,
      modified_ms: 1700000000000 + i,
      directory: false,
      category: i % 2 ? "logs" : "cache",
    }));
    host.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
    host.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      unregisterCallback() {},
      async invoke(command: string, args: any) {
        host.testCalls.push({ command, args });
        if (command === "plugin:event|listen") return 1;
        if (command === "scan_module")
          return new Promise(
            (resolve) =>
              (host.finishScan = () =>
                resolve({
                  session: 1,
                  report: {
                    files,
                    issues: [],
                    truncated: false,
                    cancelled: false,
                  },
                  duplicates: [
                    { ids: ["0", "1"], redundant_bytes: 24 * 1024 * 1024 },
                  ],
                  similar: [],
                  duplicates_checked: true,
                  similar_checked: false,
                  space: [],
                })),
          );
        if (command === "prepare_trash")
          return {
            token: 1,
            files: files.filter((f) => args.ids.includes(f.id)),
          };
        if (command === "plugin:dialog|open") return "/test-fixture";
        if (command === "commit_trash")
          return [
            {
              path: files[0].path,
              success: true,
              message: "ok",
              timestamp_ms: Date.now(),
            },
          ];
        return [];
      },
    };
  });
}
test("scan, results and review remain operable with keyboard and explicit confirmation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await fixture(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.setViewportSize({ width: 1024, height: 674 });
  await expect(page.locator(".sidebar-foot")).toBeInViewport({ ratio: 1 });
  await expect(
    page.getByRole("button", { name: "活动记录", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.getByRole("button", { name: "扫描", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("正在仔细查看");
  await page.screenshot({
    path: "docs/screenshots/scan-fixture.png",
    animations: "disabled",
  });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "取消扫描" })).toBeFocused();
  await page.getByRole("button", { name: "取消扫描" }).click();
  await expect(page.getByRole("button", { name: "正在取消" })).toBeDisabled();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.evaluate(() => (window as any).finishScan());
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.screenshot({
    path: "docs/screenshots/results-fixture.png",
    animations: "disabled",
  });
  await page.getByRole("button", { name: /查看并选择项目/ }).click();
  await page
    .getByRole("checkbox", { name: "选择 sample-0.dat", exact: true })
    .check();
  await page.keyboard.press("Control+a");
  await expect(
    page.getByRole("checkbox", { name: "选择 sample-0.dat", exact: true }),
  ).not.toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "选择 sample-1.dat", exact: true }),
  ).toBeChecked();
  await page.getByRole("button", { name: "清除本页选择" }).click();
  await page
    .getByRole("checkbox", { name: "选择 sample-0.dat", exact: true })
    .check();
  await page
    .getByRole("button", { name: "查看 sample-0.dat 详情", exact: true })
    .click();
  await page.screenshot({
    path: "docs/screenshots/review-fixture.png",
    animations: "disabled",
  });
  await expect(page.getByRole("button", { name: /预览并清理/ })).toBeInViewport(
    { ratio: 1 },
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBe(true);
  await page.keyboard.press("Control+f");
  await expect(
    page.getByRole("textbox", { name: "搜索名称或路径" }),
  ).toBeFocused();
  await page.getByRole("textbox", { name: "搜索名称或路径" }).fill("sample-20");
  await expect(page.getByText("另有 1 项选择不在当前页。")).toBeVisible();
  await page.getByRole("button", { name: "清除文件搜索" }).click();
  await page.getByRole("button", { name: /预览并清理/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        (window as any).testCalls.filter(
          (c: any) => c.command === "commit_trash",
        ).length,
    ),
  ).toBe(0);
  await page.keyboard.press("Control+f");
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.contains(document.activeElement)),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 920, height: 640 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBe(true);
  await expect(page.getByRole("button", { name: /预览并清理/ })).toBeInViewport(
    { ratio: 1 },
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "docs/screenshots/review-small-fixture.png",
    animations: "disabled",
  });
  expect(errors).toEqual([]);
});
test("module artwork, tool search and favorites survive navigation", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const [name, id] of [
    ["空间清理", "cleanup"],
    ["应用管理", "applications"],
    ["文件整理", "clutter"],
    ["空间透镜", "space"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator(`.art-${id}`)).toBeVisible();
    await page.screenshot({
      path: `docs/screenshots/${id}.png`,
      animations: "disabled",
    });
  }
  await page.getByRole("button", { name: "我的工具", exact: true }).click();
  await page.getByRole("textbox", { name: "搜索工具" }).fill("重复文件");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("button", { name: "收藏重复文件", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "我的工具", exact: true }).click();
  await page.getByRole("button", { name: "已收藏 · 1" }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "重复文件", exact: true }),
  ).toBeVisible();
});
