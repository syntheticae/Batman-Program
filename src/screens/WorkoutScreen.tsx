import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowLeftRight, Award, Check, Flame, Info, SkipForward, Trash2, X } from "lucide-react";
import type {
  AppSettings,
  DiscomfortLevel,
  EquipmentMode,
  Exercise,
  ExerciseSwap,
  Session,
  SetLog,
  WorkoutDraft,
} from "@/types/domain";
import { EXERCISES_BY_ID } from "@/data/exercises";
import { getProgramDayWithBlock, resolveSlotExerciseId } from "@/data/program";
import {
  findClosestPlateStep,
  formatWeightId,
  getPlateLadder,
} from "@/lib/engine/plates";
import { compareSessionVolume, detectPR, evaluateNextTarget } from "@/lib/engine/progression";
import { computeRemainingSec, localIso } from "@/lib/date";
import { clearActiveDraft, saveActiveDraft } from "@/db/batmanDb";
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
  initialDraft?: WorkoutDraft;
  lightMode?: boolean;
  settings: AppSettings;
  permanentSwaps: ExerciseSwap[];
  previousSessions?: Session[];
  historicalLogs: SetLog[];
  onFinishSession: (payload: {
    session: Session;
    newLogs: SetLog[];
    newSwaps: ExerciseSwap[];
  }) => Promise<void>;
  onCancel: (discarded: boolean) => void;
}

const RIR_CHOICES: { value: number; label: string; hint: string }[] = [
  { value: 0, label: "0", hint: "Gagal / maksimal" },
  { value: 1, label: "1", hint: "1 rep tersisa" },
  { value: 2, label: "2", hint: "2 rep tersisa" },
  { value: 3, label: "3+", hint: "Masih ringan" },
];

const MODE_LABEL: Record<EquipmentMode, string> = {
  adjustable_pair: "Sepasang DB",
  adjustable_single: "1 DB",
  short_barbell: "Bar 40 cm",
  fixed_pair: "3 kg Tetap",
  bodyweight: "Berat Badan",
};

function compactExerciseTitle(name: string): string {
  const withoutParen = name.replace(/\s*\([^)]*\)/g, "").trim();
  if (withoutParen.length <= 24) return withoutParen;
  const trimmed = withoutParen.replace(/^(Standing|Seated|Bent-Over)\s+/i, "").trim();
  return trimmed.length <= 26 ? trimmed : `${trimmed.slice(0, 25)}…`;
}

function recomputePRs(logs: SetLog[], historicalLogs: SetLog[]): SetLog[] {
  const running = [...historicalLogs];
  return logs.map((l) => {
    const pr = detectPR(l, running);
    const next = { ...l, isPR: pr.isPR };
    running.push(next);
    return next;
  });
}

