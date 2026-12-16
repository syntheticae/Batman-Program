import { ArrowLeftRight } from "lucide-react";
import type { Exercise } from "@/types/domain";
import { GlassSheet } from "./GlassSheet";
import { ExerciseStage3D } from "./three/ExerciseStage3D";

interface ExercisePreviewSheetProps {
  exercise: Exercise | null;
  setsOverride?: number;
  onClose: () => void;
  onSwap?: () => void;
}

export function ExercisePreviewSheet({
  exercise,
  setsOverride,
  onClose,
  onSwap,
}: ExercisePreviewSheetProps) {
  if (!exercise) return null;
  const setsCount = setsOverride ?? exercise.defaultSets;

  return (
    <GlassSheet
      open={Boolean(exercise)}
      onClose={onClose}
      title={exercise.name}
      subtitle={`${setsCount}×${exercise.repRange[0]}–${exercise.repRange[1]} · Tempo ${exercise.tempo} · RIR ${exercise.rirTarget}`}
    >
      <div className="space-y-4">
        <ExerciseStage3D
          posePresetId={exercise.posePresetId}
          primaryMuscles={exercise.primaryMuscles}
          secondaryMuscles={exercise.secondaryMuscles}
          tempoText={exercise.tempo}
          height={260}
        />

        <div className="space-y-2 text-xs">
          <div className="font-semibold text-white">3 Kunci Gerakan</div>
          {exercise.cues.map((c, i) => (
            <div key={i} className="leading-relaxed text-white/75">
              • {c}
            </div>
          ))}
        </div>

        <div className="space-y-1 text-xs text-white/55">
          <div className="font-semibold text-white/75">Hindari</div>
          <div>{exercise.mistakes.join(" · ")}</div>
        </div>

        {onSwap && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onSwap();
            }}
            className="glass-btn-quiet w-full"
          >
            <ArrowLeftRight size={14} />
            <span>Ganti gerakan ini</span>
          </button>
        )}
      </div>
    </GlassSheet>
  );
}
