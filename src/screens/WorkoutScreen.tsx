import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowLeftRight, Check, Flame, Info, SkipForward, X } from "lucide-react";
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
import { GlassSheet } from "@/components/GlassSheet";
import { PlateStackDiagram } from "@/components/PlateStackDiagram";

const WARMUP_STEPS = [
  "Putar bahu & arm circles (30 dtk)",
  "Tarik skapula / band pull-apart (15×)",
  "Putar pergelangan & siku (20 dtk)",
  "1 set pemanasan ringan 50% beban",
];

interface WorkoutScreenProps {
  dayId: string;
  sessionDate?: string;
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
  short_barbell: "Bar 40 cm",
  fixed_pair: "3 kg Tetap",
  bodyweight: "Berat Badan",
};

function shortExerciseLabel(name: string): string {
  const cleaned = name
    .replace(/\([^)]*\)/g, "")
    .replace(/^(Standing|Seated|Floor|Kneeling|Leaning|Short-Barbell|Two-Arm|One-Arm)\s+/i, "")
    .replace(/^DB\s+/i, "")
    .trim();
  const words = cleaned.split(/\s+/);
  return words.slice(0, 2).join(" ") || name;
}

export function WorkoutScreen({
  dayId,
  sessionDate,
  settings,
  permanentSwaps,
  historicalLogs,
  onFinishSession,
  onCancel,
}: WorkoutScreenProps) {
  const realTodayIso = new Date().toISOString().slice(0, 10);
  const todayIso = sessionDate ?? realTodayIso;
  const isBackdated = todayIso !== realTodayIso;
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
  const [infoOpen, setInfoOpen] = useState(false);
  const [warmupOpen, setWarmupOpen] = useState(false);
  const [warmupDone, setWarmupDone] = useState<boolean[]>([false, false, false, false]);
  const [warmupDismissed, setWarmupDismissed] = useState(false);

  const currentSlot = day.slots[slotIndex] ?? day.slots[0];
  const currentExerciseId = resolveSlotExerciseId(
    currentSlot.slotId,
    currentSlot.defaultExerciseId,
    permanentSwaps,
    sessionSwapsMap,
  );
  const exercise =
    EXERCISES_BY_ID[currentExerciseId] ?? EXERCISES_BY_ID[currentSlot.defaultExerciseId];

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

  const cycleMode = () => {
    if (exercise.allowedModes.length <= 1) return;
    const i = exercise.allowedModes.indexOf(activeMode);
    const next = exercise.allowedModes[(i + 1) % exercise.allowedModes.length];
    setModeByEx((prev) => ({ ...prev, [exercise.id]: next }));
    void triggerHaptic("selection");
  };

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
        <div className="space-y-7 pt-4">
          <h1 className="font-serif-hero text-[38px] leading-none text-white">Sesi Selesai</h1>
          <div className="grid grid-cols-3 gap-4 py-2">
            <div>
              <div className="font-serif-hero tabular-nums text-[40px] leading-none text-white">
                {loggedSets.length}
              </div>
              <div className="mt-1 text-xs text-white/45">Set</div>
            </div>
            <div>
              <div className="font-serif-hero tabular-nums text-[40px] leading-none text-white">
                {fmtTime(elapsedSec)}
              </div>
              <div className="mt-1 text-xs text-white/45">Durasi</div>
            </div>
            <div>
              <div className="font-serif-hero tabular-nums text-[40px] leading-none text-white">
                {prCount}
              </div>
              <div className="mt-1 text-xs text-white/45">PR</div>
            </div>
          </div>

          <textarea
            rows={3}
            value={sessionNotes}
            onChange={(e) => setSessionNotes(e.target.value)}
            placeholder="Catatan singkat sesi ini (opsional)..."
            className="surface-ghost w-full rounded-2xl p-4 text-xs text-white placeholder:text-white/30 focus:outline-none"
          />
        </div>

        <div className="space-y-2.5 pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveWorkout()}
            className="glass-btn-primary w-full"
          >
            <Check size={16} />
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
    <div className="app-scroll-shell flex flex-col justify-between pb-7">
      {/* Top Floating Bar — Ref #1 minimal telemetry */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            void cancelRestNotification();
            void setKeepAwake(false);
            onCancel();
          }}
          aria-label="Keluar latihan"
          className="glass-circle h-10 w-10 text-white"
        >
          <X size={17} />
        </button>

        <button
          type="button"
          onClick={() => setSummaryMode(true)}
          className="tabular-nums text-xs font-medium tracking-wide text-white/75"
        >
          {isBackdated ? `${todayIso.slice(5)} · ` : ""}
          {fmtTime(elapsedSec)} · {slotIndex + 1}/{day.slots.length} · Selesai
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSwapOpen(true)}
            aria-label="Ganti gerakan"
            className="glass-circle h-10 w-10 text-white/85"
          >
            <ArrowLeftRight size={16} />
          </button>
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            aria-label="Panduan form"
            className="glass-circle h-10 w-10 text-white/85"
          >
            <Info size={16} />
          </button>
        </div>
      </div>

      {/* 2-Minute Pre-Set Shoulder Warm-up Trigger (auto hides once dismissed or first set logged) */}
      {!warmupDismissed && loggedSets.length === 0 && (
        <div className="pt-1.5">
          {!warmupOpen ? (
            <button
              type="button"
              onClick={() => setWarmupOpen(true)}
              className="pill-machined flex w-full items-center justify-between rounded-xl px-3.5 py-2 text-xs text-white/85"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <Flame size={13} className="text-white/70" />
                <span>Pemanasan bahu 2 menit</span>
              </span>
              <span className="text-[11px] tabular-nums text-white/45">
                {warmupDone.filter(Boolean).length}/4
              </span>
            </button>
          ) : (
            <div className="surface-ghost space-y-2 rounded-2xl p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Pemanasan Sendi (2 mnt)</span>
                <button
                  type="button"
                  onClick={() => {
                    setWarmupOpen(false);
                    setWarmupDismissed(true);
                  }}
                  className="text-[11px] text-white/55 hover:text-white"
                >
                  Selesai
                </button>
              </div>
              {WARMUP_STEPS.map((txt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    setWarmupDone((prev) => prev.map((v, j) => (j === idx ? !v : v)))
                  }
                  className="flex w-full items-center gap-2.5 text-left"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                      warmupDone[idx] ? "bg-white text-black" : "bg-white/12 text-transparent"
                    }`}
                  >
                    <Check size={10} strokeWidth={3} />
                  </span>
                  <span className={warmupDone[idx] ? "text-white/40 line-through" : "text-white/80"}>
                    {txt}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Full-bleed borderless sculpted 3D stage with synced Tempo Pacer */}
      <div className="-mt-1">
        <ExerciseStage3D
          posePresetId={exercise.posePresetId}
          primaryMuscles={exercise.primaryMuscles}
          secondaryMuscles={exercise.secondaryMuscles}
          tempoText={exercise.tempo}
          propOverride={
            activeMode === "short_barbell"
              ? "short_barbell"
              : activeMode === "bodyweight"
                ? "none"
                : undefined
          }
          height={298}
        />
      </div>

      {/* Lower Deck — Ref #1 clean borderless controls */}
      <div className="space-y-4">
        {/* Compact exercise selector strip */}
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {day.slots.map((s, idx) => {
            const id = resolveSlotExerciseId(
              s.slotId,
              s.defaultExerciseId,
              permanentSwaps,
              sessionSwapsMap,
            );
            const count = loggedSets.filter((l) => l.slotId === s.slotId).length;
            const totalS = s.setsOverride ?? 3;
            const active = idx === slotIndex;
            return (
              <button
                key={`${s.slotId}-${idx}`}
                type="button"
                onClick={() => setSlotIndex(idx)}
                className={`shrink-0 whitespace-nowrap rounded-[14px] px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "segmented-btn-active"
                    : "pill-machined text-white/70"
                }`}
              >
                {shortExerciseLabel(EXERCISES_BY_ID[id]?.name ?? s.slotId)}{" "}
                <span className="tabular-nums opacity-65">
                  {count}/{totalS}
                </span>
              </button>
            );
          })}
        </div>

        {/* 1-line exercise heading + mode switch */}
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="font-serif-hero truncate text-[25px] leading-none text-white">
            {exercise.name}
          </h1>
          {exercise.allowedModes.length > 1 && (
            <button
              type="button"
              onClick={cycleMode}
              className="pill-machined shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-[11px] font-semibold text-white/85"
            >
              {MODE_LABEL[activeMode]} ▾
            </button>
          )}
        </div>

        {/* Visual Plate Loading Diagram (for adjustable/fixed dumbbell & 40 cm bar) */}
        {activeMode !== "bodyweight" ? (
          <div className="space-y-1">
            <PlateStackDiagram step={currentStep} compact />
            {prevSetsForExercise[0] && (
              <div className="truncate text-[11px] tabular-nums text-white/45">
                Sesi lalu: {formatWeightId(prevSetsForExercise[0].totalKg)} × {prevSetsForExercise[0].reps} rep · Target {advice.targetReps[0]} rep
              </div>
            )}
          </div>
        ) : (
          <div className="truncate text-xs tabular-nums text-white/50">
            {exercise.repRange[0]}–{exercise.repRange[1]} rep · Tempo {exercise.tempo}
            {prevSetsForExercise[0] ? ` · Lalu ${prevSetsForExercise[0].reps} rep` : ""}
          </div>
        )}

        {restLeft > 0 ? (
          <div className="flex items-center justify-between gap-4 py-2">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="4"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 44}
                  strokeDashoffset={
                    2 * Math.PI * 44 * (1 - restLeft / Math.max(restTotal, 1))
                  }
                  style={{ transition: "stroke-dashoffset 500ms linear" }}
                />
              </svg>
              <span className="font-serif-hero tabular-nums absolute text-[30px] leading-none text-white">
                {fmtTime(restLeft)}
              </span>
            </div>

            <div className="flex flex-1 flex-col gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setRestLeft((r) => Math.max(5, r - 15))}
                  className="glass-btn-quiet h-11 min-h-0 flex-1 rounded-[14px] text-xs"
                >
                  −15 dtk
                </button>
                <button
                  type="button"
                  onClick={() => setRestLeft((r) => r + 15)}
                  className="glass-btn-quiet h-11 min-h-0 flex-1 rounded-[14px] text-xs"
                >
                  +15 dtk
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRestLeft(0);
                  void cancelRestNotification();
                }}
                className="glass-btn-primary h-11 min-h-0 w-full rounded-[14px] text-xs"
              >
                <SkipForward size={13} />
                <span>Lewati istirahat</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Borderless inline Weight & Rep Steppers */}
            <div className="flex items-center justify-between gap-3 py-1">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={stepIdx <= 0}
                  onClick={() => stepIdx > 0 && setPlateKg(ladder[stepIdx - 1].plateKg)}
                  className="glass-circle h-9 w-9 text-base disabled:opacity-25"
                >
                  −
                </button>
                <span className="font-serif-hero tabular-nums whitespace-nowrap text-[30px] leading-none text-white">
                  {activeMode === "bodyweight" ? "BW" : formatWeightId(currentStep.totalKg)}
                </span>
                <button
                  type="button"
                  disabled={stepIdx < 0 || stepIdx >= ladder.length - 1}
                  onClick={() =>
                    stepIdx < ladder.length - 1 && setPlateKg(ladder[stepIdx + 1].plateKg)
                  }
                  className="glass-circle h-9 w-9 text-base disabled:opacity-25"
                >
                  +
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setReps((r) => Math.max(1, r - 1))}
                  className="glass-circle h-9 w-9 text-base"
                >
                  −
                </button>
                <span className="font-serif-hero tabular-nums whitespace-nowrap text-[30px] leading-none text-white">
                  {reps} <span className="font-ui text-xs text-white/45">rep</span>
                </span>
                <button
                  type="button"
                  onClick={() => setReps((r) => r + 1)}
                  className="glass-circle h-9 w-9 text-base"
                >
                  +
                </button>
              </div>
            </div>

            {/* Ref #1 Set Check Circles + Primary CTA */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {Array.from({ length: targetSetsCount }).map((_, idx) => {
                  const done = idx < currentExerciseLogged.length;
                  return (
                    <span
                      key={idx}
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ${
                        done
                          ? "bg-white text-black"
                          : "surface-ghost text-white/40"
                      }`}
                    >
                      {done ? <Check size={14} strokeWidth={2.5} /> : idx + 1}
                    </span>
                  );
                })}
                <button
                  type="button"
                  aria-label="Tandai sendi kurang nyaman"
                  onClick={() =>
                    setDiscomfort((d) =>
                      d === "nyaman" ? "sedikit_tidak_nyaman" : d === "sedikit_tidak_nyaman" ? "nyeri" : "nyaman",
                    )
                  }
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                    discomfort !== "nyaman" ? "bg-white/25 text-white" : "surface-ghost text-white/40"
                  }`}
                >
                  <AlertCircle size={15} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleLogSet()}
                className="glass-btn-primary flex-1"
              >
                <Check size={16} />
                <span>Selesai set</span>
              </button>
            </div>

            {discomfort !== "nyaman" && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-white/75">
                <input
                  type="text"
                  value={discomfortNote}
                  onChange={(e) => setDiscomfortNote(e.target.value)}
                  placeholder="Catat sendi kurang nyaman..."
                  className="flex-1 bg-transparent text-white placeholder:text-white/35 focus:outline-none"
                />
                <button type="button" onClick={() => setSwapOpen(true)} className="underline">
                  Ganti gerakan
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Form Guide & Progression Advice Sheet */}
      <GlassSheet
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        title={exercise.name}
        subtitle={`Target ${targetSetsCount}×${exercise.repRange[0]}–${exercise.repRange[1]} · Tempo ${exercise.tempo} · RIR ${exercise.rirTarget}`}
      >
        <div className="space-y-4 text-xs">
          <div className="surface-ghost rounded-2xl p-3.5 text-white/80">
            <div className="font-semibold text-white">Saran Progresi</div>
            <p className="mt-1 leading-relaxed text-white/65">{advice.message}</p>
            {prevSetsForExercise[0] && (
              <div className="mt-1.5 tabular-nums text-[11px] text-white/45">
                Sebelumnya: Plat {formatWeightId(prevSetsForExercise[0].plateKg)} ×{" "}
                {prevSetsForExercise[0].reps}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-white">3 Kunci Gerakan</div>
            {exercise.cues.map((c, i) => (
              <div key={i} className="text-white/75">
                • {c}
              </div>
            ))}
          </div>

          <div className="space-y-1 text-white/50">
            <div className="font-semibold text-white/70">Hindari</div>
            <div>{exercise.mistakes.join(" · ")}</div>
          </div>
        </div>
      </GlassSheet>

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
