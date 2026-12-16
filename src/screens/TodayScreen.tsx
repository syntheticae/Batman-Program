import { useEffect, useMemo, useState } from "react";
import { CalendarPlus, Check, ChevronDown, Footprints, Play, Plus, RefreshCw } from "lucide-react";
import type {
  AppSettings,
  CheckIn,
  ExerciseSwap,
  Measurement,
  MuscleGroup,
  Session,
  SetLog,
} from "@/types/domain";
import { EXERCISES_BY_ID } from "@/data/exercises";
import {
  BASE_PROGRAM_DAYS,
  getProgramDayWithBlock,
  getTodayProgramDayId,
  resolveSlotExerciseId,
} from "@/data/program";
import { computeProteinTotal, computeReadinessScore } from "@/lib/engine/metrics";
import { detectDeloadTrigger } from "@/lib/engine/progression";
import { ExerciseStage3D } from "@/components/three/ExerciseStage3D";
import { GlassSheet } from "@/components/GlassSheet";
import { triggerHaptic } from "@/lib/platform";

interface TodayScreenProps {
  settings: AppSettings;
  permanentSwaps: ExerciseSwap[];
  sessions: Session[];
  setLogs: SetLog[];
  measurements: Measurement[];
  checkIns: CheckIn[];
  onStartWorkout: (dayId: string, dateIso?: string) => void;
  onOpenCustomLog: (defaultDayId: string) => void;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onSaveCheckIn: (checkIn: CheckIn) => Promise<void>;
  onCompleteRecovery: (dayId: string, note: string) => Promise<void>;
}

const MUSCLE_SHORT: Record<MuscleGroup, string> = {
  deltoid_ant: "Delt depan",
  deltoid_lat: "Delt samping",
  deltoid_post: "Delt belakang",
  biceps: "Bisep",
  brachialis: "Brachialis",
  triceps: "Trisep",
  lats: "Lat",
  upper_back: "Punggung",
  chest: "Dada",
  quads: "Paha depan",
  hamstrings: "Paha belakang",
  glutes: "Bokong",
  core: "Core",
};

const QUICK_PROTEIN_SHORT: Record<string, string> = {
  telur: "Telur",
  tempe: "Tempe",
  tahu: "Tahu",
};

