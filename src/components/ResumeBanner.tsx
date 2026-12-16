import { Check, Trash2 } from "lucide-react";
import type { WorkoutDraft } from "@/types/domain";
import { BASE_PROGRAM_DAYS } from "@/data/program";
import { formatRelativeAgeId } from "@/lib/date";

interface ResumeBannerProps {
  draft: WorkoutDraft;
  onDiscard: () => void;
  onFinalizeStale?: () => void;
}

export function ResumeBanner({
  draft,
  onDiscard,
  onFinalizeStale,
}: ResumeBannerProps) {
  const day = BASE_PROGRAM_DAYS.find((d) => d.id === draft.dayId);
  const totalSlots = day?.slots.length ?? 1;
  const completedSlots = new Set(draft.loggedSets.map((l) => l.slotId)).size;
  const ageMs = Date.now() - new Date(draft.updatedAt).getTime();
  const isStale = ageMs > 24 * 60 * 60 * 1000;

  return (
    <div className="surface-ghost rounded-2xl px-3.5 py-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-white">
            {isStale ? "Draft sesi tersimpan (> 24 jam)" : "Sesi tertunda"}
          </div>
          <div className="mt-0.5 truncate text-xs tabular-nums text-white/60">
            {day?.title ?? draft.dayId} · {completedSlots}/{totalSlots} gerakan ·{" "}
            {draft.loggedSets.length} set · {formatRelativeAgeId(draft.updatedAt)}
          </div>
        </div>
        <button
          type="button"
          aria-label="Buang draft sesi"
          onClick={onDiscard}
          className="hit-44 shrink-0 rounded-xl px-2 py-1 text-xs font-medium text-white/55 hover:text-white"
        >
          <span className="inline-flex items-center gap-1">
            <Trash2 size={13} />
            <span>Buang</span>
          </span>
        </button>
      </div>

      {isStale && draft.loggedSets.length > 0 && onFinalizeStale && (
        <button
          type="button"
          onClick={onFinalizeStale}
          className="glass-btn-quiet h-10 min-h-[40px] w-full text-xs"
        >
          <Check size={13} />
          <span>Simpan sebagai sesi selesai</span>
        </button>
      )}
    </div>
  );
}
