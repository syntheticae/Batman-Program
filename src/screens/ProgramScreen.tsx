import { useEffect, useState } from "react";
import { Settings2, Sparkles } from "lucide-react";
import type { AppSettings, Exercise, ExerciseSwap } from "@/types/domain";
import { EXERCISES_BY_ID } from "@/data/exercises";
import {
  BASE_PROGRAM_DAYS,
  getProgramDayWithBlock,
  resolveSlotExerciseId,
} from "@/data/program";
import { formatWeightId } from "@/lib/engine/plates";
import { ExerciseSwapSheet } from "@/components/ExerciseSwapSheet";
import { GlassSheet } from "@/components/GlassSheet";

interface ProgramScreenProps {
  settings: AppSettings;
  permanentSwaps: ExerciseSwap[];
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onSaveSwap: (swap: ExerciseSwap) => Promise<void>;
  onOpenPoseLab: () => void;
}

export function ProgramScreen({
  settings,
  permanentSwaps,
  onUpdateSettings,
  onSaveSwap,
  onOpenPoseLab,
}: ProgramScreenProps) {
  const [swapTarget, setSwapTarget] = useState<{ slotId: string; currentId: string } | null>(null);
  const [configOpen, setConfigOpen] = useState(false);

  const [handleKg, setHandleKg] = useState(settings.equipment.handleWithCollarsKg);
  const [estimated, setEstimated] = useState(settings.equipment.handleEstimated);
  const [rodKg, setRodKg] = useState(settings.equipment.connectorRodKg);
  const [hasBar, setHasBar] = useState(settings.equipment.hasPullUpBar);
  const [presets, setPresets] = useState(settings.proteinPresets);

  useEffect(() => {
    if (!configOpen) return;
    setHandleKg(settings.equipment.handleWithCollarsKg);
    setEstimated(settings.equipment.handleEstimated);
    setRodKg(settings.equipment.connectorRodKg);
    setHasBar(settings.equipment.hasPullUpBar);
    setPresets(settings.proteinPresets);
  }, [configOpen, settings]);

  const saveEquip = async () => {
    await onUpdateSettings({
      ...settings,
      equipment: {
        ...settings.equipment,
        handleWithCollarsKg: Math.max(0, Math.round(handleKg * 100) / 100),
        handleEstimated: estimated,
        connectorRodKg: Math.max(0, Math.round(rodKg * 100) / 100),
        hasPullUpBar: hasBar,
      },
      proteinPresets: presets,
    });
    setConfigOpen(false);
  };

  return (
    <div className="app-scroll-shell space-y-5">
      <header className="flex items-center justify-between gap-2">
        <h1 className="font-serif-hero text-[34px] leading-none text-white">Program</h1>
        <button
          type="button"
          onClick={() => setConfigOpen(true)}
          aria-label="Pengaturan alat & profil"
          className="glass-circle h-10 w-10 text-white/85"
        >
          <Settings2 size={17} />
        </button>
      </header>

      {/* Borderless 3-phase switcher */}
      <div className="surface-ghost grid grid-cols-3 rounded-full p-1 text-xs">
        {(
          [
            ["fondasi", "Fondasi"],
            ["progresi", "Progresi"],
            ["deload", "Deload"],
          ] as const
        ).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => void onUpdateSettings({ ...settings, activeBlock: id })}
            className={`rounded-full py-2 font-medium transition ${
              settings.activeBlock === id ? "bg-white text-black" : "text-white/55"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Borderless 7-day schedule */}
      <div className="space-y-6">
        {BASE_PROGRAM_DAYS.map((base) => {
          const day = getProgramDayWithBlock(base.id, settings.activeBlock);
          return (
            <section key={day.id} className="space-y-1">
              <div className="flex items-baseline justify-between pb-1">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-[11px] font-semibold tracking-wider text-white/40">
                    {day.shortDay}
                  </span>
                  <span className="font-serif-hero text-[22px] leading-none text-white">
                    {day.title}
                  </span>
                </div>
                <span className="text-[11px] tabular-nums text-white/40">±{day.estMinutes} mnt</span>
              </div>

              {day.isRecovery && day.recoveryChecklist ? (
                day.recoveryChecklist.map((c, idx) => (
                  <div
                    key={idx}
                    className="hairline-b truncate py-2 text-xs text-white/65 last:border-0"
                  >
                    {c}
                  </div>
                ))
              ) : (
                day.slots.map((slot, idx) => {
                  const exId = resolveSlotExerciseId(
                    slot.slotId,
                    slot.defaultExerciseId,
                    permanentSwaps,
                  );
                  const ex = EXERCISES_BY_ID[exId] ?? EXERCISES_BY_ID[slot.defaultExerciseId];
                  return (
                    <div
                      key={`${day.id}-${slot.slotId}-${idx}`}
                      className="hairline-b flex items-center justify-between gap-3 py-2.5 text-[13px] last:border-0"
                    >
                      <span className="truncate text-white/90">{ex.name}</span>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="tabular-nums text-xs text-white/45">
                          {slot.setsOverride ?? ex.defaultSets}×{ex.repRange[0]}–{ex.repRange[1]}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSwapTarget({ slotId: slot.slotId, currentId: ex.id })}
                          className="text-[11px] text-white/55 hover:text-white"
                        >
                          Ganti
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          );
        })}
      </div>

      {/* Equipment & Profile Sheet */}
      <GlassSheet
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title="Alat & Profil"
        subtitle="Berat handle bisa diubah kapan saja."
      >
        <div className="space-y-4 text-xs">
          <div className="hairline-b flex items-center justify-between pb-3.5">
            <div>
              <div className="text-white/50">1 handle + 2 mur</div>
              <div className="font-serif-hero tabular-nums text-2xl text-white">
                {formatWeightId(handleKg)}{" "}
                <span className="font-ui text-xs text-white/45">
                  {estimated ? "estimasi" : "terukur"}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setEstimated(false);
                  setHandleKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
                }}
                className="glass-circle h-9 w-9 text-base"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => {
                  setEstimated(false);
                  setHandleKg((v) => Math.min(3, Math.round((v + 0.05) * 100) / 100));
                }}
                className="glass-circle h-9 w-9 text-base"
              >
                +
              </button>
            </div>
          </div>

          <div className="hairline-b flex items-center justify-between pb-3.5">
            <span className="text-white/70">Batang penghubung (40 cm)</span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setRodKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100))}
                className="glass-circle h-7 w-7"
              >
                −
              </button>
              <span className="tabular-nums text-white">{formatWeightId(rodKg)}</span>
              <button
                type="button"
                onClick={() => setRodKg((v) => Math.min(2, Math.round((v + 0.05) * 100) / 100))}
                className="glass-circle h-7 w-7"
              >
                +
              </button>
            </div>
          </div>

          <div className="hairline-b flex items-center justify-between pb-3.5">
            <span className="text-white/80">Pull-up bar tersedia</span>
            <button
              type="button"
              role="switch"
              aria-checked={hasBar}
              aria-label="Pull-up bar tersedia"
              onClick={() => setHasBar((v) => !v)}
              className={`relative h-6 w-11 rounded-full transition-colors ${
                hasBar ? "bg-white" : "bg-white/15"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full transition-transform ${
                  hasBar ? "translate-x-5 bg-black" : "translate-x-0 bg-white/80"
                }`}
              />
            </button>
          </div>

          <div className="space-y-2 pb-1">
            <div className="text-white/50">Protein per porsi (gram)</div>
            {presets.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between gap-2">
                <span className="text-white/75">{p.label}</span>
                <input
                  type="number"
                  value={p.grams}
                  onChange={(e) => {
                    const g = Math.max(1, Number(e.target.value) || 0);
                    setPresets((prev) =>
                      prev.map((item, j) => (j === idx ? { ...item, grams: g } : item)),
                    );
                  }}
                  className="surface-ghost w-16 rounded-lg px-2 py-1 text-right text-white focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div className="text-[11px] text-white/45">
            Protokol: lengan {settings.protocol.armState ?? "-"} ({settings.protocol.armSide ?? "-"}) · pinggang {settings.protocol.waistPoint ?? "-"} · target pinggang ±85 cm (8–16 mg).
          </div>

          <button
            type="button"
            onClick={() => {
              setConfigOpen(false);
              onOpenPoseLab();
            }}
            className="glass-btn-quiet w-full"
          >
            <Sparkles size={14} />
            <span>Buka Pose Lab 3D</span>
          </button>

          <button type="button" onClick={() => void saveEquip()} className="glass-btn-primary w-full">
            Simpan
          </button>
        </div>
      </GlassSheet>

      {swapTarget && (
        <ExerciseSwapSheet
          open={true}
          onClose={() => setSwapTarget(null)}
          slotId={swapTarget.slotId}
          currentExerciseId={swapTarget.currentId}
          allowSessionScope={false}
          onSelect={(toEx: Exercise, _scope, reason) => {
            void onSaveSwap({
              id: `swp-${Date.now()}`,
              slotId: swapTarget.slotId,
              fromExerciseId: swapTarget.currentId,
              toExerciseId: toEx.id,
              scope: "permanent",
              reason,
              date: new Date().toISOString().slice(0, 10),
            });
          }}
        />
      )}
    </div>
  );
}
