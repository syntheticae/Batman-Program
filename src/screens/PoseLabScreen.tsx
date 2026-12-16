import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { EXERCISES } from "@/data/exercises";
import { ExerciseStage3D } from "@/components/three/ExerciseStage3D";

interface PoseLabScreenProps {
  onBack: () => void;
}

export function PoseLabScreen({ onBack }: PoseLabScreenProps) {
  const [selectedId, setSelectedId] = useState(EXERCISES[0].id);
  const active = EXERCISES.find((e) => e.id === selectedId) ?? EXERCISES[0];

  return (
    <div className="app-scroll-shell space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="liquid-glass-subtle flex h-10 w-10 items-center justify-center rounded-full"
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-white/50">
            Pose Lab · 3D Inspector
          </div>
          <h1 className="font-serif-hero text-[26px] leading-none">{active.name}</h1>
        </div>
      </div>

      <ExerciseStage3D
        posePresetId={active.posePresetId}
        primaryMuscles={active.primaryMuscles}
        secondaryMuscles={active.secondaryMuscles}
        height={290}
        label={active.tempo}
      />

      <div className="liquid-glass rounded-3xl p-4 space-y-2 text-xs text-white/75">
        <div className="font-semibold text-white">Panduan Form</div>
        {active.cues.map((c, idx) => (
          <div key={idx}>• {c}</div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {EXERCISES.map((ex) => (
          <button
            key={ex.id}
            type="button"
            onClick={() => setSelectedId(ex.id)}
            className={`rounded-2xl border px-3 py-2.5 text-left text-xs transition ${
              ex.id === active.id
                ? "border-white bg-white/15 font-semibold text-white"
                : "border-white/10 bg-white/[0.03] text-white/65"
            }`}
          >
            <div>{ex.name}</div>
            <div className="mt-0.5 text-[10px] text-white/40">{ex.posePresetId}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
