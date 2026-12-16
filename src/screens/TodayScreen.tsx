import { useEffect, useMemo, useState } from "react";
import { CalendarPlus, Check, ChevronDown, ChevronRight, Play, Plus, RefreshCw } from "lucide-react";
import type {
  AppSettings,
  CheckIn,
  Exercise,
  ExerciseSwap,
  MuscleGroup,
  Session,
  SetLog,
  WorkoutDraft,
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
import { localIso } from "@/lib/date";
import { ExerciseStage3D } from "@/components/three/ExerciseStage3D";
import { ExercisePreviewSheet } from "@/components/ExercisePreviewSheet";
import { GlassSheet } from "@/components/GlassSheet";
import { ResumeBanner } from "@/components/ResumeBanner";
import { WeekStrip } from "@/components/WeekStrip";
import { triggerHaptic } from "@/lib/platform";

interface TodayScreenProps {
  settings: AppSettings;
  permanentSwaps: ExerciseSwap[];
  sessions: Session[];
  setLogs: SetLog[];
  checkIns: CheckIn[];
  activeDraft?: WorkoutDraft;
  onStartWorkout: (dayId: string, dateIso?: string, lightMode?: boolean) => void;
  onResumeDraft: () => void;
  onDiscardDraft: () => Promise<void>;
  onFinalizeStaleDraft: () => Promise<void>;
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

export function TodayScreen({
  settings,
  permanentSwaps,
  sessions,
  setLogs,
  checkIns,
  activeDraft,
  onStartWorkout,
  onResumeDraft,
  onDiscardDraft,
  onFinalizeStaleDraft,
  onOpenCustomLog,
  onUpdateSettings,
  onSaveCheckIn,
  onCompleteRecovery,
}: TodayScreenProps) {
  const todayIso = localIso();
  const scheduleMode = settings.scheduleMode ?? "calendar";
  const cycleIndex = (settings.cycleDayIndex ?? 0) % BASE_PROGRAM_DAYS.length;

  const defaultDayId =
    scheduleMode === "cycle" ? BASE_PROGRAM_DAYS[cycleIndex].id : getTodayProgramDayId();

  const [selectedDayId, setSelectedDayId] = useState(defaultDayId);
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<{
    exercise: Exercise;
    setsOverride?: number;
  } | null>(null);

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

  const activeReadinessScore = todayCheckIn?.readinessScore ?? readiness.score;
  const readinessShort =
    activeReadinessScore >= 70 ? "Siap" : activeReadinessScore >= 55 ? "Sedang" : "Rendah";

  // Dynamic hero: animates the first exercise of a workout day; active arm circles on recovery days
  const heroPresetId = day.isRecovery
    ? "arm_circles"
    : resolvedExercises[0]?.exercise.posePresetId ?? "arm_circles";

  return (
    <div className="app-scroll-shell flex flex-col justify-between">
      <div className="space-y-2.5">
        {/* Clean 1-line top bar with labeled readiness pill */}
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-serif-hero truncate text-[34px] leading-none text-white">
              {day.title}
            </h1>
            <p className="mt-1 truncate text-xs tabular-nums text-white/55">
              {sessionIndexLabel} · ±{day.estMinutes} mnt
              {doneToday ? " · Selesai" : ""}
            </p>
          </div>
          <div className="relative flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label="Pilih hari"
              aria-expanded={dayPickerOpen}
              onClick={() => setDayPickerOpen((v) => !v)}
              className="pill-machined hit-44 inline-flex h-10 items-center gap-1.5 rounded-[14px] px-3 text-xs font-semibold tracking-wide text-white"
            >
              <span>
                {scheduleMode === "cycle" ? `S${day.dayIndex + 1}` : selectedDayId.toUpperCase()}
              </span>
              <ChevronDown
                size={13}
                className={`text-white/60 transition-transform duration-200 ${dayPickerOpen ? "rotate-180" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setCheckInOpen(true)}
              aria-label={`Check-in kesiapan harian: ${activeReadinessScore} (${readinessShort})`}
              className="pill-machined hit-44 inline-flex h-10 items-center gap-1.5 rounded-[14px] px-3 text-white"
            >
              <span className="font-serif-hero tabular-nums text-[19px] leading-none">
                {activeReadinessScore}
              </span>
              <span className="text-xs font-medium text-white/60">{readinessShort}</span>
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
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition ${
                          active
                            ? "segmented-btn-active"
                            : "text-white/85 hover:bg-white/[0.06]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className={`w-8 shrink-0 text-xs font-bold tracking-wider ${
                              active ? "text-black/70" : "text-white/50"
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
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-white/85 hover:bg-white/[0.07]"
                  >
                    <span className="flex items-center gap-2">
                      <RefreshCw size={13} className="shrink-0 text-white/60" />
                      <span>{scheduleMode === "cycle" ? "Mode Siklus Aktif" : "Aktifkan Siklus Fleksibel"}</span>
                    </span>
                    <span className="text-xs text-white/55">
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
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold text-white hover:bg-white/[0.07]"
                  >
                    <CalendarPlus size={14} className="shrink-0 text-white/75" />
                    <span>Catat tanggal lain…</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Borderless 7-day monochrome week strip */}
        <WeekStrip
          sessionDates={sessions.map((s) => s.date)}
          selectedDayId={selectedDayId}
          onSelectDay={(id) => {
            setSelectedDayId(id);
            void triggerHaptic("selection");
          }}
        />

        {/* Crash-safe draft resume banner (single primary CTA lives at bottom) */}
        {activeDraft && (
          <ResumeBanner
            draft={activeDraft}
            onDiscard={() => void onDiscardDraft()}
            onFinalizeStale={() => void onFinalizeStaleDraft()}
          />
        )}

        {/* Opt-in Adaptive Readiness / Deload bar (never auto-mutates!) */}
        {!day.isRecovery && activeReadinessScore < 55 ? (
          <div className="surface-ghost flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-xs">
            <span className="truncate text-white/80">
              Kesiapan rendah ({activeReadinessScore}) · kurangi 1 set tiap gerakan?
            </span>
            <button
              type="button"
              onClick={() => {
                void triggerHaptic("medium");
                onStartWorkout(day.id, undefined, true);
              }}
              className="pill-machined hit-44 shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
            >
              Versi ringan
            </button>
          </div>
        ) : deloadStatus.recommended && settings.activeBlock !== "deload" ? (
          <div className="surface-ghost flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-xs">
            <span className="truncate text-white/80">
              Deload disarankan · {deloadStatus.reasons[0]}
            </span>
            <button
              type="button"
              onClick={() => void onUpdateSettings({ ...settings, activeBlock: "deload" })}
              className="pill-machined hit-44 shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
            >
              Pakai Deload
            </button>
          </div>
        ) : null}

        {/* Full-bleed sculpted 3D hero (unmounts cleanly when preview sheet opens -> max 1 WebGL context) */}
        {!previewItem ? (
          <ExerciseStage3D
            posePresetId={heroPresetId}
            primaryMuscles={primaryMuscles}
            secondaryMuscles={secondaryMuscles}
            height={236}
            compact
          />
        ) : (
          <div style={{ height: 236 }} />
        )}

        <div className="-mt-2 text-center text-xs tracking-wide text-white/55">
          {muscleLine}
        </div>

        {/* Borderless tappable 1-line exercise rows (tap to open 3D preview sheet!) */}
        <section className="pt-0.5">
          {day.isRecovery && day.recoveryChecklist ? (
            day.recoveryChecklist.map((line, i) => (
              <div
                key={i}
                className="hairline-b truncate py-2 text-[13px] text-white/85 last:border-0"
              >
                {line}
              </div>
            ))
          ) : (
            resolvedExercises.map(({ slot, exercise }, idx) => (
              <button
                key={`${slot.slotId}-${idx}`}
                type="button"
                onClick={() => {
                  void triggerHaptic("selection");
                  setPreviewItem({ exercise, setsOverride: slot.setsOverride });
                }}
                className="hairline-b hit-44 flex min-h-[42px] w-full items-center justify-between gap-3 py-2 text-left text-[13px] transition active:opacity-70 last:border-0"
              >
                <span className="truncate text-white/90">{exercise.name}</span>
                <span className="flex shrink-0 items-center gap-1.5 tabular-nums text-xs text-white/55">
                  <span>
                    {slot.setsOverride ?? exercise.defaultSets}×{exercise.repRange[0]}–{exercise.repRange[1]}
                  </span>
                  <ChevronRight size={13} className="text-white/45" />
                </span>
              </button>
            ))
          )}
        </section>
      </div>

      {/* Slim 44px Primary Action Deck (3 clear states, strictly 1 primary CTA) */}
      <div className="pt-3">
        {activeDraft ? (
          <button
            type="button"
            onClick={() => {
              void triggerHaptic("medium");
              onResumeDraft();
            }}
            className="glass-btn-primary w-full"
          >
            <Play size={14} fill="currentColor" />
            <span>Lanjutkan latihan</span>
          </button>
        ) : doneToday ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onStartWorkout(day.id)}
              className="glass-btn-quiet w-full"
            >
              <Check size={15} />
              <span>Sesi selesai</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCustomLog(day.id)}
              className="hit-44 flex w-full items-center justify-center py-1 text-xs font-medium text-white/55 hover:text-white"
            >
              Catat sesi tambahan
            </button>
          </div>
        ) : day.isRecovery ? (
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

      {/* Exercise 3D Preview Sheet */}
      <ExercisePreviewSheet
        exercise={previewItem?.exercise ?? null}
        setsOverride={previewItem?.setsOverride}
        onClose={() => setPreviewItem(null)}
      />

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
                aria-label="Kurangi jam tidur"
                onClick={() => setSleepHours((v) => Math.max(3, v - 0.5))}
                className="glass-circle hit-44 h-10 w-10 text-base"
              >
                −
              </button>
              <button
                type="button"
                aria-label="Tambah jam tidur"
                onClick={() => setSleepHours((v) => Math.min(11, v + 0.5))}
                className="glass-circle hit-44 h-10 w-10 text-base"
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
                className="pill-machined hit-44 rounded-xl px-3 py-2 font-semibold text-white/90"
              >
                −1rb
              </button>
              <button
                type="button"
                onClick={() => setSteps((s) => s + 1000)}
                className="pill-machined hit-44 rounded-xl px-3 py-2 font-semibold text-white/90"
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
                      aria-label={`Kurangi ${p.label}`}
                      onClick={() =>
                        setProteinCounts((prev) => ({
                          ...prev,
                          [p.id]: Math.max(0, (prev[p.id] ?? 0) - 1),
                        }))
                      }
                      className="glass-circle hit-44 h-8 w-8"
                    >
                      −
                    </button>
                    <span className="w-5 text-center tabular-nums">{cnt}</span>
                    <button
                      type="button"
                      aria-label={`Tambah ${p.label}`}
                      onClick={() =>
                        setProteinCounts((prev) => ({
                          ...prev,
                          [p.id]: (prev[p.id] ?? 0) + 1,
                        }))
                      }
                      className="glass-circle hit-44 h-8 w-8"
                    >
                      <Plus size={12} />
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
