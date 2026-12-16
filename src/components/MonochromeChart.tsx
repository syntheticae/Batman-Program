import { useId } from "react";

interface ChartPoint {
  date: string;
  value: number;
  avg?: number;
}

interface MonochromeChartProps {
  title: string;
  subtitle?: string;
  unit: string;
  points: ChartPoint[];
  targetValue?: number;
  targetLabel?: string;
}

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export function MonochromeChart({
  title,
  subtitle,
  unit,
  points,
  targetValue,
  targetLabel,
}: MonochromeChartProps) {
  const gradId = useId();
  const latest = points[points.length - 1];
  const first = points[0];
  const delta = latest && first ? Math.round((latest.value - first.value) * 10) / 10 : 0;

  const vals = points.flatMap((p) => (p.avg !== undefined ? [p.value, p.avg] : [p.value]));
  if (targetValue !== undefined) vals.push(targetValue);
  const min = vals.length ? Math.min(...vals) - 1 : 0;
  const max = vals.length ? Math.max(...vals) + 1 : 100;
  const span = Math.max(max - min, 0.5);

  const W = 320;
  const H = 64;
  const toX = (i: number) =>
    points.length <= 1 ? W / 2 : 4 + (i / (points.length - 1)) * (W - 8);
  const toY = (v: number) => H - 6 - ((v - min) / span) * (H - 12);

  const coords = points.map((p, i) => ({ x: toX(i), y: toY(p.value) }));
  const linePath = buildSmoothPath(coords);
  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${H} L ${coords[0].x.toFixed(1)} ${H} Z`
      : "";

  const avgCoords = points
    .map((p, i) => (p.avg !== undefined ? { x: toX(i), y: toY(p.avg) } : null))
    .filter((c): c is { x: number; y: number } => Boolean(c));
  const avgPath = buildSmoothPath(avgCoords);

  // Target rail progress for single-point target metrics (e.g. Waist 90 -> 88.9 -> target 85 cm)
  const targetGap =
    latest && targetValue !== undefined
      ? Math.round((latest.value - targetValue) * 10) / 10
      : null;
  const waistProgressPct =
    latest && targetValue !== undefined
      ? Math.max(
          8,
          Math.min(
            100,
            Math.round(((Math.max(latest.value + 3, 91) - latest.value) / Math.max(Math.max(latest.value + 3, 91) - targetValue, 1)) * 100),
          ),
        )
      : 0;

  return (
    <div className="hairline-b py-4 space-y-2.5">
      {/* Preserved header layout: left title + subtitle/target, right Instrument Serif current value */}
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-white">{title}</div>
          {subtitle ? (
            <div className="truncate text-[11px] text-white/45">{subtitle}</div>
          ) : null}
        </div>
        <div className="shrink-0 text-right">
          <div className="font-serif-hero tabular-nums whitespace-nowrap text-[28px] leading-none text-white">
            {latest ? `${String(latest.value).replace(".", ",")} ${unit}` : "—"}
          </div>
          {points.length >= 2 && (
            <div className="text-[10.5px] tabular-nums text-white/45">
              {delta > 0 ? "+" : ""}
              {String(delta).replace(".", ",")} {unit}
            </div>
          )}
        </div>
      </div>

      {/* When < 2 measurements: sleek compact target rail / baseline bar (ZERO weird lonely dots!) */}
      {points.length < 2 ? (
        targetValue !== undefined && latest ? (
          <div className="space-y-1.5 pt-0.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${waistProgressPct}%`,
                  background: "linear-gradient(90deg, rgba(255,255,255,0.45) 0%, #ffffff 100%)",
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[10.5px] tabular-nums text-white/40">
              <span>
                {targetGap !== null && targetGap > 0
                  ? `${String(targetGap).replace(".", ",")} ${unit} menuju ${targetLabel ?? targetValue}`
                  : "Target tercapai"}
              </span>
              <span>Baseline {latest.date.slice(5)}</span>
            </div>
          </div>
        ) : latest ? (
          <div className="flex items-center justify-between pt-0.5 text-[10.5px] tabular-nums text-white/38">
            <span>Baseline tercatat ({latest.date.slice(5)})</span>
            <span>Kurva aktif mulai catatan ke-2</span>
          </div>
        ) : null
      ) : (
        /* Smooth monochrome gradient area curve (ZERO dot clutter) */
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {targetValue !== undefined && (
            <>
              <line
                x1={4}
                x2={W - 4}
                y1={toY(targetValue)}
                y2={toY(targetValue)}
                stroke="rgba(255,255,255,0.24)"
                strokeDasharray="3 4"
                strokeWidth={1}
              />
              <text
                x={W - 4}
                y={toY(targetValue) - 4}
                textAnchor="end"
                fill="rgba(255,255,255,0.45)"
                fontSize="9"
              >
                {targetLabel ?? `Target ${targetValue}`}
              </text>
            </>
          )}

          {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}

          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#ffffff"
              strokeWidth={1.85}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {avgPath && (
            <path
              d={avgPath}
              fill="none"
              stroke="rgba(255,255,255,0.36)"
              strokeWidth={1.2}
              strokeDasharray="3 3"
            />
          )}
        </svg>
      )}
    </div>
  );
}

