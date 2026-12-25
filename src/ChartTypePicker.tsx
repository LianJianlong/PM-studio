import { translateUiValue as __ui } from "./i18n";
import { chartTypes } from "./ReportDesigner";

const chartHints: Record<string, string> = {
  bar: "分类数值对比",
  horizontalBar: "长标签横向对比",
  ranking: "自动排序排行",
  line: "连续趋势变化",
  area: "趋势与累计体量",
  pie: "各部分占比分布",
  donut: "占比与中心焦点",
  rose: "半径放大差异对比",
  treemap: "区块面积占比",
  scatter: "双指标相关性分布",
  radar: "多维度均衡对比",
  funnel: "阶段转化递减",
  gauge: "目标达成进度",
};

function ChartThumb({ type }: { type: string }) {
  switch (type) {
    case "bar":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <line x1="8" y1="41" x2="76" y2="41" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
          <rect x="13" y="21" width="10" height="20" rx="2" fill="#0f9e91" />
          <rect x="29" y="11" width="10" height="30" rx="2" fill="#4779d3" />
          <rect x="45" y="16" width="10" height="25" rx="2" fill="#38bdf8" />
          <rect x="61" y="7" width="10" height="34" rx="2" fill="#34d399" />
        </svg>
      );
    case "horizontalBar":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <line x1="14" y1="6" x2="14" y2="42" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
          <rect x="14" y="8" width="42" height="7" rx="2" fill="#0f9e91" />
          <rect x="14" y="18" width="58" height="7" rx="2" fill="#4779d3" />
          <rect x="14" y="28" width="32" height="7" rx="2" fill="#f3b84d" />
          <rect x="14" y="38" width="48" height="5" rx="2" fill="#38bdf8" />
        </svg>
      );
    case "ranking":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <rect x="10" y="7" width="64" height="7" rx="3.5" fill="currentColor" fillOpacity="0.08" />
          <rect x="10" y="7" width="60" height="7" rx="3.5" fill="#0f9e91" />
          <rect x="10" y="17" width="64" height="7" rx="3.5" fill="currentColor" fillOpacity="0.08" />
          <rect x="10" y="17" width="46" height="7" rx="3.5" fill="#1ea8a8" />
          <rect x="10" y="27" width="64" height="7" rx="3.5" fill="currentColor" fillOpacity="0.08" />
          <rect x="10" y="27" width="33" height="7" rx="3.5" fill="#38bdf8" />
          <rect x="10" y="37" width="64" height="7" rx="3.5" fill="currentColor" fillOpacity="0.08" />
          <rect x="10" y="37" width="20" height="7" rx="3.5" fill="#60a5fa" />
        </svg>
      );
    case "line":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <line x1="8" y1="40" x2="76" y2="40" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
          <path d="M10 34 C22 18, 30 28, 42 16 C54 6, 62 22, 74 10" fill="none" stroke="#0f9e91" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="10" cy="34" r="3" fill="#0f9e91" />
          <circle cx="28" cy="24" r="3" fill="#4779d3" />
          <circle cx="46" cy="14" r="3" fill="#0f9e91" />
          <circle cx="62" cy="18" r="3" fill="#4779d3" />
          <circle cx="74" cy="10" r="3" fill="#38bdf8" />
        </svg>
      );
    case "area":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <path d="M10 34 C22 18, 32 28, 44 15 C56 5, 64 20, 74 10 L74 41 L10 41 Z" fill="#0f9e91" fillOpacity="0.22" />
          <path d="M10 34 C22 18, 32 28, 44 15 C56 5, 64 20, 74 10" fill="none" stroke="#0f9e91" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="8" y1="41" x2="76" y2="41" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
        </svg>
      );
    case "pie":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <circle cx="42" cy="24" r="17" fill="#4779d3" />
          <path d="M42 24 L42 7 A17 17 0 0 1 58.2 29.3 Z" fill="#0f9e91" />
          <path d="M42 24 L58.2 29.3 A17 17 0 0 1 32 37.8 Z" fill="#f3b84d" />
          <path d="M42 24 L32 37.8 A17 17 0 0 1 26.5 17 Z" fill="#8c62bd" />
        </svg>
      );
    case "donut":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <circle cx="42" cy="24" r="14" fill="none" stroke="#0f9e91" strokeWidth="7" strokeDasharray="36 88" strokeDashoffset="0" />
          <circle cx="42" cy="24" r="14" fill="none" stroke="#4779d3" strokeWidth="7" strokeDasharray="26 88" strokeDashoffset="-38" />
          <circle cx="42" cy="24" r="14" fill="none" stroke="#f3b84d" strokeWidth="7" strokeDasharray="22 88" strokeDashoffset="-66" />
        </svg>
      );
    case "rose":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <path d="M42 24 L42 5 A19 19 0 0 1 59 15 Z" fill="#0f9e91" />
          <path d="M42 24 L59 15 A15 15 0 0 1 55 34 Z" fill="#4779d3" />
          <path d="M42 24 L55 34 A12 12 0 0 1 35 35 Z" fill="#f3b84d" />
          <path d="M42 24 L35 35 A16 16 0 0 1 26 20 Z" fill="#8c62bd" />
          <path d="M42 24 L26 20 A14 14 0 0 1 42 10 Z" fill="#e46b73" />
          <circle cx="42" cy="24" r="4.5" fill="var(--surface, #fff)" />
        </svg>
      );
    case "treemap":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <rect x="8" y="6" width="38" height="36" rx="3" fill="#0f9e91" />
          <rect x="48" y="6" width="28" height="19" rx="3" fill="#4779d3" />
          <rect x="48" y="27" width="15" height="15" rx="3" fill="#f3b84d" />
          <rect x="65" y="27" width="11" height="15" rx="3" fill="#8c62bd" />
        </svg>
      );
    case "scatter":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <line x1="10" y1="40" x2="76" y2="40" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
          <line x1="10" y1="7" x2="10" y2="40" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
          <circle cx="20" cy="31" r="3.5" fill="#0f9e91" />
          <circle cx="29" cy="22" r="4.5" fill="#4779d3" fillOpacity="0.85" />
          <circle cx="40" cy="28" r="3" fill="#f3b84d" />
          <circle cx="49" cy="14" r="4.5" fill="#0f9e91" fillOpacity="0.85" />
          <circle cx="60" cy="19" r="3.5" fill="#8c62bd" />
          <circle cx="69" cy="10" r="4" fill="#38bdf8" />
        </svg>
      );
    case "radar":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <polygon points="42,6 60,18 53,39 31,39 24,18" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.2" />
          <polygon points="42,13 52,20 48,33 36,33 32,20" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" />
          <polygon points="42,9 56,21 49,36 33,34 27,19" fill="#0f9e91" fillOpacity="0.28" stroke="#0f9e91" strokeWidth="2" />
        </svg>
      );
    case "funnel":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <polygon points="12,7 72,7 64,16 20,16" fill="#0f9e91" />
          <polygon points="21,18 63,18 56,27 28,27" fill="#4779d3" />
          <polygon points="29,29 55,29 49,38 35,38" fill="#38bdf8" />
          <polygon points="36,40 48,40 45,45 39,45" fill="#f3b84d" />
        </svg>
      );
    case "gauge":
      return (
        <svg viewBox="0 0 84 48" className="ctp-svg" aria-hidden="true">
          <path d="M18 36 A24 24 0 1 1 66 36" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="6" strokeLinecap="round" />
          <path d="M18 36 A24 24 0 0 1 59 16" fill="none" stroke="#0f9e91" strokeWidth="6" strokeLinecap="round" />
          <line x1="42" y1="33" x2="54" y2="19" stroke="#4779d3" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="42" cy="33" r="3.5" fill="#0f9e91" />
        </svg>
      );
    default:
      return null;
  }
}

export default function ChartTypePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="ctp-wrapper">
      <input type="hidden" name="chartType" value={value} />
      <div className="ctp-grid" role="radiogroup" aria-label={__ui("图表类型")}>
        {chartTypes.map(([id, name]) => {
          const selected = value === id;
          return (
            <button
              type="button"
              key={id}
              role="radio"
              aria-checked={selected}
              className={`ctp-item ${selected ? "is-selected" : ""}`}
              onClick={() => onChange(id)}
            >
              <ChartThumb type={id} />
              <strong className="ctp-name">{__ui(name)}</strong>
              <span className="ctp-hint">{__ui(chartHints[id] || "")}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
