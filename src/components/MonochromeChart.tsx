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
  const H = 88;
  const toX = (i: number) =>
    points.length <= 1 ? W / 2 : 10 + (i / (points.length - 1)) * (W - 20);
  const toY = (v: number) => H - 10 - ((v - min) / span) * (H - 20);

  const polyline = points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`).join(" ");
  const avgLine = points
    .filter((p) => p.avg !== undefined)
    .map((p, i) => `${toX(i).toFixed(1)},${toY(p.avg!).toFixed(1)}`)
    .join(" ");

  return (
    <div className="liquid-glass rounded-[22px] p-4 space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-white">{title}</div>
          {subtitle ? <div className="text-[10.5px] text-white/50">{subtitle}</div> : null}
        </div>
        <div className="text-right">
          <div className="font-serif-hero tabular-nums text-[26px] leading-none text-white">
            {latest ? `${String(latest.value).replace(".", ",")} ${unit}` : "—"}
          </div>
          {points.length >= 2 && (
            <div className="text-[10.5px] tabular-nums text-white/55">
              {delta > 0 ? "+" : ""}
              {String(delta).replace(".", ",")} {unit} sejak awal
            </div>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
        {targetValue !== undefined && (
          <>
            <line
              x1={6}
              x2={W - 6}
              y1={toY(targetValue)}
              y2={toY(targetValue)}
              stroke="rgba(255,255,255,0.34)"
              strokeDasharray="4 4"
              strokeWidth={1}
            />
            <text
              x={W - 8}
              y={toY(targetValue) - 4}
              textAnchor="end"
              fill="rgba(255,255,255,0.55)"
              fontSize="9"
            >
              {targetLabel ?? `Target ${targetValue}`}
            </text>
          </>
        )}

        {points.length >= 2 && (
          <polyline
            fill="none"
            stroke="rgba(255,255,255,0.9)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
        )}

        {avgLine && points.length >= 2 && (
          <polyline
            fill="none"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth={1.3}
            strokeDasharray="3 3"
            points={avgLine}
          />
        )}

        {points.map((p, i) => (
          <circle
            key={`${p.date}-${i}`}
            cx={toX(i)}
            cy={toY(p.value)}
            r={i === points.length - 1 ? 3.8 : 2.3}
            fill={i === points.length - 1 ? "#ffffff" : "rgba(255,255,255,0.55)"}
          />
        ))}
      </svg>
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
  const startOffset = (firstDay.getDay() + 6) % 7; // Mon = 0
  const monthName = firstDay.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  const activeSet = new Set(sessionDates);

  const cells: (number | null)[] = [
    ...Array<null>(startOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="liquid-glass rounded-[22px] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold capitalize text-white">{monthName}</div>
          <div className="text-[10.5px] text-white/50">Konsistensi latihan (monokrom)</div>
        </div>
        <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] tabular-nums text-white/75">
          {sessionDates.length} sesi total
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] text-white/40">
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
                : "bg-white/[0.06] text-white/45 border border-white/10";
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
