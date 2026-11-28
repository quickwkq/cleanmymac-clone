import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  X,
  FolderOpen,
  File,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Image,
  AppWindow,
  FileText,
  ArrowDownUp,
} from "lucide-react";
import { bytes, filterFiles, type FileRecord, type ScanResult } from "./bridge";

const filters = [
  ["all", "全部项目"],
  ["large", "大文件"],
  ["old", "旧文件"],
  ["duplicates", "重复文件"],
  ["similar", "相似图片"],
];
const categories: Record<string, string> = {
  cache: "用户缓存",
  logs: "用户日志",
  xcode: "Xcode 构建数据",
  archives: "Xcode 归档",
  backups: "设备备份",
  ai: "AI 缓存",
  downloads: "下载文件",
  files: "文件与文件夹",
};
const PAGE_SIZE = 100;
export function categoryName(value: string) {
  return categories[value] || value;
}
export function selectVisible(
  current: Set<string>,
  files: FileRecord[],
  result: ScanResult,
  checked: boolean,
): Set<string> {
  const next = new Set(current);
  for (const file of files) checked ? next.add(file.id) : next.delete(file.id);
  // Bulk selection never picks every known copy in a duplicate group.
  if (checked)
    for (const group of result.duplicates) {
      if (group.ids.length > 1 && group.ids.every((id) => next.has(id)))
        next.delete(group.ids[0]);
    }
  return next;
}
function FileGlyph({ file }: { file: FileRecord }) {
  const ext = file.name.split(".").pop()?.toLowerCase();
  const Icon = file.directory
    ? FolderOpen
    : ["png", "jpg", "jpeg", "webp", "heic"].includes(ext || "")
      ? Image
      : ext === "app"
        ? AppWindow
        : ["txt", "md", "log", "pdf"].includes(ext || "")
          ? FileText
          : File;
  return (
    <span className={`file-type ${file.directory ? "folder" : ""}`}>
      <Icon size={23} strokeWidth={1.6} />
    </span>
  );
}
export default function FileReview({
  result,
  filter,
  onFilter,
  query,
  onQuery,
  selection,
  onSelection,
  onReveal,
  busy,
}: {
  result: ScanResult;
  filter: string;
  onFilter: (v: string) => void;
  query: string;
  onQuery: (v: string) => void;
  selection: Set<string>;
  onSelection: (v: Set<string>) => void;
  onReveal: (id: string) => void;
  busy: boolean;
}) {
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState("size");
  const [page, setPage] = useState(0);
  const [focused, setFocused] = useState<string | null>(null);
  const anchor = useRef<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const checkAll = useRef<HTMLInputElement>(null);
  const rows = useRef(new Map<string, HTMLDivElement>());
  const matches = useMemo(
    () => filterFiles(result, filter, query),
    [result, filter, query],
  );
  const groups = useMemo(() => {
    const map = new Map<string, { count: number; size: number }>();
    for (const file of matches) {
      const item = map.get(file.category) || { count: 0, size: 0 };
      item.count++;
      item.size += file.directory ? 0 : file.size;
      map.set(file.category, item);
    }
    return Array.from(map.entries());
  }, [matches]);
  const effectiveCategory =
    category === "all" || groups.some(([id]) => id === category)
      ? category
      : "all";
  const files = useMemo(
    () =>
      matches
        .filter(
          (f) =>
            effectiveCategory === "all" || f.category === effectiveCategory,
        )
        .sort((a, b) => {
          if (a.directory !== b.directory) return a.directory ? -1 : 1;
          return (
            (sort === "name"
              ? a.name.localeCompare(b.name, "zh-CN")
              : sort === "date"
                ? b.modified_ms - a.modified_ms
                : a.directory
                  ? 0
                  : b.size - a.size) || a.path.localeCompare(b.path)
          );
        }),
    [matches, effectiveCategory, sort],
  );
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(files.length / PAGE_SIZE) - 1),
  );
  const visible = files.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  );
  const selectedHere = visible.filter((f) => selection.has(f.id)).length;
  const hiddenSelected = selection.size - selectedHere;
  const inspecting = result.report.files.find((f) => f.id === focused);
  useEffect(() => {
    setPage(0);
    anchor.current = null;
  }, [filter, category, query, sort, result.session]);
  useEffect(() => {
    if (checkAll.current)
      checkAll.current.indeterminate =
        selectedHere > 0 && selectedHere < visible.length;
  }, [selectedHere, visible.length]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  function toggle(file: FileRecord, checked: boolean, shift = false) {
    const end = visible.findIndex((f) => f.id === file.id),
      start = visible.findIndex((f) => f.id === anchor.current);
    const targets =
      shift && start >= 0
        ? visible.slice(Math.min(start, end), Math.max(start, end) + 1)
        : [file];
    // Individual selections remain explicit; the backend validates the final plan.
    if (targets.length > 1)
      onSelection(selectVisible(selection, targets, result, checked));
    else {
      const next = new Set(selection);
      checked ? next.add(file.id) : next.delete(file.id);
      onSelection(next);
    }
    anchor.current = file.id;
  }
  const counts = useMemo(
    () =>
      Object.fromEntries(
        filters.map(([id]) => [id, filterFiles(result, id, "").length]),
      ),
    [result],
  );
  return (
    <>
      <div className="review-title">
        <div>
          <span className="eyebrow">REVIEW & SELECT</span>
          <h1>清理管理</h1>
          <p>按类别查看明细，选择你要整理的项目。</p>
        </div>
        <label className="search-box">
          <Search size={16} />
          <input
            ref={search}
            aria-label="搜索名称或路径"
            placeholder="搜索名称或路径"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
          />
          {query && (
            <button aria-label="清除文件搜索" onClick={() => onQuery("")}>
              <X size={14} />
            </button>
          )}
          <kbd>⌘ F</kbd>
        </label>
      </div>
      <div className="manager refined-manager">
        <nav className="filter-rail" aria-label="文件类型筛选">
          {filters.map(([id, label]) => (
            <button
              key={id}
              aria-pressed={filter === id}
              className={filter === id ? "selected" : ""}
              onClick={() => {
                onFilter(id);
                setCategory("all");
              }}
            >
              <span>{label}</span>
              <b>{counts[id]}</b>
            </button>
          ))}
          <div className="selection-help">
            <ShieldCheck size={24} />
            <p>文件默认不选中。重复文件批量选择时，至少留下一份。</p>
          </div>
        </nav>
        <nav className="category-rail" aria-label="扫描分类">
          <p className="rail-caption">分类 · {groups.length}</p>
          <button
            className={effectiveCategory === "all" ? "selected" : ""}
            aria-pressed={effectiveCategory === "all"}
            onClick={() => setCategory("all")}
          >
            <FolderOpen size={21} />
            <span>
              全部分类<small>{matches.length} 个项目</small>
            </span>
          </button>
          {groups.map(([id, group]) => (
            <button
              key={id}
              className={effectiveCategory === id ? "selected" : ""}
              aria-pressed={effectiveCategory === id}
              onClick={() => setCategory(id)}
            >
              <FolderOpen size={21} />
              <span>
                {categoryName(id)}
                <small>
                  {group.count} 项 · {bytes(group.size)}
                </small>
              </span>
            </button>
          ))}
        </nav>
        <section className="file-workspace" aria-label="文件明细">
          <div className="category-description">
            <h2>
              {effectiveCategory === "all"
                ? "全部分类"
                : categoryName(effectiveCategory)}
            </h2>
            <p>
              {effectiveCategory === "cache"
                ? "应用运行时生成的缓存。请先退出相关应用，再选择不需要的内容。"
                : effectiveCategory === "logs"
                  ? "应用生成的运行日志。保留仍需用于排查问题的记录。"
                  : "逐项查看名称、路径和修改时间，再决定哪些内容需要保留。"}
            </p>
          </div>
          <div className="file-toolbar">
            <label className="select-page">
              <input
                ref={checkAll}
                type="checkbox"
                aria-label="选择当前页"
                disabled={busy || !visible.length}
                checked={visible.length > 0 && selectedHere === visible.length}
                onChange={(e) =>
                  onSelection(
                    selectVisible(selection, visible, result, e.target.checked),
                  )
                }
              />
              <span>选择当前页</span>
            </label>
            <label className="compact-category">
              分类
              <select
                aria-label="筛选分类"
                value={effectiveCategory}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="all">全部分类</option>
                {groups.map(([id]) => (
                  <option key={id} value={id}>
                    {categoryName(id)}
                  </option>
                ))}
              </select>
            </label>
            <label className="file-sort">
              <ArrowDownUp size={14} />
              <select
                aria-label="文件排序"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="size">大小：从大到小</option>
                <option value="name">名称</option>
                <option value="date">修改日期：从新到旧</option>
              </select>
            </label>
          </div>
          <div
            className="file-list"
            tabIndex={0}
            aria-label="文件列表"
            onKeyDown={(e) => {
              if (
                e.target instanceof HTMLInputElement &&
                e.target.type !== "checkbox"
              )
                return;
              if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a") {
                e.preventDefault();
                if (!busy)
                  onSelection(selectVisible(selection, visible, result, true));
              } else if (
                ["ArrowDown", "ArrowUp"].includes(e.key) &&
                visible.length
              ) {
                e.preventDefault();
                const index = visible.findIndex((f) => f.id === focused);
                const next =
                  e.key === "ArrowDown"
                    ? Math.min(index + 1, visible.length - 1)
                    : Math.max(index - 1, 0);
                setFocused(visible[next].id);
                rows.current
                  .get(visible[next].id)
                  ?.scrollIntoView({ block: "nearest" });
              } else if (e.key === "Escape") setFocused(null);
            }}
          >
            {!files.length ? (
              <div className="empty-state">
                <Search size={36} />
                <h3>没有符合条件的文件</h3>
                <p>试试其他分类或搜索词。</p>
                {query && (
                  <button className="text-button" onClick={() => onQuery("")}>
                    清除搜索
                  </button>
                )}
              </div>
            ) : (
              visible.map((file) => (
                <div
                  className={`file-row ${selection.has(file.id) ? "checked" : ""} ${focused === file.id ? "focused" : ""}`}
                  key={file.id}
                  ref={(element) => {
                    if (element) rows.current.set(file.id, element);
                    else rows.current.delete(file.id);
                  }}
                >
                  <input
                    type="checkbox"
                    aria-label={`选择 ${file.name}`}
                    disabled={busy}
                    checked={selection.has(file.id)}
                    onChange={(e) =>
                      toggle(
                        file,
                        e.target.checked,
                        (e.nativeEvent as MouseEvent).shiftKey,
                      )
                    }
                  />
                  <FileGlyph file={file} />
                  <button
                    className="file-info file-detail-button"
                    aria-label={`查看 ${file.name} 详情`}
                    aria-expanded={focused === file.id}
                    onClick={() =>
                      setFocused(focused === file.id ? null : file.id)
                    }
                  >
                    <strong>{file.name}</strong>
                    <span title={file.path}>{file.path}</span>
                    {filter === "duplicates" && (
                      <em className="group-label">
                        重复组{" "}
                        {result.duplicates.findIndex((g) =>
                          g.ids.includes(file.id),
                        ) + 1}
                      </em>
                    )}
                    {filter === "similar" && (
                      <em className="group-label">
                        相似组{" "}
                        {result.similar.findIndex((g) => g.includes(file.id)) +
                          1}
                      </em>
                    )}
                  </button>
                  <span className="file-size">
                    {file.directory ? "整个文件夹" : bytes(file.size)}
                  </span>
                  <button
                    disabled={busy}
                    className="icon-button reveal-button"
                    aria-label={`在 Finder 中显示 ${file.name}`}
                    onClick={() => onReveal(file.id)}
                  >
                    <ExternalLink size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
          <div className="file-pagination">
            <span>
              {files.length ? currentPage * PAGE_SIZE + 1 : 0}–
              {Math.min((currentPage + 1) * PAGE_SIZE, files.length)} /{" "}
              {files.length} 项
            </span>
            {selectedHere > 0 && (
              <button
                disabled={busy}
                onClick={() =>
                  onSelection(selectVisible(selection, visible, result, false))
                }
              >
                清除本页选择
              </button>
            )}
            <div>
              <button
                aria-label="上一页文件"
                disabled={!currentPage}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                aria-label="下一页文件"
                disabled={(currentPage + 1) * PAGE_SIZE >= files.length}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          {hiddenSelected > 0 && (
            <div className="selection-context">
              另有 {hiddenSelected} 项选择不在当前页。
              <button disabled={busy} onClick={() => onSelection(new Set())}>
                清空所有选择
              </button>
            </div>
          )}
          {inspecting && (
            <aside className="file-inspector">
              <FileGlyph file={inspecting} />
              <div>
                <strong>{inspecting.name}</strong>
                <p>{inspecting.path}</p>
                <small>
                  {categoryName(inspecting.category)} · 修改于{" "}
                  {new Date(inspecting.modified_ms).toLocaleString()}
                </small>
              </div>
              <button
                className="icon-button"
                aria-label="关闭文件详情"
                onClick={() => setFocused(null)}
              >
                <X size={16} />
              </button>
            </aside>
          )}
        </section>
      </div>
    </>
  );
}
