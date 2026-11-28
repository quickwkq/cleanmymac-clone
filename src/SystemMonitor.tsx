import { useEffect, useState } from "react";
import {
  Cpu,
  MemoryStick,
  ArrowDownUp,
  HardDrive,
  CircleAlert,
} from "lucide-react";
import { call, native, bytes } from "./bridge";
interface Snapshot {
  cpu_percent: number;
  memory_total: number;
  memory_used: number;
  swap_used: number;
  uptime_seconds: number;
  download_per_second: number;
  upload_per_second: number;
  volumes: {
    name: string;
    mount: string;
    total: number;
    available: number;
    removable: boolean;
  }[];
}
export default function SystemMonitor() {
  const [sample, setSample] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!native) return;
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const value = await call<Snapshot>("system_snapshot");
        if (active) {
          setSample(value);
          setError("");
        }
      } catch (e) {
        if (active) setError(String(e));
      } finally {
        pending = false;
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);
  if (!native)
    return (
      <div className="monitor-unavailable">
        <Cpu size={17} />
        系统指标在桌面应用中实时读取，预览不显示模拟数值。
      </div>
    );
  if (error)
    return (
      <div className="monitor-unavailable">
        <CircleAlert size={17} />
        指标读取失败：{error}
      </div>
    );
  if (!sample)
    return <div className="monitor-unavailable">正在读取系统指标…</div>;
  return (
    <section className="monitor-panel" aria-label="系统监控">
      <div className="monitor-grid">
        <div>
          <Cpu size={19} />
          <span>CPU 使用率</span>
          <strong>
            {sample.cpu_percent.toFixed(1)}
            <small>%</small>
          </strong>
          <i>
            <b style={{ width: `${sample.cpu_percent}%` }} />
          </i>
        </div>
        <div>
          <MemoryStick size={19} />
          <span>内存使用</span>
          <strong>{bytes(sample.memory_used)}</strong>
          <small>
            共 {bytes(sample.memory_total)} · 交换 {bytes(sample.swap_used)}
          </small>
        </div>
        <div>
          <ArrowDownUp size={19} />
          <span>网络流量</span>
          <strong>
            {bytes(sample.download_per_second)}
            <small>/s ↓</small>
          </strong>
          <small>{bytes(sample.upload_per_second)}/s ↑ · 所有非回环接口</small>
        </div>
      </div>
      <div className="monitor-volumes">
        {sample.volumes
          .filter((v) => v.total > 0)
          .map((volume, index) => (
            <div key={`${volume.mount}-${index}`}>
              <HardDrive size={16} />
              <span>
                {volume.name || volume.mount}
                {volume.removable && " · 可移除"}
              </span>
              <b>
                可用 {bytes(volume.available)} / {bytes(volume.total)}
              </b>
            </div>
          ))}
      </div>
      <p>
        每 5 秒采样 · 启动 {Math.floor(sample.uptime_seconds / 3600)} 小时 ·
        不代表磁盘健康或温度
      </p>
    </section>
  );
}
