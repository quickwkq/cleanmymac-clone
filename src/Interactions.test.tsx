import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  within,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FileReview, { selectVisible } from "./FileReview";
import ToolsGallery from "./ToolsGallery";
import ScanProgress from "./ScanProgress";
import type { ScanResult } from "./bridge";
const fixture: ScanResult = {
  session: 1,
  report: {
    files: Array.from({ length: 105 }, (_, i) => ({
      id: String(i),
      name: `file-${String(i).padStart(3, "0")}.txt`,
      path: `/test/${i}.txt`,
      root: "/test",
      size: 105 - i,
      modified_ms: 1700000000000 + i,
      directory: false,
      category: i % 2 ? "logs" : "cache",
    })),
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
function Review({ result = fixture }: { result?: ScanResult }) {
  const [filter, onFilter] = useState("all"),
    [query, onQuery] = useState("");
  const [selection, onSelection] = useState(new Set<string>());
  return (
    <FileReview
      {...{ result, filter, onFilter, query, onQuery, selection, onSelection }}
      busy={false}
      onReveal={() => {}}
    />
  );
}
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("bulk selection preserves one duplicate even across pages", () => {
  const result = {
    ...fixture,
    duplicates: [{ ids: ["0", "1"], redundant_bytes: 10 }],
  };
  expect([
    ...selectVisible(new Set(["0"]), [fixture.report.files[1]], result, true),
  ]).toEqual(["1"]);
  expect([
    ...selectVisible(
      new Set(["2"]),
      fixture.report.files.slice(0, 2),
      result,
      true,
    ),
  ]).toEqual(["2", "1"]);
});
it("page selection is bounded and hidden selections remain explicit", async () => {
  const user = userEvent.setup();
  render(<Review />);
  expect(screen.getAllByRole("checkbox")).toHaveLength(101);
  await user.click(screen.getByRole("checkbox", { name: "选择当前页" }));
  await user.click(screen.getByRole("button", { name: "下一页文件" }));
  expect(screen.getAllByRole("checkbox")).toHaveLength(6);
  expect(screen.getByText(/另有 100 项选择不在当前页/)).toBeTruthy();
  await user.type(
    screen.getByRole("textbox", { name: "搜索名称或路径" }),
    "file-000",
  );
  expect(
    (
      screen.getByRole("checkbox", {
        name: "选择 file-000.txt",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
  await user.click(screen.getByRole("button", { name: "清空所有选择" }));
  expect(
    (
      screen.getByRole("checkbox", {
        name: "选择 file-000.txt",
      }) as HTMLInputElement
    ).checked,
  ).toBe(false);
});
it("shift selects the visible range and date sort changes row order", async () => {
  const user = userEvent.setup();
  render(<Review />);
  await user.click(screen.getByRole("checkbox", { name: "选择 file-000.txt" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "选择 file-003.txt" }), {
    shiftKey: true,
  });
  for (let i = 0; i < 4; i++)
    expect(
      (
        screen.getByRole("checkbox", {
          name: `选择 file-00${i}.txt`,
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
  await user.selectOptions(
    screen.getByRole("combobox", { name: "文件排序" }),
    "date",
  );
  expect(
    within(screen.getByLabelText("文件列表"))
      .getAllByRole("checkbox")[0]
      .getAttribute("aria-label"),
  ).toBe("选择 file-104.txt");
  await user.keyboard("{Control>}f{/Control}");
  expect(document.activeElement).toBe(
    screen.getByRole("textbox", { name: "搜索名称或路径" }),
  );
});
it("tools search and favorites persist while pending actions stay disabled", async () => {
  const user = userEvent.setup(),
    onOpen = vi.fn();
  const view = render(<ToolsGallery busy={false} onOpen={onOpen} />);
  expect(
    (screen.getByRole("button", { name: "打开邮件整理" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  await user.type(screen.getByRole("textbox", { name: "搜索工具" }), "重复");
  await user.click(screen.getByRole("button", { name: "收藏重复文件" }));
  await user.click(screen.getByRole("button", { name: "打开重复文件" }));
  expect(onOpen).toHaveBeenCalledWith("duplicates");
  view.unmount();
  render(<ToolsGallery busy={false} onOpen={onOpen} />);
  await user.click(screen.getByRole("button", { name: "已收藏 · 1" }));
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByRole("heading", { name: "重复文件" })).toBeTruthy();
});
it("invalid favorite storage recovers to an empty list", () => {
  localStorage.setItem("cleanmac-favorites", '{"bad":1}');
  render(<ToolsGallery busy={false} onOpen={() => {}} />);
  expect(screen.getByRole("button", { name: "已收藏 · 0" })).toBeTruthy();
});
it("scan cancellation stays visible until backend completion and traps focus", async () => {
  const user = userEvent.setup(),
    onCancel = vi.fn();
  const view = render(
    <ScanProgress stage="scanning" cancelling={false} onCancel={onCancel} />,
  );
  await user.keyboard("{Tab}");
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "取消扫描" }),
  );
  await user.keyboard("{Escape}");
  expect(onCancel).toHaveBeenCalledTimes(1);
  view.rerender(
    <ScanProgress stage="scanning" cancelling={true} onCancel={onCancel} />,
  );
  expect(
    (screen.getByRole("button", { name: "正在取消" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  await user.keyboard("{Escape}");
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("dialog").textContent).not.toContain("%");
});

it("duplicate-safe page selection can be cleared without changing other pages", async () => {
  const user = userEvent.setup();
  render(
    <Review
      result={{
        ...fixture,
        duplicates: [{ ids: ["0", "1"], redundant_bytes: 10 }],
      }}
    />,
  );
  await user.click(screen.getByRole("checkbox", { name: "选择当前页" }));
  expect(
    (
      screen.getByRole("checkbox", {
        name: "选择 file-000.txt",
      }) as HTMLInputElement
    ).checked,
  ).toBe(false);
  expect(
    (
      screen.getByRole("checkbox", {
        name: "选择 file-001.txt",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
  await user.click(screen.getByRole("button", { name: "下一页文件" }));
  await user.click(screen.getByRole("checkbox", { name: "选择 file-100.txt" }));
  await user.click(screen.getByRole("button", { name: "清除本页选择" }));
  expect(screen.getByText(/另有 99 项选择不在当前页/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "上一页文件" }));
  await user.click(screen.getByRole("button", { name: "清除本页选择" }));
  expect(screen.queryByText(/选择不在当前页/)).toBeNull();
  expect(screen.queryByRole("button", { name: "清除本页选择" })).toBeNull();
});
