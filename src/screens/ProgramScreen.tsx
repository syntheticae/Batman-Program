import { useEffect, useState } from "react";
import { ArrowLeftRight, Settings2, Sparkles } from "lucide-react";
import type { AppSettings, Exercise, ExerciseSwap } from "@/types/domain";
import { EXERCISES_BY_ID } from "@/data/exercises";
import { BASE_PROGRAM_DAYS, getProgramDayWithBlock, resolveSlotExerciseId } from "@/data/program";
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
    <div className="app-scroll-shell space-y-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-white/50">
            Arsitektur V-Taper · 7 Hari
          </div>
          <h1 className="font-serif-hero text-[34px] leading-none text-white">Program</h1>
        </div>
        <button
          type="button"
          onClick={() => setConfigOpen(true)}
          className="glass-btn-quiet h-10 min-h-0 shrink-0 whitespace-nowrap px-3.5 text-xs"
        >
          <Settings2 size={14} />
          <span>Alat &amp; Profil</span>
        </button>
      </header>

      {/* Block Switcher */}
      <div className="liquid-glass rounded-[22px] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-white/60">Fase Blok Latihan</span>
          <span className="text-white/85 capitalize font-medium">{settings.activeBlock}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-xs">
          {(
            [
              ["fondasi", "Fondasi (M1–4)"],
              ["progresi", "Progresi (M5–8)"],
              ["deload", "Deload (M9)"],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => void onUpdateSettings({ ...settings, activeBlock: id })}
              className={`rounded-xl border py-2 text-[11px] ${
                settings.activeBlock === id
                  ? "border-white bg-white font-semibold text-black"
                  : "border-white/12 text-white/65"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <p className="text-[11px] leading-relaxed text-white/55">
          Ekspektasi realistis tanpa bulky: ±0,25–0,5 kg otot/bln &amp; pinggang 89 → ±85 cm dalam
          8–16 minggu. Kaki dipertahankan ±6 set/mg agar tetap ramping.
        </p>
      </div>

      {/* 7-Day Program Cards */}
      <div className="space-y-2.5">
        {BASE_PROGRAM_DAYS.map((base) => {
          const day = getProgramDayWithBlock(base.id, settings.activeBlock);
          return (
            <div key={day.id} className="liquid-glass rounded-[22px] p-4 space-y-2.5">
              <div className="flex items-baseline justify-between">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-xs font-bold tracking-wider text-white/50">
                    {day.shortDay}
                  </span>
                  <span className="text-sm font-semibold text-white">{day.title}</span>
                </div>
                <span className="text-[11px] text-white/50">±{day.estMinutes} mnt</span>
              </div>

              {day.isRecovery && day.recoveryChecklist ? (
                <div className="space-y-1 text-xs text-white/70">
                  {day.recoveryChecklist.map((c, idx) => (
                    <div key={idx}>• {c}</div>
                  ))}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {day.slots.map((slot, idx) => {
                    const exId = resolveSlotExerciseId(
                      slot.slotId,
                      slot.defaultExerciseId,
                      permanentSwaps,
                    );
                    const ex = EXERCISES_BY_ID[exId] ?? EXERCISES_BY_ID[slot.defaultExerciseId];
                    return (
                      <div
                        key={`${day.id}-${slot.slotId}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-white">{ex.name}</div>
                          <div className="text-[10.5px] tabular-nums text-white/50">
                            {slot.setsOverride ?? ex.defaultSets}×{ex.repRange[0]}–{ex.repRange[1]}
                            {slot.supersetGroup ? ` · Superset ${slot.supersetGroup}` : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSwapTarget({ slotId: slot.slotId, currentId: ex.id })}
                          className="shrink-0 rounded-full border border-white/15 px-2.5 py-1 text-[10.5px] text-white/75"
                        >
                          <ArrowLeftRight size={11} className="inline mr-1" />
                          Opsi
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Equipment & Profile Sheet */}
      <GlassSheet
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title="Pengaturan Alat & Profil"
        subtitle="Ubah berat handle asli setelah ditimbang; log lama tetap aman."
      >
        <div className="space-y-4 text-xs">
          <div className="liquid-glass-subtle flex items-center justify-between rounded-2xl p-3.5">
            <div>
              <div className="text-white/60">1 handle halter + 2 mur</div>
              <div className="font-serif-hero tabular-nums text-2xl text-white">
                {formatWeightId(handleKg)} {estimated ? "(estimasi)" : "(terukur)"}
              </div>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setEstimated(false);
                  setHandleKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
                }}
                className="glass-btn-quiet h-9 w-9 min-h-0 px-0"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => {
                  setEstimated(false);
                  setHandleKg((v) => Math.min(3, Math.round((v + 0.05) * 100) / 100));
                }}
                className="glass-btn-quiet h-9 w-9 min-h-0 px-0"
              >
                +
              </button>
            </div>
          </div>

          <div className="liquid-glass-subtle flex items-center justify-between rounded-2xl p-3.5">
            <span className="text-white/75">Batang penghubung (40 cm)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRodKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100))}
                className="rounded-full border border-white/20 px-2.5 py-1"
              >
                −
              </button>
              <span className="tabular-nums text-white">{formatWeightId(rodKg)}</span>
              <button
                type="button"
                onClick={() => setRodKg((v) => Math.min(2, Math.round((v + 0.05) * 100) / 100))}
                className="rounded-full border border-white/20 px-2.5 py-1"
              >
                +
              </button>
            </div>
          </div>

          <label className="liquid-glass-subtle flex items-center justify-between rounded-2xl p-3.5">
            <span className="text-white/80">Pull-up bar tersedia</span>
            <input
              type="checkbox"
              checked={hasBar}
              onChange={(e) => setHasBar(e.target.checked)}
              className="h-4 w-4 accent-white"
            />
          </label>

          <div className="liquid-glass-subtle rounded-2xl p-3.5 space-y-2">
            <div className="text-white/60">Nilai gram per porsi protein tambahan</div>
            {presets.map((p, idx) => (
              <div key={p.id} className="flex items-center justify-between gap-2">
                <span className="text-white/80">{p.label}</span>
                <input
                  type="number"
                  value={p.grams}
                  onChange={(e) => {
                    const g = Math.max(1, Number(e.target.value) || 0);
                    setPresets((prev) =>
                      prev.map((item, j) => (j === idx ? { ...item, grams: g } : item)),
                    );
                  }}
                  className="w-16 rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-right text-white"
                />
              </div>
            ))}
          </div>

          <div className="liquid-glass-subtle rounded-2xl p-3 text-[11px] text-white/60">
            Protokol ukur terkunci: lengan {settings.protocol.armState ?? "-"} ({settings.protocol.armSide ?? "-"}), pinggang {settings.protocol.waistPoint ?? "-"}.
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
            <span>Buka Pose Lab (Inspeksi 34 Animasi 3D)</span>
          </button>

          <button type="button" onClick={() => void saveEquip()} className="glass-btn-primary w-full">
            Simpan pengaturan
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
