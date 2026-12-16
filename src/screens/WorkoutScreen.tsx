import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowLeftRight, Check, ChevronDown, ChevronUp, SkipForward } from "lucide-react";
import type {
  AppSettings,
  DiscomfortLevel,
  EquipmentMode,
  Exercise,
  ExerciseSwap,
  Session,
  SetLog,
} from "@/types/domain";
import { EXERCISES_BY_ID } from "@/data/exercises";
import { getProgramDayWithBlock, resolveSlotExerciseId } from "@/data/program";
import {
  findClosestPlateStep,
  formatWeightId,
  getPlateLadder,
} from "@/lib/engine/plates";
import { detectPR, evaluateNextTarget } from "@/lib/engine/progression";
import {
  cancelRestNotification,
  playToneChime,
  scheduleRestNotification,
  setKeepAwake,
  triggerHaptic,
} from "@/lib/platform";
import { ExerciseStage3D } from "@/components/three/ExerciseStage3D";
import { ExerciseSwapSheet } from "@/components/ExerciseSwapSheet";

interface WorkoutScreenProps {
  dayId: string;
  settings: AppSettings;
  permanentSwaps: ExerciseSwap[];
  historicalLogs: SetLog[];
  onFinishSession: (payload: {
    session: Session;
    newLogs: SetLog[];
    newSwaps: ExerciseSwap[];
  }) => Promise<void>;
  onCancel: () => void;
}

const MODE_LABEL: Record<EquipmentMode, string> = {
  adjustable_pair: "Sepasang DB",
  adjustable_single: "1 DB",
  short_barbell: "Bar Penghubung",
  fixed_pair: "3 kg Tetap",
  bodyweight: "Berat Badan",
};

