import { useMemo } from "react";
import { getLocalWeekDates } from "@/lib/date";

interface WeekStripProps {
  sessionDates: string[];
  selectedDayId: string;
  onSelectDay?: (dayId: string) => void;
}

export function WeekStrip({ sessionDates, selectedDayId, onSelectDay }: WeekStripProps) {
  const doneSet = useMemo(() => new Set(sessionDates), [sessionDates]);
  const days = useMemo(() => getLocalWeekDates(), []);

  return (
    <div
      role="group"
      aria-label="Ringkasan latihan minggu ini"
      className="grid grid-cols-7 gap-1.5 pt-0.5"
    >
      {days.map((d) => {
        const done = doneSet.has(d.iso);
        const isSelected = d.dayId === selectedDayId;
        return (
          <button
            key={d.iso}
            type="button"
            onClick={() => onSelectDay?.(d.dayId)}
            aria-label={`${d.dayId.toUpperCase()} ${d.iso}${done ? " selesai" : d.isToday ? " hari ini" : ""}`}
            aria-pressed={isSelected}
            className={`hit-44 flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition ${
              isSelected ? "bg-white/[0.08]" : ""
            }`}
          >
            <span
              className={`text-xs font-semibold leading-none ${
                d.isToday
                  ? "text-white"
                  : done
                    ? "text-white/85"
                    : d.isFuture
                      ? "text-white/45"
                      : "text-white/55"
              }`}
            >
              {d.shortLabel}
            </span>
            <span
              className={`block w-full max-w-[26px] rounded-full transition-all ${
                d.isToday ? "h-1.5" : "h-1"
              }`}
              style={
                done
                  ? {
                      background:
                        "linear-gradient(90deg, rgba(255,255,255,0.8) 0%, #ffffff 100%)",
                      boxShadow: "0 0 10px rgba(255,255,255,0.28)",
                    }
                  : d.isToday
                    ? {
                        background: "rgba(255,255,255,0.34)",
                      }
                    : {
                        background: "rgba(255,255,255,0.10)",
                      }
              }
            />
          </button>
        );
      })}
    </div>
  );
}
