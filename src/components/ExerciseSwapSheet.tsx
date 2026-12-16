import { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import type { Exercise } from "@/types/domain";
import { getAlternativesForSlot } from "@/data/exercises";
import { GlassSheet } from "./GlassSheet";

interface ExerciseSwapSheetProps {
  open: boolean;
  onClose: () => void;
  slotId: string;
  currentExerciseId: string;
  allowSessionScope?: boolean;
  onSelect: (toExercise: Exercise, scope: "session" | "permanent", reason: string) => void;
}

const SWAP_REASONS = [
  "Tidak nyaman / nyeri",
  "Tanpa meja / kursi",
  "Gerakan aneh / susah",
  "Pakai batang penghubung",
];

export function ExerciseSwapSheet({
  open,
  onClose,
  slotId,
  currentExerciseId,
  allowSessionScope = true,
  onSelect,
}: ExerciseSwapSheetProps) {
  const [reason, setReason] = useState(SWAP_REASONS[0]);
  const options = getAlternativesForSlot(slotId);

  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      title="Ganti Gerakan"
      subtitle="Opsi setara stimulus otot utama."
    >
      <div className="space-y-5">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {SWAP_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className={`shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-[11.5px] font-semibold transition ${
                reason === r
                  ? "segmented-btn-active"
                  : "pill-machined text-white/75"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div>
          {options.map((ex) => {
            const isCurrent = ex.id === currentExerciseId;
            return (
              <div key={ex.id} className="hairline-b py-3.5 last:border-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-white">{ex.name}</span>
                  {isCurrent && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-white/60">
                      <Check size={12} /> Aktif
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-white/45">{ex.equivalentNote}</p>
                {ex.flaggedUncomfortable && (
                  <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-white/80">
                    <AlertTriangle size={11} /> Riwayat tidak nyaman 13 Des
                  </div>
                )}

                {!isCurrent && (
                  <div className="mt-3 flex gap-2">
                    {allowSessionScope && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(ex, "session", reason);
                          onClose();
                        }}
                        className="glass-btn-quiet h-10 min-h-0 flex-1 rounded-[14px] text-xs"
                      >
                        Sesi ini
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(ex, "permanent", reason);
                        onClose();
                      }}
                      className="glass-btn-primary h-10 min-h-0 flex-1 rounded-[14px] text-xs"
                    >
                      Jadikan utama
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </GlassSheet>
  );
}
