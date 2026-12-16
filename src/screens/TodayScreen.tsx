import { useMemo, useState } from "react";
import { Check, ChevronDown, Play, Plus } from "lucide-react";
import type {
  AppSettings,
  CheckIn,
  ExerciseSwap,
  MuscleGroup,
  Session,
  SetLog,
} from "@/types/domain";
import { EXERCISES_BY_ID } from "@/data/exercises";
import {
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
  checkIns: CheckIn[];
  onStartWorkout: (dayId: string) => void;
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
  onStartWorkout,
  onSaveCheckIn,
  onCompleteRecovery,
}: TodayScreenProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedDayId, setSelectedDayId] = useState(() => getTodayProgramDayId());
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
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

  const saveCheckIn = async () => {
    await triggerHaptic("success");
    const items = settings.proteinPresets
      .filter((p) => (proteinCounts[p.id] ?? 0) > 0)
      .map((p) => ({
        presetId: p.id,
        label: p.label,
        count: proteinCounts[p.id],
        gramsEach: p.grams,
      }));
    await onSaveCheckIn({
      id: `chk-${todayIso}`,
      date: todayIso,
      sleepHours,
      energy,
      soreness,
      steps,
      proteinItems: items,
      totalAddedProteinG: totalProtein,
      readinessScore: readiness.score,
    });
    setCheckInOpen(false);
  };

  const muscleLine = primaryMuscles
    .slice(0, 3)
    .map((m) => MUSCLE_SHORT[m])
    .join(" · ");

  return (
    <div className="app-scroll-shell flex flex-col justify-between">
      <div className="space-y-3">
        {/* Clean 1-line top bar — zero eyebrows, zero borders */}
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-serif-hero truncate text-[34px] leading-none text-white">
              {day.title}
            </h1>
            <p className="mt-1 truncate text-xs tabular-nums text-white/45">
              {day.shortDay} · ±{day.estMinutes} mnt · {doneToday ? "Selesai" : settings.activeBlock}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-label="Pilih hari"
              aria-expanded={dayPickerOpen}
              onClick={() => setDayPickerOpen((v) => !v)}
              className="surface-ghost inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-medium leading-none text-white"
            >
              <span>{selectedDayId.toUpperCase()}</span>
              <ChevronDown
                size={13}
                className={`text-white/60 transition-transform ${dayPickerOpen ? "rotate-180" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setCheckInOpen(true)}
              aria-label="Check-in kesiapan harian"
              className="glass-circle h-9 px-3 font-serif-hero tabular-nums text-lg text-white"
            >
              {todayCheckIn?.readinessScore ?? readiness.score}
            </button>
          </div>
        </header>

        {dayPickerOpen && (
          <div className="surface-ghost grid grid-cols-7 rounded-full p-1 text-[11px]">
            {["sen", "sel", "rab", "kam", "jum", "sab", "min"].map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSelectedDayId(id);
                  setDayPickerOpen(false);
                }}
                className={`h-8 rounded-full font-medium transition ${
                  selectedDayId === id ? "bg-white text-black" : "text-white/60"
                }`}
              >
                {id.toUpperCase()}
              </button>
            ))}
          </div>
        )}

        {deloadStatus.recommended && (
          <div className="truncate text-[11px] text-white/70">
            Deload disarankan · {deloadStatus.reasons[0]}
          </div>
        )}

        {/* Full-bleed borderless sculpted 3D hero */}
        <ExerciseStage3D
          posePresetId="idle_vtaper"
          primaryMuscles={primaryMuscles}
          secondaryMuscles={secondaryMuscles}
          height={310}
          compact
        />

        <div className="-mt-2 text-center text-[11px] tracking-wide text-white/45">
          {muscleLine}
        </div>

        {/* Borderless 1-line exercise rows */}
        <section className="pt-1">
          {day.isRecovery && day.recoveryChecklist ? (
            day.recoveryChecklist.map((line, i) => (
              <div
                key={i}
                className="hairline-b truncate py-2.5 text-[13px] text-white/80 last:border-0"
              >
                {line}
              </div>
            ))
          ) : (
            resolvedExercises.map(({ slot, exercise }, idx) => (
              <div
                key={`${slot.slotId}-${idx}`}
                className="hairline-b flex items-center justify-between gap-3 py-2.5 text-[13px] last:border-0"
              >
                <span className="truncate text-white/90">{exercise.name}</span>
                <span className="shrink-0 tabular-nums text-xs text-white/45">
                  {slot.setsOverride ?? exercise.defaultSets}×{exercise.repRange[0]}–{exercise.repRange[1]}
                </span>
              </div>
            ))
          )}
        </section>
      </div>

      {/* Primary bright-glass action */}
      <div className="pt-5">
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
              className="glass-btn-primary flex-[1.5]"
            >
              <Check size={16} />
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
            <Play size={15} fill="currentColor" />
            <span>Mulai latihan</span>
          </button>
        )}
      </div>

      {/* Check-in & Protein Sheet (Progressive Disclosure) */}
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

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="mb-2 text-white/50">Energi</div>
              <div className="surface-ghost flex rounded-full p-1">
                {([1, 2, 3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEnergy(n)}
                    className={`h-8 flex-1 rounded-full tabular-nums ${
                      energy === n ? "bg-white font-semibold text-black" : "text-white/55"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-white/50">Pegal</div>
              <div className="surface-ghost flex rounded-full p-1">
                {([1, 2, 3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSoreness(n)}
                    className={`h-8 flex-1 rounded-full tabular-nums ${
                      soreness === n ? "bg-white font-semibold text-black" : "text-white/55"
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
                className="surface-ghost rounded-full px-3 py-1.5"
              >
                −1rb
              </button>
              <button
                type="button"
                onClick={() => setSteps((s) => s + 1000)}
                className="surface-ghost rounded-full px-3 py-1.5"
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

          <button type="button" onClick={() => void saveCheckIn()} className="glass-btn-primary w-full">
            Simpan check-in
          </button>
        </div>
      </GlassSheet>
    </div>
  );
}
