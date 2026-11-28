import { useEffect, useRef, useState } from "react";
import { ScanLine, ShieldCheck, FolderSearch, X } from "lucide-react";
export default function ScanProgress({
  stage,
  cancelling,
  onCancel,
}: {
  stage: "selecting" | "scanning";
  cancelling: boolean;
  onCancel: () => void;
}) {
  const [seconds, setSeconds] = useState(0);
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => previous?.focus();
  }, []);
  return (
    <section
      ref={dialog}
      className="scan-experience"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-title"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape" && stage === "scanning" && !cancelling)
          onCancel();
        if (e.key === "Tab") {
          e.preventDefault();
          const button = dialog.current?.querySelector<HTMLButtonElement>(
            "button:not(:disabled)",
          );
          (button || dialog.current)?.focus();
        }
      }}
    >
      <div
        className={`scan-orbit ${cancelling ? "stopping" : ""}`}
        aria-hidden="true"
      >
        <span />
        <span />
        <span />
        <div>
          <ScanLine size={48} strokeWidth={1.2} />
        </div>
      </div>
      <span className="eyebrow">TAKING A CLOSER LOOK</span>
      <h2 id="scan-title">
        {stage === "selecting"
          ? "选择要查看的文件夹"
          : cancelling
            ? "正在结束扫描…"
            : "正在仔细查看你的文件…"}
      </h2>
      <p>
        {stage === "selecting"
          ? "在系统选择器中选择文件夹，或取消返回。"
          : cancelling
            ? "等待当前操作结束，已读取的结果会保留。"
            : "读取文件信息并完成内容分析。你可以随时取消。"}
      </p>
      <div className="scan-live-line">
        <FolderSearch size={17} />
        <span>{stage === "selecting" ? "等待文件夹选择" : "正在分析"}</span>
        <time>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </time>
      </div>
      <p className="scan-privacy">
        <ShieldCheck size={15} />
        此过程只读取文件，不执行清理
      </p>
      <button
        className="glass-button"
        disabled={stage === "selecting" || cancelling}
        onClick={onCancel}
      >
        <X size={16} />
        {cancelling ? "正在取消" : "取消扫描"}
      </button>
    </section>
  );
}
