import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { call, filterFiles, type ScanResult } from "./bridge";
vi.mock("./bridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./bridge")>()),
  native: true,
  call: vi.fn(),
  chooseFolder: vi.fn().mockResolvedValue("/Users/test/Downloads"),
}));
const result: ScanResult = {
  session: 7,
  report: {
    files: [
      {
        id: "/Users/test/Downloads/a.txt",
        path: "/Users/test/Downloads/a.txt",
        root: "/Users/test/Downloads",
        name: "a.txt",
        size: 10,
        modified_ms: Date.now(),
        directory: false,
        category: "files",
      },
    ],
    issues: [],
    truncated: false,
    cancelled: false,
  },
  duplicates: [],
  similar: [],
  duplicates_checked: false,
  similar_checked: false,
  space: [],
};
beforeEach(() => {
  vi.mocked(call).mockReset();
  localStorage.clear();
});
afterEach(cleanup);
describe("real data and confirmation workflow", () => {
  it("requires review and confirmation before invoking trash", async () => {
    vi.mocked(call).mockImplementation(async (command) => {
      if (command === "scan_module") return result;
      if (command === "prepare_trash")
        return { token: 9, files: result.report.files };
      if (command === "commit_trash")
        return [
          {
            path: result.report.files[0].path,
            success: true,
            timestamp_ms: Date.now(),
            message: "ok",
          },
        ];
    });
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "扫描" }));
    await user.click(
      await screen.findByRole("button", { name: /查看并选择项目/ }),
    );
    const checkbox = screen.getByRole("checkbox", { name: "选择 a.txt" });
    expect((checkbox as HTMLInputElement).checked).toBe(false);
    await user.click(checkbox);
    await user.click(screen.getByRole("button", { name: /预览并清理/ }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(
      vi
        .mocked(call)
        .mock.calls.some(([command]) => command === "commit_trash"),
    ).toBe(false);
    await user.click(screen.getByRole("button", { name: "确认移到废纸篓" }));
    await waitFor(() =>
      expect(vi.mocked(call)).toHaveBeenCalledWith("commit_trash", {
        token: 9,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("checkbox", { name: "选择 a.txt" })).toBeNull(),
    );
  });
  it("does not claim a zero-threat result after backend failure", async () => {
    vi.mocked(call).mockRejectedValue(new Error("permission denied"));
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "扫描" }));
    expect(await screen.findByText(/permission denied/)).toBeTruthy();
    expect(screen.queryByText(/来看看，我们找到了什么/)).toBeNull();
  });
  it("distinguishes unperformed analysis from zero findings", async () => {
    vi.mocked(call).mockResolvedValue(result);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "扫描" }));
    expect((await screen.findAllByText("未检查")).length).toBe(2);
  });
  it("marks cloud integration as unimplemented without a fake connect button", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "云端清理" }));
    expect(screen.getByText("云端连接，尚未接入。")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "连接" })).toBeNull();
  });
  it("does not infer duplicates from filenames or size", () => {
    expect(filterFiles(result, "duplicates", "")).toEqual([]);
    expect(filterFiles(result, "large", "")).toEqual([]);
    expect(filterFiles(result, "all", "a.txt")).toHaveLength(1);
  });
  it("large and old filters respect byte and age boundaries", () => {
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    try {
      const file = result.report.files[0];
      const samples: ScanResult = {
        ...result,
        report: {
          ...result.report,
          files: [
            { ...file, id: "large", size: 100 * 1024 * 1024, modified_ms: now },
            {
              ...file,
              id: "small",
              size: 100 * 1024 * 1024 - 1,
              modified_ms: now,
            },
            { ...file, id: "old", modified_ms: now - 180 * 86400_000 - 1 },
            { ...file, id: "recent", modified_ms: now - 180 * 86400_000 },
            {
              ...file,
              id: "folder",
              directory: true,
              size: 200 * 1024 * 1024,
              modified_ms: now,
            },
          ],
        },
      };
      expect(filterFiles(samples, "large", "").map((f) => f.id)).toEqual([
        "large",
      ]);
      expect(filterFiles(samples, "old", "").map((f) => f.id)).toEqual(["old"]);
    } finally {
      clock.mockRestore();
    }
  });
  it("persists ignored selections and invalidates the old review", async () => {
    vi.mocked(call).mockImplementation(async (command) =>
      command === "scan_module"
        ? result
        : command === "ignore_selected"
          ? [result.report.files[0].path]
          : [],
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "扫描" }));
    await user.click(
      await screen.findByRole("button", { name: /查看并选择项目/ }),
    );
    await user.click(screen.getByRole("checkbox", { name: "选择 a.txt" }));
    await user.click(screen.getByRole("button", { name: "以后忽略这些项目" }));
    await waitFor(() =>
      expect(vi.mocked(call)).toHaveBeenCalledWith("ignore_selected", {
        session: 7,
        ids: [result.report.files[0].id],
      }),
    );
    expect(await screen.findByRole("button", { name: "扫描" })).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
  it("Escape closes a destructive confirmation without executing it", async () => {
    vi.mocked(call).mockImplementation(async (command) =>
      command === "scan_module"
        ? result
        : { token: 9, files: result.report.files },
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "扫描" }));
    await user.click(
      await screen.findByRole("button", { name: /查看并选择项目/ }),
    );
    await user.click(screen.getByRole("checkbox", { name: "选择 a.txt" }));
    await user.click(screen.getByRole("button", { name: /预览并清理/ }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      vi
        .mocked(call)
        .mock.calls.some(([command]) => command === "commit_trash"),
    ).toBe(false);
  });
});

it("Done preserves reviewed selections and executes only after overview confirmation", async () => {
  vi.mocked(call).mockImplementation(async (command) =>
    command === "scan_module"
      ? result
      : { token: 9, files: result.report.files },
  );
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: "扫描" }));
  await user.click(
    await screen.findByRole("button", { name: /查看并选择项目/ }),
  );
  await user.click(screen.getByRole("checkbox", { name: "选择 a.txt" }));
  await user.click(screen.getByRole("button", { name: "完成" }));
  expect(screen.getByText(/已选择 1 项/)).toBeTruthy();
  expect(vi.mocked(call).mock.calls.some(([c]) => c === "prepare_trash")).toBe(
    false,
  );
  await user.click(screen.getByRole("button", { name: /查看并选择项目/ }));
  expect(
    (screen.getByRole("checkbox", { name: "选择 a.txt" }) as HTMLInputElement)
      .checked,
  ).toBe(true);
  await user.click(screen.getByRole("button", { name: "完成" }));
  await user.click(screen.getByRole("button", { name: "执行所选项目" }));
  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(vi.mocked(call).mock.calls.some(([c]) => c === "commit_trash")).toBe(
    false,
  );
});
