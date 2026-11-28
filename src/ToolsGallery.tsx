import { useEffect, useRef, useState } from "react";
import {
  Search,
  X,
  Star,
  Copy,
  Image,
  Download,
  AppWindow,
  RefreshCw,
  Mail,
  Globe,
  Monitor,
  Sparkles,
  FolderOpen,
  HardDrive,
  Layers,
  LockKeyhole,
  Zap,
  PieChart,
  ChevronRight,
} from "lucide-react";
export const toolCatalog = [
  {
    id: "browser",
    title: "浏览器整理",
    text: "整理重复标签，让浏览器轻装运行。需安装独立扩展。",
    icon: Globe,
    color: "teal",
    badge: "独立扩展",
  },
  {
    id: "screen",
    title: "屏幕清洁模式",
    text: "锁定键盘并清洁屏幕。多屏与输入保护尚未实现。",
    icon: Monitor,
    color: "rose",
    pending: true,
  },
  {
    id: "email",
    title: "邮件整理",
    text: "分类、归档和退订。邮件服务尚未接入。",
    icon: Mail,
    color: "blue",
    pending: true,
  },
  {
    id: "ai",
    title: "AI 缓存",
    text: "查看 Hugging Face 模型缓存，按完整目录整理。",
    icon: Sparkles,
    color: "pink",
  },
  {
    id: "applications",
    title: "应用卸载",
    text: "一起查看应用与精确匹配的关联资源。",
    icon: AppWindow,
    color: "blue",
  },
  {
    id: "updater",
    title: "应用更新检查",
    text: "检查 Homebrew 管理的应用更新，不自动安装。",
    icon: RefreshCw,
    color: "blue",
  },
  {
    id: "permissions",
    title: "应用权限",
    text: "在 macOS 隐私设置中管理应用的访问权限。",
    icon: LockKeyhole,
    color: "rose",
    badge: "系统设置",
  },
  {
    id: "background",
    title: "后台启动项",
    text: "查看启动项目、关联程序及失效路径。",
    icon: Layers,
    color: "orange",
  },
  {
    id: "downloads",
    title: "下载整理",
    text: "查看一次性下载、大文件与旧文件，自己决定去留。",
    icon: Download,
    color: "teal",
  },
  {
    id: "duplicates",
    title: "重复文件",
    text: "通过内容逐字节核实副本，保留需要的一份。",
    icon: Copy,
    color: "teal",
  },
  {
    id: "similar",
    title: "相似图片",
    text: "比较 PNG、JPEG、WebP 视觉指纹，供手动审阅。",
    icon: Image,
    color: "rose",
  },
  {
    id: "space",
    title: "空间分析",
    text: "从目录分布看清空间用在哪里。",
    icon: PieChart,
    color: "violet",
  },
  {
    id: "cache",
    title: "用户缓存",
    text: "退出相关应用后，整理可以重新生成的缓存。",
    icon: HardDrive,
    color: "green",
  },
  {
    id: "xcode",
    title: "Xcode 构建数据",
    text: "查看项目的构建目录，清理前先确认不再使用。",
    icon: FolderOpen,
    color: "green",
  },
  {
    id: "dns",
    title: "刷新 DNS 缓存",
    text: "查看操作说明后，由系统请求管理员授权。",
    icon: Zap,
    color: "orange",
  },
];
export default function ToolsGallery({
  onOpen,
  busy,
}: {
  onOpen: (id: string) => void;
  busy: boolean;
}) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all");
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const value = JSON.parse(
        localStorage.getItem("cleanmac-favorites") || "[]",
      );
      return Array.isArray(value)
        ? value.filter(
            (id): id is string =>
              typeof id === "string" && toolCatalog.some((t) => t.id === id),
          )
        : [];
    } catch {
      return [];
    }
  });
  const [storageError, setStorageError] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (document.querySelector('[role="dialog"]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const matches = toolCatalog.filter(
    (t) =>
      (tab !== "favorites" || favorites.includes(t.id)) &&
      (tab !== "available" || !t.pending) &&
      `${t.title} ${t.text}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function favorite(id: string) {
    const next = favorites.includes(id)
      ? favorites.filter((v) => v !== id)
      : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem("cleanmac-favorites", JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  return (
    <section className="tools-gallery" aria-label="工具目录">
      <div className="tools-toolbar">
        <div className="segmented-control" aria-label="工具筛选">
          {[
            ["all", "全部工具"],
            ["favorites", `已收藏 · ${favorites.length}`],
            ["available", "可用工具"],
          ].map(([id, label]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="tool-search">
          <Search size={17} />
          <input
            ref={search}
            aria-label="搜索工具"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索工具…"
          />
          {query ? (
            <button aria-label="清除工具搜索" onClick={() => setQuery("")}>
              <X size={15} />
            </button>
          ) : (
            <kbd>⌘ F</kbd>
          )}
        </label>
      </div>
      {storageError && (
        <p role="status">收藏仅在本次窗口保留，无法写入本地设置。</p>
      )}
      <p className="tools-count">
        {matches.length} 个工具{query && ` · “${query}”`}
      </p>
      {!matches.length ? (
        <div className="empty-state dark">
          <Search size={34} />
          <h3>
            {tab === "favorites" && !query
              ? "把常用工具放在这里"
              : "没有找到这个工具"}
          </h3>
          <p>
            {tab === "favorites" && !query
              ? "点击工具卡片右上角的星标，下一次更快找到它。"
              : "试试“缓存”“应用”或“文件”。"}
          </p>
          <button
            className="glass-button"
            onClick={() => {
              setQuery("");
              setTab("all");
            }}
          >
            查看全部工具
          </button>
        </div>
      ) : (
        <div className="tool-grid gallery-grid">
          {matches.map((tool) => (
            <article
              className={`tool-card gallery-card ${tool.color} ${tool.pending ? "unavailable" : ""}`}
              key={tool.id}
            >
              <div className="tool-top">
                <span className={`tile-icon ${tool.color}`}>
                  <tool.icon size={25} strokeWidth={1.6} />
                </span>
                <button
                  className={`icon-button ${favorites.includes(tool.id) ? "favorited" : ""}`}
                  aria-label={`${favorites.includes(tool.id) ? "取消收藏" : "收藏"}${tool.title}`}
                  aria-pressed={favorites.includes(tool.id)}
                  onClick={() => favorite(tool.id)}
                >
                  <Star
                    size={17}
                    fill={favorites.includes(tool.id) ? "currentColor" : "none"}
                  />
                </button>
              </div>
              <h3>{tool.title}</h3>
              <p>{tool.text}</p>
              <div className="gallery-card-footer">
                <span>
                  {tool.pending ? "尚未实现" : tool.badge || "本地工具"}
                </span>
                <button
                  disabled={busy || tool.pending}
                  className="tool-link"
                  aria-label={`打开${tool.title}`}
                  onClick={() => onOpen(tool.id)}
                >
                  {tool.pending
                    ? "开发中"
                    : tool.id === "browser"
                      ? "了解使用方式"
                      : "打开"}
                  <ChevronRight size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
