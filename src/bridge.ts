import { invoke, isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
export const native = isTauri();
export async function call<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  if (!native)
    throw new Error(
      "当前是浏览器界面预览。请运行 macOS 桌面应用以访问本机文件。",
    );
  return invoke<T>(command, args);
}
export async function chooseFolder(): Promise<string | null> {
  if (!native)
    throw new Error("文件夹选择需要 macOS 桌面应用。浏览器预览不读取磁盘。");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "选择要分析的文件夹",
  });
  return typeof selected === "string" ? selected : null;
}
export interface FileRecord {
  id: string;
  path: string;
  root: string;
  name: string;
  size: number;
  modified_ms: number;
  directory: boolean;
  category: string;
}
export interface ScanResult {
  session: number;
  report: {
    files: FileRecord[];
    issues: string[];
    truncated: boolean;
    cancelled: boolean;
  };
  duplicates: { ids: string[]; redundant_bytes: number }[];
  similar: string[][];
  duplicates_checked: boolean;
  similar_checked: boolean;
  space: { path: string; name: string; size: number; count: number }[];
}
export interface Activity {
  timestamp_ms: number;
  path: string;
  success: boolean;
  message: string;
}
export interface LaunchItem {
  path: string;
  label: string;
  executable: string;
  broken: boolean;
}
export function bytes(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const unit = Math.min(Math.floor(Math.log(value) / Math.log(1024)), 4);
  return `${(value / 1024 ** unit).toFixed(unit ? 1 : 0)} ${["B", "KB", "MB", "GB", "TB"][unit]}`;
}
export function filterFiles(
  result: ScanResult,
  filter: string,
  query: string,
): FileRecord[] {
  const duplicateIDs = new Set(result.duplicates.flatMap((g) => g.ids));
  const similarIDs = new Set(result.similar.flat());
  return result.report.files
    .filter((f) => {
      if (
        query &&
        !`${f.name} ${f.path}`.toLowerCase().includes(query.toLowerCase())
      )
        return false;
      if (filter === "large")
        return !f.directory && f.size >= 100 * 1024 * 1024;
      if (filter === "old") return f.modified_ms < Date.now() - 180 * 86400_000;
      if (filter === "duplicates") return duplicateIDs.has(f.id);
      if (filter === "similar") return similarIDs.has(f.id);
      return true;
    })
    .sort((a, b) => {
      if (a.directory !== b.directory) return a.directory ? -1 : 1;
      return (
        (a.directory ? 0 : b.size - a.size) || a.name.localeCompare(b.name)
      );
    });
}
