import { test, expect, chromium } from "@playwright/test";
import path from "node:path";

test("installed extension confirms closing, retains a duplicate and protects pinned tabs", async () => {
  const extension = path.resolve("browser-extension");
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  try {
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const extensionID = new URL(worker.url()).host;
    for (let i = 0; i < 2; i++) {
      const tab = await context.newPage();
      await tab.goto("http://127.0.0.1:1420/");
    }
    const pinned = await worker.evaluate(async () => {
      const api = (globalThis as any).chrome;
      return api.tabs.create({
        url: "http://127.0.0.1:1420/#pinned",
        pinned: true,
        active: false,
      });
    });
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionID}/popup.html`);
    await expect(popup.locator("#tabs input:disabled")).not.toHaveCount(0);
    await popup.getByRole("button", { name: "重复", exact: true }).click();
    const checkboxes = popup.locator("#tabs input[type=checkbox]");
    await expect(checkboxes).toHaveCount(2);
    await checkboxes.nth(0).check();
    await checkboxes.nth(1).check();
    const countDuplicates = () =>
      worker.evaluate(
        async () =>
          (await (globalThis as any).chrome.tabs.query({})).filter(
            (tab: any) => tab.url === "http://127.0.0.1:1420/",
          ).length,
      );
    popup.once("dialog", (dialog) => dialog.dismiss());
    await popup.getByRole("button", { name: "关闭选中标签" }).click();
    expect(await countDuplicates()).toBe(2);
    popup.once("dialog", (dialog) => dialog.accept());
    await popup.getByRole("button", { name: "关闭选中标签" }).click();
    await expect(popup.getByRole("status")).toContainText("已关闭 1 个标签");
    expect(await countDuplicates()).toBe(1);
    const stillPinned = await worker.evaluate(
      async (id) => (globalThis as any).chrome.tabs.get(id),
      pinned.id,
    );
    expect(stillPinned.pinned).toBe(true);
    await expect(checkboxes).toHaveCount(0);
  } finally {
    await context.close();
  }
});