export function WorkoutScreen({
  dayId,
  sessionDate,
  initialDraft,
  lightMode = false,
  settings,
  permanentSwaps,
  previousSessions = [],
  historicalLogs,
  onFinishSession,
  onCancel,
}: WorkoutScreenProps) {
  const realTodayIso = localIso();
  const todayIso = initialDraft?.sessionDate ?? sessionDate ?? realTodayIso;
  const isBackdated = todayIso !== realTodayIso;
  const isLightMode = initialDraft?.lightMode ?? lightMode;
  const [sessionId] = useState(() => initialDraft?.sessionId ?? `sess-${Date.now()}`);
  const [startedAt] = useState(() => initialDraft?.startedAt ?? new Date().toISOString());
  const startedAtMs = useMemo(() => new Date(startedAt).getTime(), [startedAt]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const elapsedSec = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));

  const day = useMemo(
    () => getProgramDayWithBlock(dayId, settings.activeBlock),
    [dayId, settings.activeBlock],
  );

  const [slotIndex, setSlotIndex] = useState(() => initialDraft?.slotIndex ?? 0);
  const [sessionSwapsMap, setSessionSwapsMap] = useState<Record<string, string>>(
    () => initialDraft?.sessionSwaps ?? {},
  );
  const [swapRecords, setSwapRecords] = useState<ExerciseSwap[]>(
    () => initialDraft?.swapRecords ?? [],
  );
  const [swapOpen, setSwapOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [warmupOpen, setWarmupOpen] = useState(false);
  const [warmupDone, setWarmupDone] = useState<boolean[]>([false, false, false, false]);
  const [warmupDismissed, setWarmupDismissed] = useState(() =>
    Boolean(initialDraft && initialDraft.loggedSets.length > 0),
  );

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

  const [loggedSets, setLoggedSets] = useState<SetLog[]>(() => initialDraft?.loggedSets ?? []);
  const currentExerciseLogged = loggedSets.filter((l) => l.exerciseId === exercise.id);
  const baseSetsCount = currentSlot.setsOverride ?? exercise.defaultSets;
  const targetSetsCount = isLightMode ? Math.max(1, baseSetsCount - 1) : baseSetsCount;

  const [plateKg, setPlateKg] = useState<number>(advice.targetPlateKg);
  const [reps, setReps] = useState<number>(advice.targetReps[0]);
  const [discomfort, setDiscomfort] = useState<DiscomfortLevel>("nyaman");
  const [discomfortNote, setDiscomfortNote] = useState("");

  // Timestamp-based rest countdown (survives iOS background & screen lock)
  const [restEndsAt, setRestEndsAt] = useState<number | undefined>(() => {
    if (initialDraft?.restEndsAt && initialDraft.restEndsAt > Date.now()) {
      return initialDraft.restEndsAt;
    }
    return undefined;
  });
  const [restTotal, setRestTotal] = useState<number>(() => initialDraft?.restTotalSec ?? 0);
  const restLeft = computeRemainingSec(restEndsAt, nowMs);
  const restChimedRef = useRef(false);

  // Set edit / undo sheet state
  const [editingSet, setEditingSet] = useState<SetLog | null>(null);
  const [editPlateKg, setEditPlateKg] = useState(0);
  const [editReps, setEditReps] = useState(8);
  const [editRir, setEditRir] = useState<number | undefined>(undefined);
  const [lastLoggedSetId, setLastLoggedSetId] = useState<string | null>(null);

  const [summaryMode, setSummaryMode] = useState(false);
  const [sessionNotes, setSessionNotes] = useState(() => initialDraft?.notes ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const closest = findClosestPlateStep(advice.targetPlateKg, ladder);
    setPlateKg(closest.plateKg);
    setReps(advice.targetReps[0]);
    setDiscomfort("nyaman");
    setDiscomfortNote("");
  }, [exercise.id, activeMode, advice.targetPlateKg, advice.targetReps, ladder]);

  // Accurate 250ms wall-clock tick + immediate re-sync when app resumes from lock screen
  useEffect(() => {
    const sync = () => setNowMs(Date.now());
    const id = setInterval(sync, 250);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  useEffect(() => {
    if (restEndsAt && restLeft > 0) {
      restChimedRef.current = false;
      void setKeepAwake(true);
    } else if (restEndsAt && restLeft <= 0) {
      if (!restChimedRef.current) {
        restChimedRef.current = true;
        playToneChime(740, 220);
        void triggerHaptic("success");
      }
      setRestEndsAt(undefined);
      void setKeepAwake(false);
    } else {
      void setKeepAwake(false);
    }
  }, [restEndsAt, restLeft]);

  // Persist active draft automatically to IndexedDB so iOS app kill never loses sets
  useEffect(() => {
    if (loggedSets.length === 0 && !initialDraft) return;
    const draft: WorkoutDraft = {
      id: "active",
      dayId,
      sessionDate: todayIso,
      sessionId,
      startedAt,
      slotIndex,
      loggedSets,
      swapRecords,
      sessionSwaps: sessionSwapsMap,
      restEndsAt,
      restTotalSec: restTotal,
      lightMode: isLightMode,
      notes: sessionNotes || undefined,
      updatedAt: new Date().toISOString(),
    };
    void saveActiveDraft(draft);
  }, [
    dayId,
    todayIso,
    sessionId,
    startedAt,
    slotIndex,
    loggedSets,
    swapRecords,
    sessionSwapsMap,
    restEndsAt,
    restTotal,
    isLightMode,
    sessionNotes,
    initialDraft,
  ]);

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
    setLastLoggedSetId(draft.id);
    await triggerHaptic(pr.isPR ? "success" : "medium");

    if (setNumber >= targetSetsCount && slotIndex < day.slots.length - 1) {
      setRestTotal(exercise.restSec);
      setRestEndsAt(Date.now() + exercise.restSec * 1000);
      void scheduleRestNotification(exercise.restSec);
      setSlotIndex((i) => i + 1);
    } else if (setNumber >= targetSetsCount && slotIndex === day.slots.length - 1) {
      setSummaryMode(true);
    } else {
      setRestTotal(exercise.restSec);
      setRestEndsAt(Date.now() + exercise.restSec * 1000);
      void scheduleRestNotification(exercise.restSec);
    }
  };

  const handleTagLastRir = (rirVal: number) => {
    const targetId = lastLoggedSetId ?? loggedSets[loggedSets.length - 1]?.id;
    if (!targetId) return;
    setLoggedSets((prev) =>
      prev.map((item) =>
        item.id === targetId
          ? { ...item, rir: item.rir === rirVal ? undefined : rirVal }
          : item,
      ),
    );
    void triggerHaptic("selection");
  };

  const handleOpenEditSet = (setItem: SetLog) => {
    setEditingSet(setItem);
    setEditPlateKg(setItem.plateKg);
    setEditReps(setItem.reps);
    setEditRir(setItem.rir);
  };

  const handleSaveEditedSet = () => {
    if (!editingSet) return;
    const editLadder = getPlateLadder(editingSet.equipmentMode, settings.equipment);
    const step = findClosestPlateStep(editPlateKg, editLadder);
    setLoggedSets((prev) => {
      const updated = prev.map((item) =>
        item.id === editingSet.id
          ? {
              ...item,
              plateKg: step.plateKg,
              handleKg: step.handleKg,
              totalKg: step.totalKg,
              platesPerSide: step.platesPerSide,
              reps: editReps,
              rir: editRir,
            }
          : item,
      );
      return recomputePRs(updated, historicalLogs);
    });
    setEditingSet(null);
    void triggerHaptic("selection");
  };

  const handleDeleteEditedSet = () => {
    if (!editingSet) return;
    setLoggedSets((prev) => {
      const remaining = prev.filter((item) => item.id !== editingSet.id);
      const counters: Record<string, number> = {};
      const renumbered = remaining.map((item) => {
        counters[item.exerciseId] = (counters[item.exerciseId] ?? 0) + 1;
        return { ...item, setNumber: counters[item.exerciseId] };
      });
      return recomputePRs(renumbered, historicalLogs);
    });
    setEditingSet(null);
    void triggerHaptic("light");
  };

  const handleExitRequest = () => {
    if (loggedSets.length === 0 && !initialDraft) {
      void cancelRestNotification();
      void setKeepAwake(false);
      onCancel(true);
      return;
    }
    setExitOpen(true);
  };

  const handleExitKeepDraft = async () => {
    await cancelRestNotification();
    await setKeepAwake(false);
    await saveActiveDraft({
      id: "active",
      dayId,
      sessionDate: todayIso,
      sessionId,
      startedAt,
      slotIndex,
      loggedSets,
      swapRecords,
      sessionSwaps: sessionSwapsMap,
      restEndsAt,
      restTotalSec: restTotal,
      lightMode: isLightMode,
      notes: sessionNotes || undefined,
      updatedAt: new Date().toISOString(),
    });
    setExitOpen(false);
    onCancel(false);
  };

  const handleExitDiscard = async () => {
    await cancelRestNotification();
    await setKeepAwake(false);
    await clearActiveDraft();
    setExitOpen(false);
    onCancel(true);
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
      await clearActiveDraft();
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

  const nextUpLabel = useMemo(() => {
    const nextSetNum = currentExerciseLogged.length + 1;
    if (nextSetNum <= targetSetsCount) {
      return `${compactExerciseTitle(exercise.name)} · Set ${nextSetNum}/${targetSetsCount}`;
    }
    const nextSlot = day.slots[slotIndex + 1];
    if (!nextSlot) return "Siap selesaikan sesi";
    const nextId = resolveSlotExerciseId(
      nextSlot.slotId,
      nextSlot.defaultExerciseId,
      permanentSwaps,
      sessionSwapsMap,
    );
    const nextEx = EXERCISES_BY_ID[nextId] ?? EXERCISES_BY_ID[nextSlot.defaultExerciseId];
    const nextBase = nextSlot.setsOverride ?? nextEx.defaultSets;
    const nextSets = isLightMode ? Math.max(1, nextBase - 1) : nextBase;
    return `${compactExerciseTitle(nextEx.name)} ${nextSets}×${nextEx.repRange[0]}–${nextEx.repRange[1]}`;
  }, [
    currentExerciseLogged.length,
    targetSetsCount,
    exercise.name,
    day.slots,
    slotIndex,
    permanentSwaps,
    sessionSwapsMap,
    isLightMode,
  ]);

  if (summaryMode) {
    const prSets = loggedSets.filter((l) => l.isPR);
    const volCmp = compareSessionVolume({
      currentLogs: loggedSets,
      dayId: day.id,
      currentSessionId: sessionId,
      sessions: previousSessions,
      historicalLogs,
    });

    // Group completed sets by exercise for crisp breakdown
    const grouped = new Map<string, SetLog[]>();
    for (const l of loggedSets) {
      const arr = grouped.get(l.exerciseId) ?? [];
      arr.push(l);
      grouped.set(l.exerciseId, arr);
    }

    const fmtVolume = (kg: number) =>
      kg >= 1000
        ? `${(kg / 1000).toFixed(2).replace(".", ",")} t`
        : `${Math.round(kg).toLocaleString("id-ID")} kg`;

    return (
      <div className="app-scroll-shell flex flex-col justify-between pb-8">
        <div className="space-y-6 pt-3">
          <div>
            <h1 className="font-serif-hero text-[36px] leading-none text-white">Sesi Selesai</h1>
            <p className="mt-1 text-xs tabular-nums text-white/55">
              {day.title} · {todayIso}
              {isLightMode ? " · Versi ringan" : ""}
            </p>
          </div>

          {/* 3-Column Hero Telemetry: Sets, Duration, Volume vs previous */}
          <div className="hairline-b grid grid-cols-3 gap-3 pb-5">
            <div>
              <div className="font-serif-hero tabular-nums text-[36px] leading-none text-white">
                {loggedSets.length}
              </div>
              <div className="mt-1 text-xs text-white/55">Set</div>
            </div>
            <div>
              <div className="font-serif-hero tabular-nums text-[36px] leading-none text-white">
                {fmtTime(elapsedSec)}
              </div>
              <div className="mt-1 text-xs text-white/55">Durasi</div>
            </div>
            <div className="text-right">
              <div className="font-serif-hero tabular-nums text-[32px] leading-none text-white">
                {volCmp.currentVolumeKg > 0 ? fmtVolume(volCmp.currentVolumeKg) : `${prSets.length} PR`}
              </div>
              <div className="mt-1 text-xs tabular-nums text-white/55">
                {volCmp.deltaPct !== null
                  ? `${volCmp.deltaPct > 0 ? "+" : ""}${volCmp.deltaPct}% vs lalu`
                  : volCmp.currentVolumeKg > 0
                    ? "Volume sesi"
                    : "Rekor baru"}
              </div>
            </div>
          </div>

          {/* PR Highlights */}
          {prSets.length > 0 && (
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <Award size={14} className="text-white/85" />
                <span>Rekor Baru ({prSets.length} PR)</span>
              </div>
              <div className="space-y-1.5">
                {prSets.slice(0, 4).map((l) => (
                  <div
                    key={l.id}
                    className="surface-ghost flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
                  >
                    <span className="truncate font-medium text-white">
                      {compactExerciseTitle(EXERCISES_BY_ID[l.exerciseId]?.name ?? l.exerciseId)}
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold text-white">
                      {l.equipmentMode === "bodyweight" ? "BW" : formatWeightId(l.totalKg)} × {l.reps}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Exercise Breakdown */}
          {grouped.size > 0 && (
            <div className="space-y-1">
              <div className="pb-1 text-xs font-semibold text-white/60">Ringkasan Gerakan</div>
              {Array.from(grouped.entries()).map(([exId, sets]) => {
                const best = sets.reduce((a, b) =>
                  b.plateKg > a.plateKg || (b.plateKg === a.plateKg && b.reps > a.reps) ? b : a,
                );
                const rirs = sets.map((s) => s.rir).filter((r): r is number => r !== undefined);
                const avgRir =
                  rirs.length > 0
                    ? Math.round((rirs.reduce((a, b) => a + b, 0) / rirs.length) * 10) / 10
                    : null;
                return (
                  <div
                    key={exId}
                    className="hairline-b flex items-center justify-between gap-2 py-2.5 text-xs last:border-0"
                  >
                    <span className="truncate text-white/90">
                      {compactExerciseTitle(EXERCISES_BY_ID[exId]?.name ?? exId)}
                    </span>
                    <span className="shrink-0 tabular-nums text-white/60">
                      {sets.length} set ·{" "}
                      <strong className="text-white/90">
                        {best.equipmentMode === "bodyweight" ? "BW" : formatWeightId(best.totalKg)}×
                        {best.reps}
                      </strong>
                      {avgRir !== null ? ` · RIR ${String(avgRir).replace(".", ",")}` : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <textarea
            rows={2}
            value={sessionNotes}
            onChange={(e) => setSessionNotes(e.target.value)}
            placeholder="Catatan singkat sesi ini (opsional)..."
            className="surface-ghost w-full rounded-2xl p-3.5 text-xs text-white placeholder:text-white/40 focus:outline-none"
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
      {/* Top Floating Bar — Clean 44pt targets & explicit Selesai pill */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleExitRequest}
          aria-label="Keluar latihan"
          className="glass-circle hit-44 h-10 w-10 text-white"
        >
          <X size={17} />
        </button>

        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate tabular-nums text-xs font-medium tracking-wide text-white/75">
            {isBackdated ? `${todayIso.slice(5)} · ` : ""}
            {fmtTime(elapsedSec)}
            {isLightMode ? " · Ringan" : ""}
          </span>
          {loggedSets.length > 0 && (
            <button
              type="button"
              onClick={() => setSummaryMode(true)}
              className="pill-machined hit-44 rounded-full px-3 py-1.5 text-xs font-semibold text-white"
            >
              Selesai
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSwapOpen(true)}
            aria-label="Ganti gerakan"
            className="glass-circle hit-44 h-10 w-10 text-white/85"
          >
            <ArrowLeftRight size={16} />
          </button>
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            aria-label="Panduan form"
            className="glass-circle hit-44 h-10 w-10 text-white/85"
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
              className="pill-machined hit-44 flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs text-white/90"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <Flame size={14} className="text-white/75" />
                <span>Pemanasan bahu 2 menit</span>
              </span>
              <span className="text-xs tabular-nums text-white/55">
                {warmupDone.filter(Boolean).length}/4
              </span>
            </button>
          ) : (
            <div className="surface-ghost space-y-2.5 rounded-2xl p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Pemanasan Sendi (2 mnt)</span>
                <button
                  type="button"
                  onClick={() => {
                    setWarmupOpen(false);
                    setWarmupDismissed(true);
                  }}
                  className="hit-44 text-xs font-medium text-white/65 hover:text-white"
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
                  className="flex w-full items-center gap-2.5 py-0.5 text-left"
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                      warmupDone[idx] ? "bg-white text-black" : "bg-white/12 text-transparent"
                    }`}
                  >
                    <Check size={11} strokeWidth={3} />
                  </span>
                  <span className={warmupDone[idx] ? "text-white/45 line-through" : "text-white/85"}>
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
          height={244}
        />
      </div>

      {/* Lower Deck — Zero duplicate chips, numbered progress dots, 44pt controls */}
      <div className="space-y-2.5">
        {/* Numbered exercise progress dots */}
        {day.slots.length > 1 && (
          <div
            role="tablist"
            aria-label="Urutan gerakan sesi"
            className="flex items-center justify-center gap-2"
          >
            {day.slots.map((s, idx) => {
              const id = resolveSlotExerciseId(
                s.slotId,
                s.defaultExerciseId,
                permanentSwaps,
                sessionSwapsMap,
              );
              const exObj = EXERCISES_BY_ID[id];
              const count = loggedSets.filter((l) => l.slotId === s.slotId).length;
              const baseS = s.setsOverride ?? exObj?.defaultSets ?? 3;
              const totalS = isLightMode ? Math.max(1, baseS - 1) : baseS;
              const done = count >= totalS;
              const active = idx === slotIndex;
              return (
                <button
                  key={`${s.slotId}-${idx}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Gerakan ${idx + 1}: ${exObj?.name ?? s.slotId} (${count}/${totalS})`}
                  onClick={() => setSlotIndex(idx)}
                  className={`hit-44 inline-flex h-8 min-w-[32px] items-center justify-center rounded-full px-2.5 text-xs font-semibold tabular-nums transition ${
                    active
                      ? "segmented-btn-active min-w-[44px]"
                      : done
                        ? "bg-white/20 text-white"
                        : "pill-machined text-white/60"
                  }`}
                >
                  {done && !active ? <Check size={13} strokeWidth={2.5} /> : idx + 1}
                </button>
              );
            })}
          </div>
        )}

        {/* Clean 1-line exercise heading (never clipped) + mode switch */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className="min-w-0 text-left"
          >
            <h1 className="font-serif-hero truncate text-[26px] leading-tight text-white">
              {compactExerciseTitle(exercise.name)}
            </h1>
          </button>
          {exercise.allowedModes.length > 1 && (
            <button
              type="button"
              onClick={cycleMode}
              className="pill-machined hit-44 shrink-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold text-white/90"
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
              <div className="truncate text-xs tabular-nums text-white/55">
                Sesi lalu: {formatWeightId(prevSetsForExercise[0].totalKg)} × {prevSetsForExercise[0].reps} rep · Target {advice.targetReps[0]} rep
              </div>
            )}
          </div>
        ) : (
          <div className="truncate text-xs tabular-nums text-white/55">
            {exercise.repRange[0]}–{exercise.repRange[1]} rep · Tempo {exercise.tempo}
            {prevSetsForExercise[0] ? ` · Lalu ${prevSetsForExercise[0].reps} rep` : ""}
          </div>
        )}

        {restLeft > 0 ? (
          <div className="space-y-3 py-1">
            {/* Quick 1-tap post-set RIR selector (effort-based progression, 100% optional) */}
            {(() => {
              const lastLog =
                loggedSets.find((l) => l.id === lastLoggedSetId) ?? loggedSets[loggedSets.length - 1];
              const activeChoice = RIR_CHOICES.find((c) => c.value === lastLog?.rir);
              return (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white/55">Sisa tenaga set tadi (RIR)</span>
                    <span className="text-white/80">
                      {activeChoice ? activeChoice.hint : `Target ${exercise.rirTarget}`}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Catat RIR set terakhir"
                    className="segmented-track grid-cols-4 text-xs"
                  >
                    {RIR_CHOICES.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => handleTagLastRir(c.value)}
                        className={`segmented-btn hit-44 tabular-nums ${
                          lastLog?.rir === c.value ? "segmented-btn-active" : ""
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="truncate text-xs text-white/60">
              Berikutnya · <span className="font-semibold text-white/90">{nextUpLabel}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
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
                    style={{ transition: "stroke-dashoffset 250ms linear" }}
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
                    onClick={() =>
                      setRestEndsAt((end) => (end ? Math.max(Date.now() + 5000, end - 15000) : undefined))
                    }
                    className="glass-btn-quiet h-11 min-h-[44px] flex-1 rounded-[14px] text-xs"
                  >
                    −15 dtk
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRestEndsAt((end) => (end ? end + 15000 : Date.now() + 15000))
                    }
                    className="glass-btn-quiet h-11 min-h-[44px] flex-1 rounded-[14px] text-xs"
                  >
                    +15 dtk
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    restChimedRef.current = true;
                    setRestEndsAt(undefined);
                    void cancelRestNotification();
                  }}
                  className="glass-btn-primary h-11 min-h-[44px] w-full rounded-[14px] text-xs"
                >
                  <SkipForward size={13} />
                  <span>Lewati istirahat</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Borderless inline Weight & Rep Steppers (44pt touch targets) */}
            <div className="flex items-center justify-between gap-3 py-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Kurangi beban"
                  disabled={stepIdx <= 0}
                  onClick={() => stepIdx > 0 && setPlateKg(ladder[stepIdx - 1].plateKg)}
                  className="glass-circle hit-44 h-10 w-10 text-base disabled:opacity-30"
                >
                  −
                </button>
                <span className="font-serif-hero tabular-nums whitespace-nowrap text-[30px] leading-none text-white">
                  {activeMode === "bodyweight" ? "BW" : formatWeightId(currentStep.totalKg)}
                </span>
                <button
                  type="button"
                  aria-label="Tambah beban"
                  disabled={stepIdx < 0 || stepIdx >= ladder.length - 1}
                  onClick={() =>
                    stepIdx < ladder.length - 1 && setPlateKg(ladder[stepIdx + 1].plateKg)
                  }
                  className="glass-circle hit-44 h-10 w-10 text-base disabled:opacity-30"
                >
                  +
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Kurangi repetisi"
                  onClick={() => setReps((r) => Math.max(1, r - 1))}
                  className="glass-circle hit-44 h-10 w-10 text-base"
                >
                  −
                </button>
                <span className="font-serif-hero tabular-nums whitespace-nowrap text-[30px] leading-none text-white">
                  {reps} <span className="font-ui text-xs text-white/55">rep</span>
                </span>
                <button
                  type="button"
                  aria-label="Tambah repetisi"
                  onClick={() => setReps((r) => r + 1)}
                  className="glass-circle hit-44 h-10 w-10 text-base"
                >
                  +
                </button>
              </div>
            </div>

            {/* Interactive Set Circles (tap completed set to edit/delete!) + Primary CTA */}
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5">
                {Array.from({ length: targetSetsCount }).map((_, idx) => {
                  const loggedItem = currentExerciseLogged[idx];
                  const done = Boolean(loggedItem);
                  return done ? (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Koreksi Set ${idx + 1} (${loggedItem.reps} rep)`}
                      onClick={() => handleOpenEditSet(loggedItem)}
                      className="hit-44 flex h-10 w-10 items-center justify-center rounded-full bg-white text-xs font-semibold text-black transition active:scale-95"
                    >
                      <Check size={14} strokeWidth={2.5} />
                    </button>
                  ) : (
                    <span
                      key={idx}
                      className="surface-ghost flex h-10 w-10 items-center justify-center rounded-full text-xs font-semibold text-white/50"
                    >
                      {idx + 1}
                    </span>
                  );
                })}
                <button
                  type="button"
                  aria-label="Tandai sendi kurang nyaman"
                  onClick={() =>
                    setDiscomfort((d) =>
                      d === "nyaman"
                        ? "sedikit_tidak_nyaman"
                        : d === "sedikit_tidak_nyaman"
                          ? "nyeri"
                          : "nyaman",
                    )
                  }
                  className={`hit-44 flex h-10 w-10 items-center justify-center rounded-full transition ${
                    discomfort !== "nyaman"
                      ? "bg-white/25 text-white"
                      : "surface-ghost text-white/55"
                  }`}
                >
                  <AlertCircle size={16} />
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
              <div className="flex items-center justify-between gap-2 text-xs text-white/80">
                <input
                  type="text"
                  value={discomfortNote}
                  onChange={(e) => setDiscomfortNote(e.target.value)}
                  placeholder="Catat sendi kurang nyaman..."
                  className="flex-1 bg-transparent text-white placeholder:text-white/45 focus:outline-none"
                />
                <button type="button" onClick={() => setSwapOpen(true)} className="hit-44 underline">
                  Ganti gerakan
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Exit Confirmation Sheet (prevents accidental loss of sets!) */}
      <GlassSheet
        open={exitOpen}
        onClose={() => setExitOpen(false)}
        title="Keluar latihan?"
        subtitle={`${loggedSets.length} set sudah dicatat di sesi ini.`}
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => void handleExitKeepDraft()}
            className="glass-btn-primary w-full"
          >
            <span>Simpan draft & keluar</span>
          </button>
          <button
            type="button"
            onClick={() => setExitOpen(false)}
            className="glass-btn-quiet w-full"
          >
            <span>Lanjut latihan</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExitDiscard()}
            className="hit-44 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-white/55 hover:text-white"
          >
            <Trash2 size={14} />
            <span>Buang sesi ini</span>
          </button>
        </div>
      </GlassSheet>

      {/* Edit / Undo Completed Set Sheet */}
      {editingSet && (
        <GlassSheet
          open={true}
          onClose={() => setEditingSet(null)}
          title={`Koreksi Set ${editingSet.setNumber}`}
          subtitle={EXERCISES_BY_ID[editingSet.exerciseId]?.name ?? editingSet.exerciseId}
        >
          {(() => {
            const editLadder = getPlateLadder(editingSet.equipmentMode, settings.equipment);
            const editStep = findClosestPlateStep(editPlateKg, editLadder);
            const editIdx = editLadder.findIndex((s) => s.plateKg === editStep.plateKg);
            return (
              <div className="space-y-4">
                {editingSet.equipmentMode !== "bodyweight" && (
                  <div className="hairline-b flex items-center justify-between pb-3.5">
                    <div>
                      <div className="text-xs text-white/55">Total beban</div>
                      <div className="font-serif-hero tabular-nums text-3xl text-white">
                        {formatWeightId(editStep.totalKg)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Kurangi beban set"
                        disabled={editIdx <= 0}
                        onClick={() =>
                          editIdx > 0 && setEditPlateKg(editLadder[editIdx - 1].plateKg)
                        }
                        className="glass-circle hit-44 h-10 w-10 text-base disabled:opacity-30"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        aria-label="Tambah beban set"
                        disabled={editIdx < 0 || editIdx >= editLadder.length - 1}
                        onClick={() =>
                          editIdx < editLadder.length - 1 &&
                          setEditPlateKg(editLadder[editIdx + 1].plateKg)
                        }
                        className="glass-circle hit-44 h-10 w-10 text-base disabled:opacity-30"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pb-1">
                  <div>
                    <div className="text-xs text-white/55">Repetisi</div>
                    <div className="font-serif-hero tabular-nums text-3xl text-white">
                      {editReps} rep
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Kurangi rep set"
                      onClick={() => setEditReps((r) => Math.max(1, r - 1))}
                      className="glass-circle hit-44 h-10 w-10 text-base"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      aria-label="Tambah rep set"
                      onClick={() => setEditReps((r) => r + 1)}
                      className="glass-circle hit-44 h-10 w-10 text-base"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 pb-1">
                  <div className="text-xs text-white/55">Sisa tenaga (RIR)</div>
                  <div className="segmented-track grid-cols-4 text-xs">
                    {RIR_CHOICES.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setEditRir((prev) => (prev === c.value ? undefined : c.value))}
                        className={`segmented-btn hit-44 tabular-nums ${
                          editRir === c.value ? "segmented-btn-active" : ""
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveEditedSet}
                  className="glass-btn-primary w-full"
                >
                  <Check size={15} />
                  <span>Simpan koreksi</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeleteEditedSet}
                  className="hit-44 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-white/60 hover:text-white"
                >
                  <Trash2 size={14} />
                  <span>Hapus set ini</span>
                </button>
              </div>
            );
          })()}
        </GlassSheet>
      )}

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
              <div className="mt-1.5 tabular-nums text-xs text-white/55">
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
