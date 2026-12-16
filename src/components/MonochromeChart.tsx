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

export function MonochromeChart({
  title,
  subtitle,
  unit,
  points,
  targetValue,
  targetLabel,
}: MonochromeChartProps) {
  const latest = points[points.length - 1];
  const first = points[0];
  const delta = latest && first ? Math.round((latest.value - first.value) * 10) / 10 : 0;

  const vals = points.flatMap((p) => (p.avg !== undefined ? [p.value, p.avg] : [p.value]));
  if (targetValue !== undefined) vals.push(targetValue);
  const min = vals.length ? Math.min(...vals) - 1 : 0;
  const max = vals.length ? Math.max(...vals) + 1 : 100;
  const span = Math.max(max - min, 0.5);

  const W = 320;
  const H = 68;
  const toX = (i: number) =>
    points.length <= 1 ? W / 2 : 8 + (i / (points.length - 1)) * (W - 16);
  const toY = (v: number) => H - 8 - ((v - min) / span) * (H - 16);

  const polyline = points
    .map((p, i) => `${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`)
    .join(" ");
  const avgLine = points
    .filter((p) => p.avg !== undefined)
    .map((p, i) => `${toX(i).toFixed(1)},${toY(p.avg!).toFixed(1)}`)
    .join(" ");

  return (
    <div className="hairline-b py-4 space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-white">{title}</div>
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

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
        {targetValue !== undefined && (
          <>
            <line
              x1={4}
              x2={W - 4}
              y1={toY(targetValue)}
              y2={toY(targetValue)}
              stroke="rgba(255,255,255,0.28)"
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

        {points.length >= 2 && (
          <polyline
            fill="none"
            stroke="#ffffff"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
        )}

        {avgLine && points.length >= 2 && (
          <polyline
            fill="none"
            stroke="rgba(255,255,255,0.38)"
            strokeWidth={1.2}
            strokeDasharray="3 3"
            points={avgLine}
          />
        )}

        {points.map((p, i) => (
          <circle
            key={`${p.date}-${i}`}
            cx={toX(i)}
            cy={toY(p.value)}
            r={i === points.length - 1 ? 3.5 : 2}
            fill={i === points.length - 1 ? "#ffffff" : "rgba(255,255,255,0.45)"}
          />
        ))}
      </svg>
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
        <span className="text-sm font-medium capitalize text-white">{monthName}</span>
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
          const bg =
            count >= 12
              ? "bg-white text-black font-bold"
              : hasSession || count > 0
                ? "bg-white/45 text-white font-semibold"
                : "bg-white/[0.045] text-white/35";
          return (
            <div
              key={iso}
              className={`flex aspect-square items-center justify-center rounded-lg text-[11px] tabular-nums ${bg}`}
            >
              {dayNum}
            </div>
          );
        })}
      </div>
    </div>
  );
}
