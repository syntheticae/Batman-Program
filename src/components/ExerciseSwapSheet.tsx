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
  "Tidak nyaman / nyeri sendi",
  "Tidak ada meja atau kursi tumpuan",
  "Gerakan terasa aneh / susah",
  "Variasi menggunakan batang penghubung",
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
      title="Pilih Gerakan Setara"
      subtitle="Stimulus otot utama tetap sama, disesuaikan kenyamanan & alat rumah."
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-white/50">
            Alasan pergantian (tercatat untuk laporan AI)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SWAP_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={`rounded-full border px-3 py-1.5 text-[11px] transition ${
                  reason === r
                    ? "border-white bg-white text-black font-semibold"
                    : "border-white/15 bg-white/5 text-white/75"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {options.map((ex) => {
            const isCurrent = ex.id === currentExerciseId;
            return (
              <div
                key={ex.id}
                className={`rounded-[20px] border p-3.5 ${
                  isCurrent
                    ? "border-white/55 bg-white/10"
                    : "border-white/12 bg-white/[0.03]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{ex.name}</span>
                      {isCurrent && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-2 py-0.5 text-[10px] text-white">
                          <Check size={10} /> Aktif
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-white/65">
                      {ex.equivalentNote}
                    </p>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                  {!ex.requiresBench && (
                    <span className="rounded-full border border-white/15 px-2 py-0.5 text-white/70">
                      Tanpa bangku
                    </span>
                  )}
                  {ex.usesConnectorRod && (
                    <span className="rounded-full border border-white/15 px-2 py-0.5 text-white/70">
                      Batang penghubung 40 cm
                    </span>
                  )}
                  {ex.flaggedUncomfortable && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-2 py-0.5 text-white">
                      <AlertTriangle size={10} /> Riwayat tidak nyaman 13 Des
                    </span>
                  )}
                </div>

                {!isCurrent && (
                  <div className="mt-3 flex gap-2">
                    {allowSessionScope && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(ex, "session", reason);
                          onClose();
                        }}
                        className="glass-btn-quiet flex-1 h-9 min-h-0 text-xs"
                      >
                        Sesi ini saja
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(ex, "permanent", reason);
                        onClose();
                      }}
                      className="glass-btn-primary flex-1 min-h-9 h-9 px-3 whitespace-nowrap text-xs"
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