function computeActiveStreak(sessions: Session[]): number {
  const uniqueDates = Array.from(new Set(sessions.map((s) => s.date))).sort().reverse();
  if (uniqueDates.length === 0) return 0;
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 60; i++) {
    const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    if (uniqueDates.includes(iso)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      // Allow streak through yesterday if today not logged yet
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function TodayScreen({
  settings,
  permanentSwaps,
  sessions,
  setLogs,
  measurements,
  checkIns,
  onStartWorkout,
  onOpenCustomLog,
  onUpdateSettings,
  onSaveCheckIn,
  onCompleteRecovery,
}: TodayScreenProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const scheduleMode = settings.scheduleMode ?? "calendar";
  const cycleIndex = (settings.cycleDayIndex ?? 0) % BASE_PROGRAM_DAYS.length;

  const defaultDayId =
    scheduleMode === "cycle" ? BASE_PROGRAM_DAYS[cycleIndex].id : getTodayProgramDayId();

  const [selectedDayId, setSelectedDayId] = useState(defaultDayId);
  const [dayPickerOpen, setDayPickerOpen] = useState(false);

  useEffect(() => {
    setSelectedDayId(defaultDayId);
  }, [defaultDayId]);

  const day = useMemo(
    () => getProgramDayWithBlock(selectedDayId, settings.activeBlock),
    [selectedDayId, settings.activeBlock],
  );

  const todayCheckIn = checkIns.find((c) => c.date === todayIso);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [sleepHours, setSleepHours] = useState(todayCheckIn?.sleepHours ?? 7.5);
  const [energy, setEnergy] = useState<1 | 2 | 3 | 4 | 5>(todayCheckIn?.energy ?? 4);
  const [soreness, setSoreness] = useState<1 | 2 | 3 | 4 | 5>(todayCheckIn?.soreness ?? 2);
  const [steps, setSteps] = useState(todayCheckIn?.steps ?? 6500);
  const [proteinCounts, setProteinCounts] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const item of todayCheckIn?.proteinItems ?? []) {
      map[item.presetId] = item.count;
    }
    return map;
  });

  useEffect(() => {
    if (!todayCheckIn) return;
    setSleepHours(todayCheckIn.sleepHours);
    setEnergy(todayCheckIn.energy);
    setSoreness(todayCheckIn.soreness);
    setSteps(todayCheckIn.steps);
    const map: Record<string, number> = {};
    for (const item of todayCheckIn.proteinItems) map[item.presetId] = item.count;
    setProteinCounts(map);
  }, [todayCheckIn]);

  const readiness = useMemo(
    () => computeReadinessScore({ sleepHours, energy, soreness }),
    [sleepHours, energy, soreness],
  );
  const totalProtein = useMemo(
    () => computeProteinTotal(proteinCounts, settings.proteinPresets),
    [proteinCounts, settings.proteinPresets],
  );
  const deloadStatus = useMemo(
    () =>
      detectDeloadTrigger({
        recentSessions: sessions,
        recentSetLogs: setLogs,
        recentCheckIns: checkIns,
      }),
    [sessions, setLogs, checkIns],
  );

  const streakDays = useMemo(() => computeActiveStreak(sessions), [sessions]);
  const latestWaistCm = useMemo(() => {
    const sorted = [...measurements].sort((a, b) => a.date.localeCompare(b.date));
    return sorted[sorted.length - 1]?.waistCm;
  }, [measurements]);
  const waistGap = latestWaistCm
    ? Math.max(0, Math.round((latestWaistCm - settings.profile.targetWaistCm) * 10) / 10)
    : null;

  const resolvedExercises = useMemo(
    () =>
      day.slots.map((slot) => {
        const exId = resolveSlotExerciseId(slot.slotId, slot.defaultExerciseId, permanentSwaps);
        return {
          slot,
          exercise: EXERCISES_BY_ID[exId] ?? EXERCISES_BY_ID[slot.defaultExerciseId],
        };
      }),
    [day, permanentSwaps],
  );

  const primaryMuscles = useMemo(() => {
    const set = new Set<MuscleGroup>();
    for (const item of resolvedExercises) {
      for (const m of item.exercise?.primaryMuscles ?? []) set.add(m);
    }
    return Array.from(set);
  }, [resolvedExercises]);

  const secondaryMuscles = useMemo(() => {
    const set = new Set<MuscleGroup>();
    for (const item of resolvedExercises) {
      for (const m of item.exercise?.secondaryMuscles ?? []) set.add(m);
    }
    return Array.from(set);
  }, [resolvedExercises]);

  const doneToday = sessions.some(
    (s) => s.date === todayIso && s.dayId === day.id && s.completed,
  );

  const persistCheckIn = async (
    nextProteinCounts: Record<string, number>,
    nextSteps: number,
    closeSheet = false,
  ) => {
    const nextTotal = computeProteinTotal(nextProteinCounts, settings.proteinPresets);
    const items = settings.proteinPresets
      .filter((p) => (nextProteinCounts[p.id] ?? 0) > 0)
      .map((p) => ({
        presetId: p.id,
        label: p.label,
        count: nextProteinCounts[p.id],
        gramsEach: p.grams,
      }));
    await onSaveCheckIn({
      id: `chk-${todayIso}`,
      date: todayIso,
      sleepHours,
      energy,
      soreness,
      steps: nextSteps,
      proteinItems: items,
      totalAddedProteinG: nextTotal,
      readinessScore: readiness.score,
    });
    if (closeSheet) setCheckInOpen(false);
  };

  const quickBumpProtein = async (presetId: string) => {
    await triggerHaptic("selection");
    const next = { ...proteinCounts, [presetId]: (proteinCounts[presetId] ?? 0) + 1 };
    setProteinCounts(next);
    await persistCheckIn(next, steps, false);
  };

  const quickBumpSteps = async () => {
    await triggerHaptic("selection");
    const next = steps + 1000;
    setSteps(next);
    await persistCheckIn(proteinCounts, next, false);
  };

  const toggleScheduleMode = async () => {
    const nextMode = scheduleMode === "cycle" ? "calendar" : "cycle";
    await triggerHaptic("selection");
    await onUpdateSettings({
      ...settings,
      scheduleMode: nextMode,
      cycleDayIndex: settings.cycleDayIndex ?? day.dayIndex,
    });
  };

  const muscleLine = primaryMuscles
    .slice(0, 3)
    .map((m) => MUSCLE_SHORT[m])
    .join(" · ");

  const sessionIndexLabel =
    scheduleMode === "cycle" ? `Sesi ${day.dayIndex + 1}/7` : day.shortDay;

  return (
    <div className="app-scroll-shell flex flex-col justify-between">
      <div className="space-y-3">
        {/* Clean 1-line top bar */}
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-serif-hero truncate text-[34px] leading-none text-white">
              {day.title}
            </h1>
            <p className="mt-1 truncate text-xs tabular-nums text-white/45">
              {sessionIndexLabel} · ±{day.estMinutes} mnt
              {streakDays > 0 ? ` · ${streakDays} hr` : ""}
              {waistGap !== null && waistGap > 0
                ? ` · −${String(waistGap).replace(".", ",")} cm`
                : doneToday
                  ? " · Selesai"
                  : ""}
            </p>
          </div>
          <div className="relative flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label="Pilih hari"
              aria-expanded={dayPickerOpen}
              onClick={() => setDayPickerOpen((v) => !v)}
              className="pill-machined inline-flex h-10 items-center gap-1.5 rounded-[14px] px-3.5 text-xs font-semibold tracking-wide text-white"
            >
              <span>{scheduleMode === "cycle" ? `S${day.dayIndex + 1}` : selectedDayId.toUpperCase()}</span>
              <ChevronDown
                size={13}
                className={`text-white/60 transition-transform duration-200 ${dayPickerOpen ? "rotate-180" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setCheckInOpen(true)}
              aria-label="Check-in kesiapan harian"
              className="glass-circle h-10 w-10 font-serif-hero tabular-nums text-[19px] text-white"
            >
              {todayCheckIn?.readinessScore ?? readiness.score}
            </button>

            {dayPickerOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  aria-hidden="true"
                  onClick={() => setDayPickerOpen(false)}
                />
                <div
                  role="menu"
                  aria-label="Pilih hari latihan"
                  className="glass-floating absolute top-12 right-0 z-40 w-64 rounded-[20px] p-1.5"
                >
                  {BASE_PROGRAM_DAYS.map((d) => {
                    const active = d.id === selectedDayId;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setSelectedDayId(d.id);
                          setDayPickerOpen(false);
                          if (scheduleMode === "cycle") {
                            void onUpdateSettings({ ...settings, cycleDayIndex: d.dayIndex });
                          }
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                          active
                            ? "segmented-btn-active"
                            : "text-white/80 hover:bg-white/[0.06]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`w-7 shrink-0 text-[10.5px] font-bold tracking-wider ${
                              active ? "text-black/70" : "text-white/40"
                            }`}
                          >
                            {scheduleMode === "cycle" ? `S${d.dayIndex + 1}` : d.shortDay}
                          </span>
                          <span className="truncate font-medium">{d.title}</span>
                        </span>
                        {active && <Check size={13} strokeWidth={2.5} className="shrink-0" />}
                      </button>
                    );
                  })}
                  <div className="my-1 border-t border-white/[0.08]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void toggleScheduleMode()}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/80 hover:bg-white/[0.07]"
                  >
                    <span className="flex items-center gap-2">
                      <RefreshCw size={13} className="shrink-0 text-white/60" />
                      <span>{scheduleMode === "cycle" ? "Mode Siklus Aktif" : "Aktifkan Siklus Fleksibel"}</span>
                    </span>
                    <span className="text-[10px] text-white/45">
                      {scheduleMode === "cycle" ? "1→7" : "Hari"}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setDayPickerOpen(false);
                      onOpenCustomLog(selectedDayId);
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-white/95 hover:bg-white/[0.07]"
                  >
                    <CalendarPlus size={14} className="shrink-0 text-white/70" />
                    <span>Catat tanggal lain…</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        {deloadStatus.recommended && (
          <div className="truncate text-[11px] text-white/70">
            Deload disarankan · {deloadStatus.reasons[0]}
          </div>
        )}

        {/* Full-bleed sculpted 3D hero */}
        <ExerciseStage3D
          posePresetId="idle_vtaper"
          primaryMuscles={primaryMuscles}
          secondaryMuscles={secondaryMuscles}
          height={286}
          compact
        />

        <div className="-mt-2 text-center text-[11px] tracking-wide text-white/45">
          {muscleLine}
        </div>

        {/* Borderless 1-line exercise rows */}
        <section>
          {day.isRecovery && day.recoveryChecklist ? (
            day.recoveryChecklist.map((line, i) => (
              <div
                key={i}
                className="hairline-b truncate py-2 text-[13px] text-white/80 last:border-0"
              >
                {line}
              </div>
            ))
          ) : (
            resolvedExercises.map(({ slot, exercise }, idx) => (
              <div
                key={`${slot.slotId}-${idx}`}
                className="hairline-b flex items-center justify-between gap-3 py-2 text-[13px] last:border-0"
              >
                <span className="truncate text-white/90">{exercise.name}</span>
                <span className="shrink-0 tabular-nums text-xs text-white/45">
                  {slot.setsOverride ?? exercise.defaultSets}×{exercise.repRange[0]}–{exercise.repRange[1]}
                </span>
              </div>
            ))
          )}
        </section>

        {/* Live Daily Fuel & Steps Quick Strip (1-tap Telur/Tempe/Tahu + Langkah) */}
        <section className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-white/45">
              Asupan hari ini · <strong className="text-white">+{totalProtein}g protein</strong>
            </span>
            <span className="text-white/45">
              {(steps / 1000).toFixed(1).replace(".", ",")}rb / {(settings.profile.stepTarget / 1000).toFixed(1).replace(".", ",")}rb lkh
            </span>
          </div>
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {settings.proteinPresets.map((p) => {
              const cnt = proteinCounts[p.id] ?? 0;
              const short = QUICK_PROTEIN_SHORT[p.id] ?? p.label.split(" ")[0];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void quickBumpProtein(p.id)}
                  className="pill-machined inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11.5px] font-medium text-white/90"
                >
                  <Plus size={11} className="text-white/60" />
                  <span>{short}</span>
                  {cnt > 0 && (
                    <span className="ml-0.5 tabular-nums font-bold text-white">×{cnt}</span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => void quickBumpSteps()}
              className="pill-machined inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11.5px] font-medium text-white/90"
            >
              <Footprints size={11} className="text-white/60" />
              <span>+1rb</span>
            </button>
          </div>
        </section>
      </div>

      {/* Slim 44px Primary Action Deck */}
      <div className="pt-4">
        {day.isRecovery ? (
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => onStartWorkout(day.id)}
              className="glass-btn-quiet flex-1"
            >
              Mobilitas
            </button>
            <button
              type="button"
              onClick={() =>
                void onCompleteRecovery(
                  day.id,
                  `Pemulihan aktif · ${steps} langkah · +${totalProtein}g protein`,
                )
              }
              className="glass-btn-primary flex-[1.4]"
            >
              <Check size={15} />
              <span>Catat pemulihan</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              void triggerHaptic("medium");
              onStartWorkout(day.id);
            }}
            className="glass-btn-primary w-full"
          >
            <Play size={14} fill="currentColor" />
            <span>Mulai latihan</span>
          </button>
        )}
      </div>

      {/* Check-in & Protein Sheet */}
      <GlassSheet
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        title="Check-in Harian"
        subtitle={`Kesiapan ${readiness.score} · ${readiness.label}`}
      >
        <div className="space-y-5 text-xs">
          <div className="hairline-b flex items-center justify-between pb-4">
            <div>
              <div className="text-white/50">Tidur malam</div>
              <div className="font-serif-hero tabular-nums text-3xl text-white">
                {String(sleepHours).replace(".", ",")} jam
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSleepHours((v) => Math.max(3, v - 0.5))}
                className="glass-circle h-9 w-9 text-base"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => setSleepHours((v) => Math.min(11, v + 0.5))}
                className="glass-circle h-9 w-9 text-base"
              >
                +
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <div className="mb-2 text-white/50">Energi</div>
              <div className="segmented-track grid-cols-5 p-1">
                {([1, 2, 3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEnergy(n)}
                    className={`segmented-btn h-8 p-0 tabular-nums ${
                      energy === n ? "segmented-btn-active" : ""
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-white/50">Pegal</div>
              <div className="segmented-track grid-cols-5 p-1">
                {([1, 2, 3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSoreness(n)}
                    className={`segmented-btn h-8 p-0 tabular-nums ${
                      soreness === n ? "segmented-btn-active" : ""
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="hairline-b flex items-center justify-between py-3">
            <span className="text-white/60">
              Langkah · <strong className="tabular-nums text-white">{steps.toLocaleString("id-ID")}</strong>
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSteps((s) => Math.max(0, s - 1000))}
                className="pill-machined rounded-xl px-3 py-1.5 font-semibold text-white/90"
              >
                −1rb
              </button>
              <button
                type="button"
                onClick={() => setSteps((s) => s + 1000)}
                className="pill-machined rounded-xl px-3 py-1.5 font-semibold text-white/90"
              >
                +1rb
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-white/50">Protein tambahan</span>
              <span className="tabular-nums font-semibold text-white">{totalProtein} g</span>
            </div>
            {settings.proteinPresets.map((p) => {
              const cnt = proteinCounts[p.id] ?? 0;
              return (
                <div key={p.id} className="flex items-center justify-between">
                  <span className="text-white/80">
                    {p.label} (+{p.grams}g)
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setProteinCounts((prev) => ({
                          ...prev,
                          [p.id]: Math.max(0, (prev[p.id] ?? 0) - 1),
                        }))
                      }
                      className="glass-circle h-7 w-7"
                    >
                      −
                    </button>
                    <span className="w-4 text-center tabular-nums">{cnt}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setProteinCounts((prev) => ({
                          ...prev,
                          [p.id]: (prev[p.id] ?? 0) + 1,
                        }))
                      }
                      className="glass-circle h-7 w-7"
                    >
                      <Plus size={11} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              void triggerHaptic("success");
              void persistCheckIn(proteinCounts, steps, true);
            }}
            className="glass-btn-primary w-full"
          >
            Simpan check-in
          </button>
        </div>
      </GlassSheet>
    </div>
  );
}
