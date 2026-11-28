import { useEffect, useRef, useState } from "react";
import SystemMonitor from "./SystemMonitor";
import { listen } from "@tauri-apps/api/event";
import {
  Sparkles,
  ShieldCheck,
  Zap,
  Layers,
  FolderOpen,
  PieChart,
  Cloud,
  Grid2X2,
  Activity as ActivityIcon,
  Search,
  ArrowLeft,
  ChevronRight,
  Check,
  CircleHelp,
  HardDrive,
  ScanLine,
  Monitor,
  Trash2,
  File,
  X,
  RefreshCw,
  Settings2,
  Copy,
  Image,
  Download,
  AppWindow,
  Terminal,
  ExternalLink,
  Star,
  Mail,
  Globe,
  CircleAlert,
  LockKeyhole,
  CheckCircle2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  call,
  chooseFolder,
  native,
  bytes,
  filterFiles,
  type ScanResult,
  type FileRecord,
  type Activity,
  type LaunchItem,
} from "./bridge";
import features from "./features.json";

type Page =
  | "smart"
  | "cleanup"
  | "protection"
  | "performance"
  | "applications"
  | "clutter"
  | "space"
  | "cloud"
  | "tools"
  | "activity";
const navigation: {
  id: Page;
  name: string;
  english: string;
  icon: LucideIcon;
  color: string;
}[] = [
  {
    id: "smart",
    name: "智能检查",
    english: "Smart Care",
    icon: Monitor,
    color: "pink",
  },
  {
    id: "cleanup",
    name: "空间清理",
    english: "Cleanup",
    icon: Sparkles,
    color: "green",
  },
  {
    id: "protection",
    name: "安全保护",
    english: "Protection",
    icon: ShieldCheck,
    color: "rose",
  },
  {
    id: "performance",
    name: "性能维护",
    english: "Performance",
    icon: Zap,
    color: "orange",
  },
  {
    id: "applications",
    name: "应用管理",
    english: "Applications",
    icon: AppWindow,
    color: "blue",
  },
  {
    id: "clutter",
    name: "文件整理",
    english: "My Clutter",
    icon: FolderOpen,
    color: "teal",
  },
  {
    id: "space",
    name: "空间透镜",
    english: "Space Lens",
    icon: PieChart,
    color: "violet",
  },
  {
    id: "cloud",
    name: "云端清理",
    english: "Cloud Cleanup",
    icon: Cloud,
    color: "blue",
  },
  {
    id: "tools",
    name: "我的工具",
    english: "My Tools",
    icon: Grid2X2,
    color: "violet",
  },
  {
    id: "activity",
    name: "活动记录",
    english: "My Activity",
    icon: ActivityIcon,
    color: "pink",
  },
];
const cleanupRules = [
  ["cache", "用户缓存", "退出相关应用后，选择可重新生成的缓存。"],
  ["logs", "用户日志", "保留仍需用于故障诊断的日志。"],
  ["xcode", "Xcode 构建数据", "按目录处理，下次编译将重新生成。"],
  ["archives", "Xcode 归档", "可能包含发布包和调试符号，请先确认备份。"],
  ["backups", "iOS 本地备份", "按整个备份处理，避免破坏备份结构。"],
  ["ai", "AI 模型缓存", "Hugging Face 缓存；先退出正在使用模型的程序。"],
];
const maintenance = [
  ["dns", "刷新 DNS 缓存", "清除名称解析缓存，可能短暂影响网络连接。"],
  [
    "spotlight",
    "重建 Spotlight 索引",
    "重新索引启动卷；期间搜索结果可能不完整。",
  ],
  [
    "periodic",
    "周期维护脚本",
    "调用系统维护脚本；部分 macOS 版本不提供此命令。",
  ],
  [
    "snapshots",
    "缩减 Time Machine 快照",
    "请求最多回收 1 GB 本地快照，减少本机历史恢复点。",
  ],
];
const descriptions: Partial<Record<Page, string>> = {
  smart: "留一点空间，给更重要的事。",
  cleanup: "找回被缓存和旧数据占据的空间。",
  clutter: "每一份文件，都有自己的去留。",
  applications: "让应用和它的关联文件，一目了然。",
  space: "换个角度，看见你的磁盘。",
  protection: "看清风险，再做决定。",
  performance: "需要的时候，给 Mac 一点照顾。",
  cloud: "本地与云端，井然有序。",
  tools: "常用工具，一步直达。",
  activity: "每一次整理，都有迹可循。",
};
function TileIcon({
  icon: Icon,
  color = "pink",
}: {
  icon: LucideIcon;
  color?: string;
}) {
  return (
    <span className={`tile-icon ${color}`}>
      <Icon size={23} strokeWidth={1.7} />
    </span>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>("smart");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  useEffect(() => {
    if (!native) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    void listen("open-monitor", () => {
      if (!busyRef.current) {
        setPage("performance");
        setReview(false);
        setResult(null);
        setSelection(new Set());
      }
    })
      .then((unlisten) => {
        if (disposed) unlisten();
        else stop = unlisten;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      stop?.();
    };
  }, []);
  const [operation, setOperation] = useState("");
  const [message, setMessage] = useState("");
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [rule, setRule] = useState("cache");
  const [plan, setPlan] = useState<{
    token: number;
    files: FileRecord[];
  } | null>(null);
  const [task, setTask] = useState<string[] | null>(null);
  const [history, setHistory] = useState<Activity[]>([]);
  const [launchItems, setLaunchItems] = useState<LaunchItem[]>([]);
  const [showCoverage, setShowCoverage] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [ignored, setIgnored] = useState<string[]>([]);
  useEffect(() => {
    if (!plan && !task && !showCoverage && !showSettings) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]',
        ) ?? [],
      );
    focusable()[0]?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPlan(null);
        setTask(null);
        setShowCoverage(false);
        setShowSettings(false);
      }
      if (event.key === "Tab") {
        const elements = focusable();
        const first = elements[0];
        const last = elements.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      previous?.focus();
    };
  }, [plan, task, showCoverage, showSettings]);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("cleanmac-favorites") || "[]");
    } catch {
      return [];
    }
  });
  const current = navigation.find((n) => n.id === page)!;
  const total =
    result?.report.files.reduce(
      (sum, f) => sum + (f.directory ? 0 : f.size),
      0,
    ) ?? 0;
  const selectedBytes =
    result?.report.files
      .filter((f) => selection.has(f.id))
      .reduce((sum, f) => sum + (f.directory ? 0 : f.size), 0) ?? 0;
  const files = result ? filterFiles(result, filter, query) : [];

  async function run<T>(
    name: string,
    action: () => Promise<T>,
    success?: (value: T) => void,
  ) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setOperation(name);
    setMessage("");
    try {
      const value = await action();
      success?.(value);
    } catch (e) {
      setMessage(String(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
      setOperation("");
    }
  }
  function navigate(next: Page) {
    if (busy) return;
    setPage(next);
    setReview(false);
    setResult(null);
    setSelection(new Set());
    setQuery("");
    setFilter("all");
    setMessage("");
    setLaunchItems([]);
    if (next === "activity")
      void run("读取历史", () => call<Activity[]>("activity"), setHistory);
  }
  async function scan(module?: string) {
    const selectedModule =
      module ??
      (
        {
          smart: "smart",
          cleanup: rule,
          applications: "applications",
          clutter: "files",
          space: "space",
        } as Partial<Record<Page, string>>
      )[page] ??
      "files";
    await run(
      "正在扫描",
      async () => {
        let path: string | null = null;
        if (
          ["files", "duplicates", "similar", "space"].includes(selectedModule)
        ) {
          path = await chooseFolder();
          if (!path) return null;
        }
        return call<ScanResult>("scan_module", {
          module: selectedModule,
          path,
        });
      },
      (value) => {
        if (value) {
          setResult(value);
          setReview(false);
          setSelection(new Set());
          setQuery("");
          setFilter(
            selectedModule === "duplicates"
              ? "duplicates"
              : selectedModule === "similar"
                ? "similar"
                : "all",
          );
        }
      },
    );
  }
  function toggle(id: string) {
    setSelection((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function favorite(id: string) {
    const next = favorites.includes(id)
      ? favorites.filter((v) => v !== id)
      : [...favorites, id];
    setFavorites(next);
    localStorage.setItem("cleanmac-favorites", JSON.stringify(next));
  }
  async function executeTrash() {
    if (!plan) return;
    const token = plan.token;
    setPlan(null);
    await run(
      "正在移到废纸篓",
      () => call<Activity[]>("commit_trash", { token }),
      (events) => {
        const moved = new Set(
          events.filter((e) => e.success).map((e) => e.path),
        );
        setResult(
          (previous) =>
            previous && {
              ...previous,
              report: {
                ...previous.report,
                files: previous.report.files.filter((f) => !moved.has(f.path)),
              },
              duplicates: previous.duplicates
                .map((g) => ({
                  ...g,
                  ids: g.ids.filter((id) => !moved.has(id)),
                }))
                .filter((g) => g.ids.length > 1),
              similar: previous.similar
                .map((g) => g.filter((id) => !moved.has(id)))
                .filter((g) => g.length > 1),
              space: [],
            },
        );
        setSelection(new Set());
        setMessage(
          `已处理 ${moved.size} 项。${events
            .filter((e) => !e.success)
            .map((e) => `${e.path}：${e.message}`)
            .join("\n")}`,
        );
      },
    );
  }
  const scanPages = [
    "smart",
    "cleanup",
    "clutter",
    "applications",
    "space",
  ].includes(page);

  return (
    <div className={`app ${review ? "reviewing" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">
            <Sparkles size={18} />
          </span>
          <span>
            CleanMac<span className="brand-sub">FREE & OPEN SOURCE</span>
          </span>
        </div>
        <nav aria-label="主导航">
          {navigation.map(({ id, icon: Icon, name, color }, index) => (
            <button
              key={id}
              disabled={busy}
              className={`nav-item ${page === id ? "active" : ""} ${index === 8 ? "nav-break" : ""}`}
              aria-current={page === id ? "page" : undefined}
              title={name}
              onClick={() => navigate(id)}
            >
              <TileIcon icon={Icon} color={color} />
              <span>{name}</span>
              {page === id && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <button className="sidebar-foot" onClick={() => setShowCoverage(true)}>
          <CircleHelp size={16} />
          <span>功能进度与版本</span>
          <span className="version">0.2.1</span>
        </button>
      </aside>
      <main className={review ? "detail-surface" : ""}>
        <header className="topbar">
          <div>
            {review ? (
              <button className="text-button" onClick={() => setReview(false)}>
                <ArrowLeft size={17} />
                返回概览
              </button>
            ) : (
              <span className="breadcrumb">
                我的 Mac <ChevronRight size={13} /> {current.english}
              </span>
            )}
          </div>
          <div className="topbar-right">
            <button
              aria-label="扫描设置"
              className="icon-button"
              onClick={() => {
                setShowSettings(true);
                if (native)
                  void run(
                    "读取设置",
                    () => call<string[]>("ignored_paths"),
                    setIgnored,
                  );
              }}
            >
              <Settings2 size={18} />
            </button>
            <span className="local-badge">
              <span />
              {native ? "本地运行" : "界面预览"}
            </span>
            <button
              aria-label="查看功能进度"
              className="icon-button"
              onClick={() => setShowCoverage(true)}
            >
              <Settings2 size={18} />
            </button>
          </div>
        </header>
        {!native && (
          <div className="preview-note">
            <Monitor size={14} />
            浏览器预览不读取磁盘。真实扫描和清理请使用 macOS 桌面应用。
          </div>
        )}
        {message && (
          <div role="status" className="notice">
            <CircleAlert size={17} />
            <pre>{message}</pre>
            <button aria-label="关闭提示" onClick={() => setMessage("")}>
              <X size={16} />
            </button>
          </div>
        )}

        {review && result ? (
          <>
            <div className="review-title">
              <div>
                <span className="eyebrow">REVIEW & SELECT</span>
                <h1>仔细看，再清理。</h1>
                <p>默认不选中任何文件。文件夹按整项处理。</p>
              </div>
              <label className="search-box">
                <Search size={16} />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSelection(new Set());
                  }}
                  placeholder="搜索名称或路径"
                />
              </label>
            </div>
            <div className="manager">
              <div className="filter-rail">
                {[
                  ["all", "全部项目"],
                  ["large", "大文件 · 100 MB+"],
                  ["old", "旧文件 · 180 天+"],
                  ["duplicates", "重复文件"],
                  ["similar", "相似图片"],
                ].map(([id, label]) => (
                  <button
                    className={filter === id ? "selected" : ""}
                    key={id}
                    onClick={() => {
                      setFilter(id);
                      setSelection(new Set());
                    }}
                  >
                    {label}
                    {id === "all" && <span>{result.report.files.length}</span>}
                  </button>
                ))}
                <div className="selection-help">
                  <ShieldCheck size={22} />
                  <p>所有操作先预览。文件移入废纸篓后，可在 Finder 中恢复。</p>
                </div>
              </div>
              <div className="file-list">
                <div className="list-heading">
                  <span>{files.length} 个项目</span>
                  <span>文件夹优先 · 文件按大小排序</span>
                </div>
                {files.length === 0 ? (
                  <div className="empty-state">
                    <Search size={35} />
                    <h3>没有符合条件的文件</h3>
                    <p>试试其他分类或搜索词。</p>
                  </div>
                ) : (
                  files.map((file) => (
                    <div
                      className={`file-row ${selection.has(file.id) ? "checked" : ""}`}
                      key={file.id}
                    >
                      <input
                        type="checkbox"
                        aria-label={`选择 ${file.name}`}
                        checked={selection.has(file.id)}
                        onChange={() => toggle(file.id)}
                      />
                      <span
                        className={`file-type ${file.directory ? "folder" : ""}`}
                      >
                        {file.directory ? (
                          <FolderOpen size={23} />
                        ) : (
                          <File size={22} />
                        )}
                      </span>
                      <div className="file-info">
                        <strong>{file.name}</strong>
                        {filter === "duplicates" && (
                          <em className="group-label">
                            重复组{" "}
                            {result.duplicates.findIndex((group) =>
                              group.ids.includes(file.id),
                            ) + 1}
                          </em>
                        )}
                        {filter === "similar" && (
                          <em className="group-label">
                            相似组{" "}
                            {result.similar.findIndex((group) =>
                              group.includes(file.id),
                            ) + 1}
                          </em>
                        )}
                        <span title={file.path}>{file.path}</span>
                      </div>
                      <span className="file-size">
                        {file.directory ? "整个文件夹" : bytes(file.size)}
                      </span>
                      <button
                        className="icon-button"
                        aria-label={`在 Finder 中显示 ${file.name}`}
                        onClick={() =>
                          void run("打开 Finder", () =>
                            call("reveal_file", { id: file.id }),
                          )
                        }
                      >
                        <ExternalLink size={15} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <footer className="selection-footer">
              <span>
                <b>{selection.size}</b> 个项目已选择 <i />
                {bytes(selectedBytes)}
                <small>文件夹容量未计入</small>
              </span>
              <button
                className="text-button"
                disabled={busy || !selection.size}
                onClick={() =>
                  void run(
                    "保存忽略规则",
                    () =>
                      call<string[]>("ignore_selected", {
                        session: result.session,
                        ids: [...selection],
                      }),
                    (paths) => {
                      setIgnored(paths);
                      setResult(null);
                      setReview(false);
                      setSelection(new Set());
                      setMessage("已加入忽略列表；后续扫描会跳过这些项目。");
                    },
                  )
                }
              >
                以后忽略这些项目
              </button>
              <button
                className="primary-button"
                disabled={busy || !selection.size}
                onClick={() =>
                  void run(
                    "准备清理计划",
                    () =>
                      call<{ token: number; files: FileRecord[] }>(
                        "prepare_trash",
                        { session: result.session, ids: [...selection] },
                      ),
                    setPlan,
                  )
                }
              >
                <Trash2 size={16} />
                预览并清理
              </button>
            </footer>
          </>
        ) : (
          <div className="page-body">
            {scanPages && !result ? (
              <>
                <div className="hero">
                  <div
                    className={`hero-art ${current.color}`}
                    aria-hidden="true"
                  >
                    <div className="halo halo-one" />
                    <div className="halo halo-two" />
                    <div className="computer">
                      <div className="computer-screen">
                        <current.icon size={83} strokeWidth={1.15} />
                        <div className="shine" />
                      </div>
                      <div className="computer-chin">
                        <Sparkles size={17} />
                      </div>
                      <div className="computer-neck" />
                      <div className="computer-foot" />
                    </div>
                    <span className="floating-chip chip-one">
                      <Check size={20} />
                    </span>
                    <span className="floating-chip chip-two">
                      <Sparkles size={25} />
                    </span>
                  </div>
                  <div className="hero-copy">
                    <span className="eyebrow">
                      A LITTLE CARE. A LOT OF SPACE.
                    </span>
                    <h1>{current.name}</h1>
                    <p>{descriptions[page]}</p>
                    <div className="hero-features">
                      <div>
                        <TileIcon icon={ScanLine} />
                        <span>看清每一处空间</span>
                      </div>
                      <div>
                        <TileIcon icon={Layers} />
                        <span>按类别，轻松整理</span>
                      </div>
                      <div>
                        <TileIcon icon={ShieldCheck} />
                        <span>由你决定每一次清理</span>
                      </div>
                    </div>
                  </div>
                </div>
                {page === "cleanup" && (
                  <div className="rule-picker">
                    <label>
                      清理范围
                      <select
                        value={rule}
                        onChange={(e) => setRule(e.target.value)}
                      >
                        {cleanupRules.map(([id, title]) => (
                          <option value={id} key={id}>
                            {title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p>{cleanupRules.find((r) => r[0] === rule)?.[2]}</p>
                  </div>
                )}
                {page === "clutter" && (
                  <div className="quick-actions">
                    <button onClick={() => void scan("duplicates")}>
                      <Copy size={18} />
                      查找重复文件
                    </button>
                    <button onClick={() => void scan("similar")}>
                      <Image size={18} />
                      查找相似图片
                    </button>
                    <button onClick={() => void scan("downloads")}>
                      <Download size={18} />
                      整理下载文件
                    </button>
                  </div>
                )}
                <div className="scan-footer">
                  <span className="quiet-note">
                    <LockKeyhole size={13} />
                    扫描在本机完成，文件内容不会上传
                  </span>
                  <button
                    className={`scan-button ${busy ? "scanning" : ""}`}
                    disabled={busy}
                    onClick={() => void scan()}
                  >
                    <ScanLine size={23} />
                    <span>{busy ? "扫描中" : "扫描"}</span>
                  </button>
                  <span className="quiet-note right">
                    {page === "smart"
                      ? "当前覆盖缓存、日志和重复下载"
                      : "先扫描，再查看明细"}
                  </span>
                </div>
              </>
            ) : scanPages && result ? (
              <>
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">YOUR SPACE, AT A GLANCE</span>
                    <h1>
                      {result.report.cancelled
                        ? "扫描已取消"
                        : "来看看，我们找到了什么。"}
                    </h1>
                    <p>
                      已读取 {result.report.files.length}{" "}
                      个项目。由你决定需要保留的内容。
                    </p>
                  </div>
                  <button
                    className="glass-button"
                    disabled={busy}
                    onClick={() => void scan()}
                  >
                    <RefreshCw size={15} />
                    重新扫描
                  </button>
                </div>
                <div className="summary-grid">
                  <button
                    className="summary-card green"
                    onClick={() => {
                      setReview(true);
                      setFilter("all");
                    }}
                  >
                    <div className="card-top">
                      <span>已扫描文件</span>
                      <TileIcon icon={HardDrive} color="green" />
                    </div>
                    <strong>{bytes(total)}</strong>
                    <div>
                      <span>
                        {result.report.files.filter((f) => f.directory).length
                          ? "另有整目录项目，大小未统计"
                          : "文件逻辑大小，并非可释放空间"}
                      </span>
                      <b>
                        查看明细 <ChevronRight size={15} />
                      </b>
                    </div>
                  </button>
                  <button
                    className="summary-card blue"
                    onClick={() => {
                      setReview(true);
                      setFilter("duplicates");
                    }}
                  >
                    <div className="card-top">
                      <span>重复文件</span>
                      <TileIcon icon={Copy} color="blue" />
                    </div>
                    <strong>
                      {result.duplicates_checked
                        ? result.duplicates.length
                        : "未检查"}{" "}
                      {result.duplicates_checked && <small>组</small>}
                    </strong>
                    <div>
                      <span>
                        {result.duplicates_checked
                          ? `${bytes(result.duplicates.reduce((sum, g) => sum + g.redundant_bytes, 0))} 冗余副本`
                          : "请使用重复文件工具运行检查"}
                      </span>
                      <b>
                        查看明细 <ChevronRight size={15} />
                      </b>
                    </div>
                  </button>
                  <button
                    className="summary-card rose"
                    onClick={() => {
                      setReview(true);
                      setFilter("similar");
                    }}
                  >
                    <div className="card-top">
                      <span>相似图片</span>
                      <TileIcon icon={Image} color="rose" />
                    </div>
                    <strong>
                      {result.similar_checked
                        ? result.similar.length
                        : "未检查"}{" "}
                      {result.similar_checked && <small>组</small>}
                    </strong>
                    <div>
                      <span>视觉相似不等于内容相同</span>
                      <b>
                        查看明细 <ChevronRight size={15} />
                      </b>
                    </div>
                  </button>
                </div>
                {page === "space" && result.space.length > 0 && (
                  <div className="space-panel">
                    <div className="panel-title">
                      <h3>空间分布</h3>
                      <span>选定文件夹的一级目录</span>
                    </div>
                    {result.space.slice(0, 12).map((node, index) => (
                      <button
                        key={node.path}
                        className="space-row"
                        onClick={() => {
                          setReview(true);
                          setQuery(node.path);
                        }}
                      >
                        <span className="space-label">
                          <FolderOpen size={17} />
                          {node.name}
                        </span>
                        <span className="space-bar">
                          <i
                            style={{
                              width: `${Math.max(2, (node.size / Math.max(total, 1)) * 100)}%`,
                              background: [
                                "#b46bfd",
                                "#68ccbf",
                                "#ee92bb",
                                "#8ba6fc",
                              ][index % 4],
                            }}
                          />
                        </span>
                        <b>{bytes(node.size)}</b>
                      </button>
                    ))}
                  </div>
                )}
                {(result.report.issues.length > 0 ||
                  result.report.truncated) && (
                  <details className="scan-issues">
                    <summary>
                      <CircleAlert size={15} />
                      扫描说明 · {result.report.issues.length} 条
                      {result.report.truncated ? " · 结果达到数量上限" : ""}
                    </summary>
                    {result.report.issues.map((issue, i) => (
                      <p key={i}>{issue}</p>
                    ))}
                  </details>
                )}
                <div className="result-action">
                  <ShieldCheck size={18} />
                  <p>尚未改动任何文件。</p>
                  <button
                    className="primary-button"
                    onClick={() => setReview(true)}
                  >
                    查看并选择项目 <ChevronRight size={17} />
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">
                      {current.english.toUpperCase()}
                    </span>
                    <h1>{current.name}</h1>
                    <p>{descriptions[page]}</p>
                  </div>
                  <TileIcon icon={current.icon} color={current.color} />
                </div>
                {page === "protection" && (
                  <div className="tool-grid">
                    <ToolCard
                      icon={ShieldCheck}
                      color="rose"
                      title="恶意软件扫描"
                      detail="使用本机 ClamAV 和病毒库扫描指定文件夹。当前支持检测，尚未实现隔离和实时防护。"
                      badge="部分实现"
                      action="选择文件夹并扫描"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          "ClamAV 扫描",
                          async () => {
                            const path = await chooseFolder();
                            return path
                              ? call<string>("malware_scan", { path })
                              : "";
                          },
                          setMessage,
                        )
                      }
                    />
                    <ToolCard
                      icon={LockKeyhole}
                      color="violet"
                      title="应用权限"
                      detail="前往 macOS 隐私与安全性，查看和调整相机、麦克风与文件访问权限。应用内权限管理尚未实现。"
                      badge="系统设置入口"
                      action="打开隐私设置"
                      onClick={() =>
                        void run("打开设置", () =>
                          call("open_settings", { section: "privacy" }),
                        )
                      }
                    />
                    <ToolCard
                      icon={Globe}
                      color="blue"
                      title="浏览器隐私"
                      detail="浏览记录、Cookie、最近使用列表和 Wi-Fi 记录的清理尚未实现。"
                      badge="未实现"
                    />
                  </div>
                )}
                {page === "performance" && (
                  <>
                    <SystemMonitor />
                    <div className="tool-grid">
                      {maintenance.map((item) => (
                        <ToolCard
                          key={item[0]}
                          icon={item[0] === "snapshots" ? HardDrive : Zap}
                          color="orange"
                          title={item[1]}
                          detail={item[2]}
                          badge="待 macOS 真机验收"
                          action="查看并执行"
                          disabled={busy}
                          onClick={() => setTask(item)}
                        />
                      ))}
                      <ToolCard
                        icon={Layers}
                        title="后台启动项"
                        detail="列出 LaunchAgents / LaunchDaemons 及失效路径；启停请在系统设置管理。"
                        badge="部分实现"
                        action="检查启动项"
                        disabled={busy}
                        onClick={() =>
                          void run(
                            "读取后台项目",
                            () => call<LaunchItem[]>("background_items"),
                            setLaunchItems,
                          )
                        }
                      />
                      <ToolCard
                        icon={AppWindow}
                        title="登录项管理"
                        detail="打开系统登录项设置；尚不在应用内修改其他软件的启动注册。"
                        badge="系统设置入口"
                        action="打开登录项"
                        onClick={() =>
                          void run("打开设置", () =>
                            call("open_settings", { section: "login" }),
                          )
                        }
                      />
                    </div>
                    {launchItems.length > 0 && (
                      <div className="data-panel">
                        {launchItems.map((item) => (
                          <div key={item.path}>
                            <strong>{item.label}</strong>
                            <span>
                              {item.broken
                                ? "可执行文件不存在"
                                : item.executable || "未声明可执行文件"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {page === "cloud" && (
                  <>
                    <div className="cloud-intro">
                      <Cloud size={64} strokeWidth={1} />
                      <h2>云端连接，尚未接入。</h2>
                      <p>
                        本阶段不会把本地同步文件删除当作云端清理。
                        <br />
                        云端文件枚举、取消同步和删除，需要各服务独立授权与验证。
                      </p>
                    </div>
                    <div className="cloud-providers">
                      {[
                        "iCloud Drive",
                        "Google Drive",
                        "OneDrive",
                        "Dropbox",
                      ].map((name) => (
                        <div key={name}>
                          <Cloud size={24} />
                          <strong>{name}</strong>
                          <span>未实现</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {page === "tools" && (
                  <div className="tool-grid">
                    {[
                      {
                        id: "duplicates",
                        icon: Copy,
                        title: "重复文件",
                        detail: "按文件内容核实重复副本，保留你需要的一份。",
                        click: () => {
                          setPage("clutter");
                          void scan("duplicates");
                        },
                      },
                      {
                        id: "similar",
                        icon: Image,
                        title: "相似图片",
                        detail: "比较 PNG、JPEG、WebP 的视觉指纹，供手动检查。",
                        click: () => {
                          setPage("clutter");
                          void scan("similar");
                        },
                      },
                      {
                        id: "downloads",
                        icon: Download,
                        title: "下载整理",
                        detail: "集中查看下载目录中的大文件与旧文件。",
                        click: () => {
                          setPage("clutter");
                          void scan("downloads");
                        },
                      },
                      {
                        id: "updater",
                        icon: RefreshCw,
                        title: "应用更新检查",
                        detail: "检查 Homebrew cask 应用；当前不自动安装更新。",
                        click: () =>
                          void run(
                            "检查 Homebrew 更新",
                            () => call<string>("check_updates"),
                            setMessage,
                          ),
                      },
                      {
                        id: "applications",
                        icon: AppWindow,
                        title: "应用卸载",
                        detail:
                          "查看应用与精确匹配的关联文件，选择后移入废纸篓。",
                        click: () => {
                          setPage("applications");
                          void scan("applications");
                        },
                      },
                    ]
                      .sort(
                        (a, b) =>
                          Number(favorites.includes(b.id)) -
                          Number(favorites.includes(a.id)),
                      )
                      .map((tool) => (
                        <ToolCard
                          key={tool.id}
                          icon={tool.icon}
                          title={tool.title}
                          detail={tool.detail}
                          action="打开工具"
                          disabled={busy}
                          onClick={tool.click}
                          favorite={favorites.includes(tool.id)}
                          onFavorite={() => favorite(tool.id)}
                        />
                      ))}
                    <ToolCard
                      icon={Mail}
                      title="邮件整理"
                      detail="Gmail 分类、归档、退订与批量清理尚未接入。"
                      badge="未实现"
                    />
                    <ToolCard
                      icon={Globe}
                      title="浏览器整理"
                      detail="独立 Chrome 扩展位于 browser-extension；支持重复标签审阅与休眠。"
                      badge="独立扩展"
                    />
                    <ToolCard
                      icon={Monitor}
                      title="屏幕清洁模式"
                      detail="多显示器遮罩和全局输入拦截尚未实现。"
                      badge="未实现"
                    />
                  </div>
                )}
                {page === "activity" &&
                  (history.length ? (
                    <div className="data-panel">
                      {[...history].reverse().map((event, index) => (
                        <div key={index}>
                          <span
                            className={
                              event.success ? "event-ok" : "event-fail"
                            }
                          >
                            {event.success ? (
                              <CheckCircle2 size={18} />
                            ) : (
                              <CircleAlert size={18} />
                            )}
                          </span>
                          <strong>
                            {event.path}
                            <small>
                              {new Date(event.timestamp_ms).toLocaleString()}
                            </small>
                          </strong>
                          <span>{event.message}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state dark">
                      <ActivityIcon size={43} />
                      <h2>从第一次整理开始</h2>
                      <p>文件操作结果会保存在本机。当前还没有操作记录。</p>
                    </div>
                  ))}
              </>
            )}
          </div>
        )}
        {busy && (
          <div className="busy-indicator" role="status">
            <RefreshCw size={16} className="spin" />
            {operation}…
            {operation === "正在扫描" && (
              <button
                onClick={() =>
                  void call("cancel_scan").catch((e) => setMessage(String(e)))
                }
              >
                取消扫描
              </button>
            )}
          </div>
        )}
      </main>
      {plan && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="trash-title"
          >
            <span className="modal-icon">
              <Trash2 size={27} />
            </span>
            <h2 id="trash-title">将 {plan.files.length} 个项目移到废纸篓？</h2>
            <p>可在 Finder 中恢复。移入废纸篓不会立即释放磁盘空间。</p>
            <ul className="plan-files">
              {plan.files.map((file) => (
                <li key={file.id}>
                  {file.directory && <FolderOpen size={15} />}
                  <span>{file.path}</span>
                </li>
              ))}
            </ul>
            <div className="modal-actions">
              <button onClick={() => setPlan(null)}>取消</button>
              <button
                className="primary-button"
                onClick={() => void executeTrash()}
              >
                确认移到废纸篓
              </button>
            </div>
          </section>
        </div>
      )}
      {task && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-title"
          >
            <span className="modal-icon orange">
              <Terminal size={27} />
            </span>
            <h2 id="task-title">{task[1]}</h2>
            <p>{task[2]}</p>
            <p>执行时由 macOS 请求管理员授权；取消授权不会继续执行。</p>
            <div className="modal-actions">
              <button onClick={() => setTask(null)}>取消</button>
              <button
                className="primary-button"
                onClick={() => {
                  const id = task[0];
                  setTask(null);
                  void run(
                    "执行系统维护",
                    () => call<string>("run_maintenance", { id }),
                    setMessage,
                  );
                }}
              >
                继续
              </button>
            </div>
          </section>
        </div>
      )}
      {showCoverage && (
        <div className="modal-backdrop">
          <section
            className="modal coverage-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="coverage-title"
          >
            <button
              className="modal-close"
              aria-label="关闭功能进度"
              onClick={() => setShowCoverage(false)}
            >
              <X size={20} />
            </button>
            <span className="eyebrow">INDEPENDENT & OPEN SOURCE</span>
            <h2 id="coverage-title">功能实现进度</h2>
            <p>
              以官方 5.x
              功能清单为参考。实现范围与验收状态分别记录，不等同于完整替代。
            </p>
            <div className="coverage-list">
              {features.map((feature) => (
                <div key={feature.id}>
                  <span>
                    <strong>{feature.name}</strong>
                    <small>{feature.note}</small>
                  </span>
                  <b className={`status-${feature.status}`}>
                    {
                      {
                        partial: "部分实现",
                        implemented: "已实现",
                        pending: "未实现",
                        excluded: "不适用",
                      }[feature.status]
                    }
                  </b>
                </div>
              ))}
            </div>
            <p className="modal-footnote">
              MIT 开源许可 · 无订阅或功能付费墙 · 非 MacPaw 官方产品
            </p>
          </section>
        </div>
      )}
      {showSettings && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
          >
            <button
              className="modal-close"
              aria-label="关闭扫描设置"
              onClick={() => setShowSettings(false)}
            >
              <X size={20} />
            </button>
            <span className="eyebrow">SCAN PREFERENCES</span>
            <h2 id="settings-title">忽略列表</h2>
            <p>
              在扫描明细中选择项目，再点击“以后忽略这些项目”。忽略子项目时，也会阻止清理包含它的整个文件夹。
            </p>
            {!native ? (
              <p>浏览器预览不读取或保存本机设置。</p>
            ) : ignored.length === 0 ? (
              <p>还没有添加忽略项目。</p>
            ) : (
              <ul className="ignore-list">
                {ignored.map((path) => (
                  <li key={path}>
                    <span>{path}</span>
                    <button
                      disabled={busy}
                      aria-label={`移除忽略 ${path}`}
                      onClick={() =>
                        void run(
                          "更新忽略列表",
                          () => call<string[]>("remove_ignore", { path }),
                          setIgnored,
                        )
                      }
                    >
                      <X size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function ToolCard({
  icon,
  title,
  detail,
  badge,
  action,
  onClick,
  color = "violet",
  disabled,
  favorite,
  onFavorite,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  badge?: string;
  action?: string;
  onClick?: () => void;
  color?: string;
  disabled?: boolean;
  favorite?: boolean;
  onFavorite?: () => void;
}) {
  return (
    <article className="tool-card">
      <div className="tool-top">
        <TileIcon icon={icon} color={color} />
        {onFavorite ? (
          <button
            className={`icon-button ${favorite ? "favorited" : ""}`}
            aria-label={`${favorite ? "取消收藏" : "收藏"}${title}`}
            onClick={onFavorite}
          >
            <Star size={17} fill={favorite ? "currentColor" : "none"} />
          </button>
        ) : (
          badge && <span className="tool-badge">{badge}</span>
        )}
      </div>
      <h3>{title}</h3>
      <p>{detail}</p>
      {action && (
        <button disabled={disabled} onClick={onClick} className="tool-link">
          {action}
          <ChevronRight size={15} />
        </button>
      )}
    </article>
  );
}
