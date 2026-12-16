import type { PlateStep } from "@/lib/engine/plates";
import { formatWeightId } from "@/lib/engine/plates";

interface PlateStackDiagramProps {
  step: PlateStep;
  compact?: boolean;
}

function plateHeight(w: number, compact: boolean): number {
  const scale = compact ? 0.72 : 1;
  if (w >= 2) return Math.round(46 * scale);
  if (w >= 1.5) return Math.round(37 * scale);
  return Math.round(30 * scale);
}

function plateWidth(w: number, compact: boolean): number {
  const scale = compact ? 0.78 : 1;
  if (w >= 2) return Math.round(14 * scale);
  if (w >= 1.5) return Math.round(12 * scale);
  return Math.round(11 * scale);
}

export function PlateStackDiagram({ step, compact = false }: PlateStackDiagramProps) {
  if (step.mode === "bodyweight") {
    return null;
  }

  const W = 320;
  const H = compact ? 46 : 68;
  const cy = H / 2;
  const isBarbell = step.mode === "short_barbell";
  const isFixed = step.mode === "fixed_pair";

  // Sort plates largest-inside to smallest-outside (realistic dumbbell loading)
  const plates = [...step.platesPerSide].sort((a, b) => b - a);
  const gap = compact ? 2 : 3;
  const gripHalf = isBarbell ? (compact ? 62 : 68) : compact ? 38 : 44;

  const renderSide = (dir: -1 | 1) => {
    let cursor = gripHalf;
    const collarW = compact ? 5 : 6;
    const collarH = compact ? 14 : 18;
    const elements: React.ReactNode[] = [];

    if (isFixed) {
      const bellW = compact ? 22 : 28;
      const bellH = compact ? 30 : 40;
      const x = dir === 1 ? W / 2 + cursor : W / 2 - cursor - bellW;
      elements.push(
        <g key={`fixed-${dir}`}>
          <rect
            x={x}
            y={cy - bellH / 2}
            width={bellW}
            height={bellH}
            rx={6}
            fill="url(#plateGrad)"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth={1}
          />
          <text
            x={x + bellW / 2}
            y={cy + 3.5}
            textAnchor="middle"
            fill="#09090b"
            fontSize={compact ? 9 : 11}
            fontWeight={700}
          >
            3
          </text>
        </g>,
      );
      return elements;
    }

    plates.forEach((p, idx) => {
      const pw = plateWidth(p, compact);
      const ph = plateHeight(p, compact);
      const x = dir === 1 ? W / 2 + cursor : W / 2 - cursor - pw;
      const isLargest = p >= 2;
      elements.push(
        <g key={`p-${dir}-${idx}`}>
          <rect
            x={x}
            y={cy - ph / 2}
            width={pw}
            height={ph}
            rx={3.5}
            fill={isLargest ? "url(#plateGrad)" : "url(#plateGradMid)"}
            stroke="rgba(255,255,255,0.3)"
            strokeWidth={0.8}
          />
          {!compact && (
            <text
              x={x + pw / 2}
              y={cy + 3}
              textAnchor="middle"
              fill={isLargest ? "#09090b" : "#f4f4f6"}
              fontSize={7.5}
              fontWeight={700}
            >
              {String(p).replace(".", ",")}
            </text>
          )}
        </g>,
      );
      cursor += pw + gap;
    });

    // Spinlock collar (mur pengunci)
    const cx = dir === 1 ? W / 2 + cursor + 1 : W / 2 - cursor - 1 - collarW;
    elements.push(
      <rect
        key={`collar-${dir}`}
        x={cx}
        y={cy - collarH / 2}
        width={collarW}
        height={collarH}
        rx={2}
        fill="rgba(255,255,255,0.52)"
      />,
    );

    return elements;
  };

  return (
    <div className={compact ? "flex items-center justify-between gap-2" : "space-y-2"}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={compact ? "h-10 w-full max-w-[215px]" : "h-[68px] w-full"}
        role="img"
        aria-label={`Susunan plat ${formatWeightId(step.totalKg)}: ${step.recipeText}`}
      >
        <defs>
          <linearGradient id="shaftGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d4d4d8" />
            <stop offset="50%" stopColor="#71717a" />
            <stop offset="100%" stopColor="#27272a" />
          </linearGradient>
          <linearGradient id="plateGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#c7c9d1" />
          </linearGradient>
          <linearGradient id="plateGradMid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3f3f46" />
            <stop offset="100%" stopColor="#18181b" />
          </linearGradient>
        </defs>

        {/* Main bar shaft */}
        <rect
          x={isBarbell ? 22 : 48}
          y={cy - (compact ? 2.5 : 3.5)}
          width={isBarbell ? W - 44 : W - 96}
          height={compact ? 5 : 7}
          rx={3}
          fill="url(#shaftGrad)"
        />

        {/* Center knurling grip / 40cm connector sleeve */}
        <rect
          x={W / 2 - (isBarbell ? 34 : 24)}
          y={cy - (compact ? 4 : 5.5)}
          width={isBarbell ? 68 : 48}
          height={compact ? 8 : 11}
          rx={3}
          fill={isBarbell ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.12)"}
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={0.75}
        />

        {renderSide(-1)}
        {renderSide(1)}
      </svg>

      {compact ? (
        <div className="min-w-0 text-right text-[11px] tabular-nums">
          <div className="truncate font-semibold text-white/85">{step.recipeText}</div>
          <div className="truncate text-[10px] text-white/45">
            Plat {formatWeightId(step.plateKg)} + {formatWeightId(step.handleKg)}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between text-xs tabular-nums text-white/55">
          <span>Susun per sisi: <strong className="text-white">{step.recipeText}</strong></span>
          <span>
            Plat {formatWeightId(step.plateKg)} · Handle {formatWeightId(step.handleKg)}
          </span>
        </div>
      )}
    </div>
  );
}
