import {
  Sparkles,
  Check,
  FolderOpen,
  AppWindow,
  PieChart,
  HardDrive,
  ShieldCheck,
} from "lucide-react";
export default function ModuleArtwork({
  page,
  scanning = false,
}: {
  page: string;
  scanning?: boolean;
}) {
  return (
    <div
      className={`module-art art-${page} ${scanning ? "is-scanning" : ""}`}
      aria-hidden="true"
    >
      <div className="art-aura" />
      {page === "clutter" ? (
        <div className="folder-sculpture">
          <div className="folder-paper paper-back" />
          <div className="folder-paper paper-front" />
          <div className="folder-cover">
            <FolderOpen size={70} strokeWidth={1} />
          </div>
          <span className="art-badge">
            <Check size={23} />
          </span>
        </div>
      ) : page === "applications" ? (
        <div className="app-sculpture">
          <div className="app-tile tile-back">
            <AppWindow size={55} />
          </div>
          <div className="app-tile tile-middle">
            <Sparkles size={62} />
          </div>
          <div className="app-tile tile-front">
            <AppWindow size={74} strokeWidth={1} />
          </div>
        </div>
      ) : page === "space" ? (
        <div className="lens-sculpture">
          <div className="lens-disc">
            <PieChart size={112} strokeWidth={0.8} />
          </div>
          <div className="lens-handle" />
          <span className="art-badge">
            <HardDrive size={24} />
          </span>
        </div>
      ) : (
        <div className="computer-sculpture">
          <div className="computer">
            <div className="computer-screen">
              {page === "cleanup" ? (
                <HardDrive size={86} strokeWidth={1} />
              ) : (
                <Sparkles size={86} strokeWidth={1} />
              )}
              <div className="shine" />
            </div>
            <div className="computer-chin">
              <Sparkles size={17} />
            </div>
            <div className="computer-neck" />
            <div className="computer-foot" />
          </div>
          {page === "cleanup" && <div className="art-brush" />}
          <span className="art-badge">
            <ShieldCheck size={25} />
          </span>
        </div>
      )}
      <span className="art-spark spark-one">✧</span>
      <span className="art-spark spark-two">✦</span>
      <span className="art-spark spark-three">✧</span>
    </div>
  );
}