/** Dot-matrix technical progress bar inspired by Reference #2 */
export function DotMatrixBar({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  const dots = 16;
  const filled = Math.round(Math.min(1, value / Math.max(max, 1)) * dots);
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
      <span className="truncate text-white/75">{label}</span>
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="flex gap-1" aria-hidden="true">
          {Array.from({ length: dots }).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 w-1.5 rounded-[1px] ${
                i < filled ? "bg-white" : "bg-white/14"
              }`}
            />
          ))}
        </div>
        <span className="w-10 text-right tabular-nums text-[11px] text-white/55">
          {value} set
        </span>
      </div>
    </div>
  );
}

interface HeatmapProps {
  sessionDates: string[];
  setCountsByDate: Record<string, number>;
}

export function MonochromeHeatmap({ sessionDates, setCountsByDate }: HeatmapProps) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;
  const monthName = firstDay.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  const activeSet = new Set(sessionDates);

  const cells: (number | null)[] = [
    ...Array<null>(startOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="pt-4 space-y-3">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-semibold capitalize text-white">{monthName}</span>
        <span className="text-xs tabular-nums text-white/45">{sessionDates.length} sesi</span>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] text-white/35">
        {["S", "S", "R", "K", "J", "S", "M"].map((d, i) => (
          <div key={i}>{d}</div>
        ))}
        {cells.map((dayNum, idx) => {
          if (dayNum === null) return <div key={`e-${idx}`} />;
          const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
          const count = setCountsByDate[iso] ?? 0;
          const hasSession = activeSet.has(iso);
          const isWorkout = count > 0;
          const isRecovery = !isWorkout && hasSession;

          return (
            <div
              key={iso}
              style={
                isWorkout
                  ? {
                      background: "linear-gradient(180deg, #ffffff 0%, #d4d6df 100%)",
                      boxShadow:
                        "inset 0 1px 0 #ffffff, 0 4px 12px -2px rgba(255, 255, 255, 0.25)",
                    }
                  : isRecovery
                    ? {
                        background:
                          "linear-gradient(180deg, rgba(255,255,255,0.86) 0%, rgba(255,255,255,0.52) 100%)",
                        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.9)",
                      }
                    : undefined
              }
              className={`flex aspect-square items-center justify-center rounded-xl text-[11px] tabular-nums ${
                isWorkout || isRecovery
                  ? "font-bold text-[#09090b]"
                  : "bg-white/[0.045] text-white/35"
              }`}
            >
              {dayNum}
            </div>
          );
        })}
      </div>
    </div>
  );
}