export function WorkoutScreen({
  dayId,
  settings,
  permanentSwaps,
  historicalLogs,
  onFinishSession,
  onCancel,
}: WorkoutScreenProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [sessionId] = useState(() => `sess-${Date.now()}`);
  const [startedAt] = useState(() => new Date().toISOString());
  const [elapsedSec, setElapsedSec] = useState(0);

  const day = useMemo(
    () => getProgramDayWithBlock(dayId, settings.activeBlock),
    [dayId, settings.activeBlock],
  );

  const [slotIndex, setSlotIndex] = useState(0);
  const [sessionSwapsMap, setSessionSwapsMap] = useState<Record<string, string>>({});
  const [swapRecords, setSwapRecords] = useState<ExerciseSwap[]>([]);
  const [swapOpen, setSwapOpen] = useState(false);

  const currentSlot = day.slots[slotIndex] ?? day.slots[0];
  const currentExerciseId = resolveSlotExerciseId(
    currentSlot.slotId,
    currentSlot.defaultExerciseId,
    permanentSwaps,
    sessionSwapsMap,
  );
  const exercise = EXERCISES_BY_ID[currentExerciseId] ?? EXERCISES_BY_ID[currentSlot.defaultExerciseId];

  const [modeByEx, setModeByEx] = useState<Record<string, EquipmentMode>>({});
  const activeMode = modeByEx[exercise.id] ?? exercise.defaultMode;
  const ladder = useMemo(
    () => getPlateLadder(activeMode, settings.equipment),
    [activeMode, settings.equipment],
  );

  const prevSetsForExercise = useMemo(() => {
    const matching = historicalLogs.filter((l) => l.exerciseId === exercise.id);
    if (matching.length === 0) return [];
    const latestDate = matching.reduce((m, l) => (l.date > m ? l.date : m), matching[0].date);
    return matching
      .filter((l) => l.date === latestDate)
      .sort((a, b) => a.setNumber - b.setNumber);
  }, [historicalLogs, exercise.id]);

  const advice = useMemo(
    () =>
      evaluateNextTarget({
        exercise,
        lastWorkingSets: prevSetsForExercise,
        ladder,
      }),
    [exercise, prevSetsForExercise, ladder],
  );

  const [loggedSets, setLoggedSets] = useState<SetLog[]>([]);
  const currentExerciseLogged = loggedSets.filter((l) => l.exerciseId === exercise.id);
  const targetSetsCount = currentSlot.setsOverride ?? exercise.defaultSets;

  const [plateKg, setPlateKg] = useState<number>(advice.targetPlateKg);
  const [reps, setReps] = useState<number>(advice.targetReps[0]);
  const [discomfort, setDiscomfort] = useState<DiscomfortLevel>("nyaman");
  const [discomfortNote, setDiscomfortNote] = useState("");
  const [showForm, setShowForm] = useState(false);

  // Rest Timer
  const [restLeft, setRestLeft] = useState<number>(0);
  const [restTotal, setRestTotal] = useState<number>(0);
  const [summaryMode, setSummaryMode] = useState(false);
  const [sessionNotes, setSessionNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const closest = findClosestPlateStep(advice.targetPlateKg, ladder);
    setPlateKg(closest.plateKg);
    setReps(advice.targetReps[0]);
    setDiscomfort("nyaman");
    setDiscomfortNote("");
  }, [exercise.id, activeMode, advice.targetPlateKg, advice.targetReps, ladder]);

  useEffect(() => {
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (restLeft <= 0) {
      void setKeepAwake(false);
      return;
    }
    void setKeepAwake(true);
    const id = setInterval(() => {
      setRestLeft((r) => {
        if (r <= 1) {
          playToneChime(740, 220);
          void triggerHaptic("success");
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [restLeft > 0]);

  const currentStep = useMemo(() => findClosestPlateStep(plateKg, ladder), [plateKg, ladder]);
  const stepIdx = ladder.findIndex((s) => s.plateKg === currentStep.plateKg);

  const handleLogSet = async () => {
    const setNumber = currentExerciseLogged.length + 1;
    const draft: SetLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sessionId,
      date: todayIso,
      slotId: currentSlot.slotId,
      exerciseId: exercise.id,
      equipmentMode: activeMode,
      setNumber,
      plateKg: currentStep.plateKg,
      handleKg: currentStep.handleKg,
      totalKg: currentStep.totalKg,
      platesPerSide: currentStep.platesPerSide,
      handleUnknownAtLog: settings.equipment.handleEstimated,
      reps,
      discomfort,
      discomfortNote: discomfort !== "nyaman" ? discomfortNote.trim() || undefined : undefined,
      createdAt: new Date().toISOString(),
    };
    const pr = detectPR(draft, [...historicalLogs, ...loggedSets]);
    draft.isPR = pr.isPR;

    setLoggedSets((prev) => [...prev, draft]);
    await triggerHaptic(pr.isPR ? "success" : "medium");

    if (setNumber >= targetSetsCount && slotIndex < day.slots.length - 1) {
      // Auto start rest & advance next slot smoothly
      setRestTotal(exercise.restSec);
      setRestLeft(exercise.restSec);
      void scheduleRestNotification(exercise.restSec);
      setSlotIndex((i) => i + 1);
    } else if (setNumber >= targetSetsCount && slotIndex === day.slots.length - 1) {
      setSummaryMode(true);
    } else {
      setRestTotal(exercise.restSec);
      setRestLeft(exercise.restSec);
      void scheduleRestNotification(exercise.restSec);
    }
  };

  const handleSwapExercise = (
    toEx: Exercise,
    scope: "session" | "permanent",
    reason: string,
  ) => {
    setSessionSwapsMap((prev) => ({ ...prev, [currentSlot.slotId]: toEx.id }));
    setSwapRecords((prev) => [
      ...prev,
      {
        id: `swp-${Date.now()}`,
        slotId: currentSlot.slotId,
        fromExerciseId: exercise.id,
        toExerciseId: toEx.id,
        scope,
        reason,
        date: todayIso,
        sessionId,
      },
    ]);
  };

  const handleSaveWorkout = async () => {
    setSaving(true);
    try {
      await cancelRestNotification();
      await setKeepAwake(false);
      await triggerHaptic("success");
      await onFinishSession({
        session: {
          id: sessionId,
          date: todayIso,
          startedAt,
          finishedAt: new Date().toISOString(),
          dayId: day.id,
          dayTitle: day.title,
          durationSec: elapsedSec,
          blockPhase: settings.activeBlock,
          completed: true,
          notes: sessionNotes.trim() || undefined,
        },
        newLogs: loggedSets,
        newSwaps: swapRecords,
      });
    } finally {
      setSaving(false);
    }
  };

  const fmtTime = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  if (summaryMode) {
    const prCount = loggedSets.filter((l) => l.isPR).length;
    return (
      <div className="app-scroll-shell flex flex-col justify-between pb-8">
        <div className="space-y-4">
          <div className="text-[11px] uppercase tracking-[0.2em] text-white/50">
            Ringkasan Sesi
          </div>
          <h1 className="font-serif-hero text-[36px] leading-none text-white">
            Sesi Selesai
          </h1>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="liquid-glass rounded-2xl p-3 text-center">
              <div className="font-serif-hero tabular-nums text-3xl text-white">
                {loggedSets.length}
              </div>
              <div className="text-[11px] text-white/55">Total set</div>
            </div>
            <div className="liquid-glass rounded-2xl p-3 text-center">
              <div className="font-serif-hero tabular-nums text-3xl text-white">
                {fmtTime(elapsedSec)}
              </div>
              <div className="text-[11px] text-white/55">Durasi</div>
            </div>
            <div className="liquid-glass rounded-2xl p-3 text-center">
              <div className="font-serif-hero tabular-nums text-3xl text-white">{prCount}</div>
              <div className="text-[11px] text-white/55">PR baru</div>
            </div>
          </div>

          <div className="liquid-glass rounded-3xl p-4 space-y-2">
            <label className="block text-xs text-white/60">Catatan sesi (opsional)</label>
            <textarea
              rows={3}
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              placeholder="Mis. bahu nyaman, pompa bagus, atau catatan gerakan..."
              className="w-full rounded-2xl border border-white/15 bg-black/40 p-3 text-xs text-white placeholder:text-white/30"
            />
          </div>
        </div>

        <div className="space-y-2.5 pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveWorkout()}
            className="glass-btn-primary w-full"
          >
            <Check size={17} />
            <span>{saving ? "Menyimpan..." : "Simpan sesi"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSummaryMode(false)}
            className="glass-btn-quiet w-full"
          >
            Kembali ke latihan
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-scroll-shell space-y-3.5 pb-10">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            void cancelRestNotification();
            void setKeepAwake(false);
            onCancel();
          }}
          aria-label="Keluar latihan"
          className="liquid-glass-subtle flex h-10 w-10 items-center justify-center rounded-full"
        >
          <ArrowLeft size={18} />
        </button>

        <div className="text-center">
          <div className="tabular-nums text-xs font-semibold text-white">{fmtTime(elapsedSec)}</div>
          <div className="text-[10.5px] text-white/50">
            Gerakan {slotIndex + 1} / {day.slots.length}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSummaryMode(true)}
          className="glass-btn-quiet h-9 min-h-0 px-3.5 text-xs"
        >
          Selesai
        </button>
      </div>

      {/* Exercise Pills */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {day.slots.map((s, idx) => {
          const id = resolveSlotExerciseId(s.slotId, s.defaultExerciseId, permanentSwaps, sessionSwapsMap);
          const count = loggedSets.filter((l) => l.slotId === s.slotId).length;
          return (
            <button
              key={`${s.slotId}-${idx}`}
              type="button"
              onClick={() => setSlotIndex(idx)}
              className={`shrink-0 rounded-full border px-3 py-1 text-[11px] transition ${
                idx === slotIndex
                  ? "border-white bg-white text-black font-semibold"
                  : count >= (s.setsOverride ?? 3)
                    ? "border-white/30 bg-white/12 text-white"
                    : "border-white/12 bg-white/[0.03] text-white/60"
              }`}
            >
              {idx + 1}. {EXERCISES_BY_ID[id]?.name.split(" ")[0] ?? s.slotId} ({count}/{s.setsOverride ?? 3})
            </button>
          );
        })}
      </div>

      {/* Title + Swap button */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="font-serif-hero text-[28px] leading-tight text-white">
            {exercise.name}
          </h1>
          <div className="mt-0.5 text-xs text-white/55">
            Target {targetSetsCount}×{exercise.repRange[0]}–{exercise.repRange[1]} · Tempo {exercise.tempo} · RIR {exercise.rirTarget}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSwapOpen(true)}
          className="glass-btn-quiet shrink-0 h-9 min-h-0 px-3 text-xs"
        >
          <ArrowLeftRight size={13} />
          <span>Ganti gerakan</span>
        </button>
      </div>

      {/* 3D Animated Demo */}
      <ExerciseStage3D
        posePresetId={exercise.posePresetId}
        primaryMuscles={exercise.primaryMuscles}
        secondaryMuscles={exercise.secondaryMuscles}
        propOverride={
          activeMode === "short_barbell"
            ? "short_barbell"
            : activeMode === "bodyweight"
              ? "none"
              : undefined
        }
        height={215}
      />

      {/* Collapsible Form Guide */}
      <div className="liquid-glass-subtle rounded-2xl px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="flex w-full items-center justify-between text-xs font-medium text-white/85"
        >
          <span>Panduan form &amp; kesalahan umum</span>
          {showForm ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        {showForm && (
          <div className="mt-2.5 space-y-1.5 border-t border-white/10 pt-2 text-xs text-white/70">
            {exercise.cues.map((c, i) => (
              <div key={i}>• {c}</div>
            ))}
            <div className="pt-1 text-[11px] text-white/45">
              Hindari: {exercise.mistakes.join(" · ")}
            </div>
          </div>
        )}
      </div>

      {/* Previous & Progression Guidance */}
      <div className="liquid-glass-subtle rounded-2xl px-3.5 py-2.5 text-xs">
        <div className="flex items-center justify-between text-white/85">
          <span>
            Sebelumnya:{" "}
            {prevSetsForExercise[0]
              ? `Plat ${formatWeightId(prevSetsForExercise[0].plateKg)} × ${prevSetsForExercise[0].reps}`
              : "Sesi perdana gerakan ini"}
          </span>
          <span className="tabular-nums text-white/55">
            Set {currentExerciseLogged.length + 1} / {targetSetsCount}
          </span>
        </div>
        <div className="mt-1 text-[11px] text-white/55">{advice.message}</div>
      </div>

      {/* Equipment Mode Pills */}
      {exercise.allowedModes.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {exercise.allowedModes.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeByEx((prev) => ({ ...prev, [exercise.id]: m }))}
              className={`rounded-full border px-3 py-1 text-[11px] ${
                activeMode === m
                  ? "border-white bg-white text-black font-semibold"
                  : "border-white/15 text-white/65"
              }`}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      )}

      {/* Active Set Card OR Rest Timer */}
      {restLeft > 0 ? (
        <div className="liquid-glass rounded-[26px] p-5 text-center space-y-3">
          <div className="text-[11px] uppercase tracking-[0.2em] text-white/50">
            Istirahat Antar Set
          </div>
          <div className="relative mx-auto flex h-36 w-36 items-center justify-center">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="5"
              />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="#ffffff"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 52}
                strokeDashoffset={
                  2 * Math.PI * 52 * (1 - restLeft / Math.max(restTotal, 1))
                }
                style={{ transition: "stroke-dashoffset 500ms linear" }}
              />
            </svg>
            <div className="font-serif-hero tabular-nums absolute text-[44px] leading-none text-white">
              {fmtTime(restLeft)}
            </div>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setRestLeft((r) => Math.max(5, r - 15))}
              className="glass-btn-quiet h-9 min-h-0 px-3 text-xs"
            >
              -15 dtk
            </button>
            <button
              type="button"
              onClick={() => setRestLeft((r) => r + 15)}
              className="glass-btn-quiet h-9 min-h-0 px-3 text-xs"
            >
              +15 dtk
            </button>
            <button
              type="button"
              onClick={() => {
                setRestLeft(0);
                void cancelRestNotification();
              }}
              className="glass-btn-primary h-9 min-h-0 px-4 text-xs"
            >
              <SkipForward size={13} />
              <span>Lewati</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="liquid-glass rounded-[26px] p-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {/* Weight Stepper */}
            <div className="liquid-glass-subtle rounded-2xl p-2.5 text-center">
              <div className="text-[10.5px] uppercase tracking-wider text-white/50">
                Total Beban
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <button
                  type="button"
                  disabled={stepIdx <= 0}
                  onClick={() => stepIdx > 0 && setPlateKg(ladder[stepIdx - 1].plateKg)}
                  className="glass-btn-quiet h-8 w-8 min-h-0 shrink-0 px-0 text-sm disabled:opacity-30"
                >
                  −
                </button>
                <div className="font-serif-hero tabular-nums whitespace-nowrap text-[22px] leading-none text-white">
                  {activeMode === "bodyweight" ? "BW" : formatWeightId(currentStep.totalKg)}
                </div>
                <button
                  type="button"
                  disabled={stepIdx < 0 || stepIdx >= ladder.length - 1}
                  onClick={() =>
                    stepIdx < ladder.length - 1 && setPlateKg(ladder[stepIdx + 1].plateKg)
                  }
                  className="glass-btn-quiet h-8 w-8 min-h-0 shrink-0 px-0 text-sm disabled:opacity-30"
                >
                  +
                </button>
              </div>
              <div className="mt-1.5 text-[10px] leading-snug tabular-nums text-white/55">
                {activeMode === "bodyweight"
                  ? "Tanpa beban tambahan"
                  : `Plat ${formatWeightId(currentStep.plateKg)} (${currentStep.recipeText}) · Handle ${formatWeightId(currentStep.handleKg)}`}
              </div>
            </div>

            {/* Rep Stepper */}
            <div className="liquid-glass-subtle rounded-2xl p-2.5 text-center">
              <div className="text-[10.5px] uppercase tracking-wider text-white/50">
                Repetisi
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setReps((r) => Math.max(1, r - 1))}
                  className="glass-btn-quiet h-8 w-8 min-h-0 shrink-0 px-0 text-sm"
                >
                  −
                </button>
                <div className="font-serif-hero tabular-nums whitespace-nowrap text-[26px] leading-none text-white">
                  {reps}
                </div>
                <button
                  type="button"
                  onClick={() => setReps((r) => r + 1)}
                  className="glass-btn-quiet h-8 w-8 min-h-0 shrink-0 px-0 text-sm"
                >
                  +
                </button>
              </div>
              <div className="mt-1.5 text-[10px] leading-snug text-white/55">
                {exercise.allowFailure ? "Boleh sampai gagal" : `Sisakan RIR ${exercise.rirTarget}`}
              </div>
            </div>
          </div>

          {/* Joint Comfort Strip */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-white/55">
              <span>Kondisi sendi &amp; kenyamanan</span>
              {discomfort !== "nyaman" && (
                <button
                  type="button"
                  onClick={() => setSwapOpen(true)}
                  className="underline text-white"
                >
                  Ganti opsi setara →
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              {(
                [
                  ["nyaman", "Nyaman"],
                  ["sedikit_tidak_nyaman", "Agak aneh"],
                  ["nyeri", "Nyeri"],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDiscomfort(val)}
                  className={`rounded-xl border py-2 transition ${
                    discomfort === val
                      ? "border-white bg-white/15 font-semibold text-white"
                      : "border-white/10 text-white/60"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {discomfort !== "nyaman" && (
              <input
                type="text"
                value={discomfortNote}
                onChange={(e) => setDiscomfortNote(e.target.value)}
                placeholder="Bagian mana yang terasa kurang nyaman?"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/30"
              />
            )}
          </div>

          <button type="button" onClick={() => void handleLogSet()} className="glass-btn-primary w-full">
            <Check size={17} />
            <span>Selesai set {currentExerciseLogged.length + 1}</span>
          </button>
        </div>
      )}

      {/* Logged sets pills for current exercise */}
      {currentExerciseLogged.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {currentExerciseLogged.map((s) => (
            <span
              key={s.id}
              className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] tabular-nums text-white/80"
            >
              Set {s.setNumber}: {formatWeightId(s.totalKg)} × {s.reps}
              {s.isPR ? " · PR" : ""}
            </span>
          ))}
        </div>
      )}

      <ExerciseSwapSheet
        open={swapOpen}
        onClose={() => setSwapOpen(false)}
        slotId={currentSlot.slotId}
        currentExerciseId={exercise.id}
        onSelect={handleSwapExercise}
      />
    </div>
  );
}
