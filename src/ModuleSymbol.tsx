import { useId } from "react";
import {
  Monitor,
  HardDrive,
  ShieldCheck,
  Zap,
  AppWindow,
  FolderOpen,
  PieChart,
  Cloud,
  Grid2X2,
  Activity,
  type LucideIcon,
} from "lucide-react";
const shapes = new Map<LucideIcon, string>([
  [Monitor, "M10 11H54V42H10Z M27 42H37V51H27Z M20 52H44"],
  [HardDrive, "M15 13H49L55 43V51H9V43Z M10 42H54 M17 47H20 M25 47H28"],
  [
    ShieldCheck,
    "M32 7L52 15V31Q51 48 32 58Q13 48 12 31V15Z M22 31L29 38L43 23",
  ],
  [Zap, "M36 5L11 36H28L24 59L54 26H35Z"],
  [
    AppWindow,
    "M10 11H54V53H10Z M10 22H54 M17 17H18 M24 17H25 M22 43L32 28L42 43 M26 38H38",
  ],
  [FolderOpen, "M7 19V12H27L33 19H54V27H12L6 51H50L58 27H12"],
  [PieChart, "M29 8A24 24 0 1 0 56 35H29Z M36 6V28H58A24 24 0 0 0 36 6"],
  [Cloud, "M17 48C0 48 2 25 16 26C15 6 44 5 47 25C63 23 66 48 49 48Z"],
  [
    Grid2X2,
    "M10 10H27V27H10Z M37 10H54V27H37Z M10 37H27V54H10Z M37 37H54V54H37Z",
  ],
  [Activity, "M8 15H56V49H8Z M14 33H23L28 23L35 41L41 30H50"],
]);
export default function ModuleSymbol({ icon: Icon }: { icon: LucideIcon }) {
  const id = useId().replace(/:/g, "");
  const path = shapes.get(Icon);
  if (!path) return <Icon size={23} strokeWidth={1.7} />;
  return (
    <svg className="module-symbol" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-face`} x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".42" stopColor="#f7f3ff" />
          <stop offset="1" stopColor="#c6bddb" />
        </linearGradient>
      </defs>
      <path
        d={path}
        transform="translate(1 3)"
        fill="#20132f"
        stroke="#20132f"
        strokeWidth="3"
        opacity=".35"
        strokeLinejoin="round"
      />
      <path
        d={path}
        fill={`url(#${id}-face)`}
        fillRule="evenodd"
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
