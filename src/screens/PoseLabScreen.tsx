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
          className="glass-circle h-10 w-10 shrink-0 text-white"
        >
          <ArrowLeft size={17} />
        </button>
        <h1 className="font-serif-hero truncate text-[28px] leading-none text-white">
          {active.name}
        </h1>
      </div>

      <ExerciseStage3D
        posePresetId={active.posePresetId}
        primaryMuscles={active.primaryMuscles}
        secondaryMuscles={active.secondaryMuscles}
        height={350}
      />

      <div className="space-y-1 text-xs text-white/65">
        {active.cues.map((c, idx) => (
          <div key={idx}>• {c}</div>
        ))}
      </div>

      <div className="space-y-0.5 pt-2">
        {EXERCISES.map((ex) => (
          <button
            key={ex.id}
            type="button"
            onClick={() => setSelectedId(ex.id)}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition focus:outline-none ${
              ex.id === active.id
                ? "surface-ghost-strong font-semibold text-white"
                : "hairline-b rounded-none text-white/55 hover:text-white/85"
            }`}
          >
            <span className="truncate">{ex.name}</span>
            <span className="shrink-0 text-[10.5px] text-white/35">{ex.posePresetId}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
