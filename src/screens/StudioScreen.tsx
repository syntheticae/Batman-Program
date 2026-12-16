import { useMemo, useState } from "react";
import type { AppSettings, EquipmentMode, MuscleGroup } from "@/types/domain";
import { EXERCISES } from "@/data/exercises";
import { formatWeightId, getPlateLadder } from "@/lib/engine/plates";
import { ExerciseStage3D } from "@/components/three/ExerciseStage3D";
import { PlateStackDiagram } from "@/components/PlateStackDiagram";

interface StudioScreenProps {
  settings: AppSettings;
}

type MuscleFilter = "all" | "shoulders" | "arms" | "back" | "chest" | "legs" | "core";

const FILTERS: { id: MuscleFilter; label: string; muscles: MuscleGroup[] }[] = [
  { id: "all", label: "Semua", muscles: [] },
  { id: "shoulders", label: "Bahu", muscles: ["deltoid_ant", "deltoid_lat", "deltoid_post"] },
  { id: "arms", label: "Lengan", muscles: ["biceps", "brachialis", "triceps"] },
  { id: "back", label: "Punggung", muscles: ["lats", "upper_back"] },
  { id: "chest", label: "Dada", muscles: ["chest"] },
  { id: "legs", label: "Kaki", muscles: ["quads", "hamstrings", "glutes"] },
  { id: "core", label: "Core", muscles: ["core"] },
];

export function StudioScreen({ settings }: StudioScreenProps) {
  const [tab, setTab] = useState<"library" | "plates">("library");
  const [filter, setFilter] = useState<MuscleFilter>("all");
  const [selectedExId, setSelectedExId] = useState(EXERCISES[0].id);

  // Interactive 20 kg plate calculator state
  const [calcMode, setCalcMode] = useState<EquipmentMode>("adjustable_pair");
  const ladder = useMemo(
    () => getPlateLadder(calcMode, settings.equipment),
    [calcMode, settings.equipment],
  );
  const [selectedStepIdx, setSelectedStepIdx] = useState(5);

  const activeStep =
    ladder[Math.min(selectedStepIdx, Math.max(0, ladder.length - 1))] ?? ladder[0];

  const filteredExercises = useMemo(() => {
    if (filter === "all") return EXERCISES;
    const set = new Set(FILTERS.find((f) => f.id === filter)?.muscles ?? []);
    return EXERCISES.filter(
      (ex) =>
        ex.primaryMuscles.some((m) => set.has(m)) || ex.secondaryMuscles.some((m) => set.has(m)),
    );
  }, [filter]);

  const activeEx =
    filteredExercises.find((e) => e.id === selectedExId) ??
    filteredExercises[0] ??
    EXERCISES[0];

  return (
    <div className="app-scroll-shell space-y-4">
      <header className="flex items-baseline justify-between gap-2">
        <h1 className="font-serif-hero text-[34px] leading-none text-white">Studio 3D</h1>
        <span className="text-xs tabular-nums text-white/45">
          {tab === "library" ? `${filteredExercises.length} gerakan` : "Set 20 kg"}
        </span>
      </header>

      <div className="segmented-track grid-cols-2 text-xs">
        <button
          type="button"
          onClick={() => setTab("library")}
          className={`segmented-btn hit-44 ${tab === "library" ? "segmented-btn-active" : ""}`}
        >
          Pustaka 3D
        </button>
        <button
          type="button"
          onClick={() => setTab("plates")}
          className={`segmented-btn hit-44 ${tab === "plates" ? "segmented-btn-active" : ""}`}
        >
          Kalkulator Plat
        </button>
      </div>

      {tab === "library" ? (
        <div className="space-y-3.5">
          {/* Muscle filter strip */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`hit-44 shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  filter === f.id ? "segmented-btn-active" : "pill-machined text-white/75"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <ExerciseStage3D
            posePresetId={activeEx.posePresetId}
            primaryMuscles={activeEx.primaryMuscles}
            secondaryMuscles={activeEx.secondaryMuscles}
            tempoText={activeEx.tempo}
            height={305}
          />

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif-hero truncate text-[24px] leading-none text-white">
                {activeEx.name}
              </h2>
              <span className="shrink-0 tabular-nums text-xs text-white/45">
                {activeEx.defaultSets}×{activeEx.repRange[0]}–{activeEx.repRange[1]}
              </span>
            </div>
            <div className="space-y-0.5 text-xs text-white/60">
              {activeEx.cues.map((c, i) => (
                <div key={i}>• {c}</div>
              ))}
            </div>
          </div>

          <div className="space-y-0.5 pt-1">
            {filteredExercises.map((ex) => {
              const isSelected = ex.id === activeEx.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setSelectedExId(ex.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition focus:outline-none ${
                    isSelected
                      ? "surface-ghost-strong font-semibold text-white"
                      : "hairline-b rounded-none text-white/60 hover:text-white/90"
                  }`}
                >
                  <span className="truncate">{ex.name}</span>
                  <span className="shrink-0 tabular-nums text-xs text-white/55">
                    Tempo {ex.tempo}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Equipment mode selector */}
          <div className="segmented-track grid-cols-3 text-xs">
            {(
              [
                ["adjustable_pair", "Sepasang DB"],
                ["adjustable_single", "1 DB"],
                ["short_barbell", "Bar 40 cm"],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setCalcMode(m);
                  setSelectedStepIdx(Math.min(4, getPlateLadder(m, settings.equipment).length - 1));
                }}
                className={`segmented-btn hit-44 ${calcMode === m ? "segmented-btn-active" : ""}`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {activeStep && (
            <div className="space-y-4">
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-xs text-white/50">Total beban terpasang</div>
                  <div className="font-serif-hero tabular-nums text-[44px] leading-none text-white">
                    {formatWeightId(activeStep.totalKg)}
                  </div>
                </div>
                <div className="text-right text-xs tabular-nums text-white/55">
                  <div>Plat: <strong className="text-white">{formatWeightId(activeStep.plateKg)}</strong></div>
                  <div>
                    Handle:{" "}
                    <strong className="text-white">{formatWeightId(activeStep.handleKg)}</strong>
                  </div>
                </div>
              </div>

              <div className="surface-ghost rounded-2xl px-4 py-4">
                <PlateStackDiagram step={activeStep} />
              </div>

              {/* Tappable plate ladder */}
              <div className="space-y-2">
                <div className="text-xs text-white/50">
                  Pilih langkah tangga plat (4×2 · 4×1,5 · 4×1,25 kg)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {ladder.map((step, idx) => {
                    const active = idx === Math.min(selectedStepIdx, ladder.length - 1);
                    return (
                      <button
                        key={`${step.mode}-${step.plateKg}`}
                        type="button"
                        onClick={() => setSelectedStepIdx(idx)}
                        className={`flex flex-col items-start rounded-2xl px-3 py-2.5 text-left transition ${
                          active ? "segmented-btn-active" : "pill-machined text-white"
                        }`}
                      >
                        <span className="font-serif-hero tabular-nums text-[22px] leading-none">
                          {formatWeightId(step.totalKg)}
                        </span>
                        <span
                          className={`mt-1 truncate text-xs tabular-nums ${
                            active ? "text-black/70" : "text-white/55"
                          }`}
                        >
                          {step.recipeText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
