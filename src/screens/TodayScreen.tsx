import { useMemo, useState } from "react";
import { Activity, AlertCircle, Check, Play, Plus, SlidersHorizontal } from "lucide-react";
import type {
  AppSettings,
  CheckIn,
  ExerciseSwap,
  MuscleGroup,
  Session,
  SetLog,
} from "@/types/domain";
import { EXERCISES_BY_ID } from "@/data/exercises";
import { getProgramDayWithBlock, getTodayProgramDayId, resolveSlotExerciseId } from "@/data/program";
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

  const todayPrimaryMuscles = useMemo(() => {
    const set = new Set<MuscleGroup>();
    for (const item of resolvedExercises) {
      for (const m of item.exercise?.primaryMuscles ?? []) set.add(m);
    }
    return Array.from(set);
  }, [resolvedExercises]);

  const todaySecondaryMuscles = useMemo(() => {
    const set = new Set<MuscleGroup>();
    for (const item of resolvedExercises) {
      for (const m of item.exercise?.secondaryMuscles ?? []) set.add(m);
    }
    return Array.from(set);
  }, [resolvedExercises]);

  const doneToday = sessions.some((s) => s.date === todayIso && s.dayId === day.id && s.completed);

  const hour = new Date().getHours();
  const greeting =
    hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 19 ? "Selamat sore" : "Selamat malam";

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

  return (
    <div className="app-scroll-shell space-y-3">
      <header className="flex items-end justify-between gap-2">
        <div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-white/50">
            {greeting} · Blok {settings.activeBlock}
          </div>
          <h1 className="font-serif-hero mt-0.5 text-[30px] leading-none text-white">
            {day.title}
          </h1>
          <p className="mt-1 text-xs text-white/60">
            {day.shortDay} · {day.focus} · ±{day.estMinutes} mnt
          </p>
        </div>
        <select
          aria-label="Pilih hari jadwal"
          value={selectedDayId}
          onChange={(e) => setSelectedDayId(e.target.value)}
          className="liquid-glass-subtle rounded-full px-3 py-1.5 text-xs font-medium text-white"
        >
          {["sen", "sel", "rab", "kam", "jum", "sab", "min"].map((id) => (
            <option key={id} value={id} className="bg-black text-white">
              {id.toUpperCase()}
            </option>
          ))}
        </select>
      </header>

      {deloadStatus.recommended && (
        <div className="liquid-glass-subtle flex items-start gap-2.5 rounded-2xl border-white/30 px-3.5 py-2.5 text-xs text-white/85">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-white" />
          <div>
            <span className="font-semibold text-white">Sinyal deload terdeteksi:</span>{" "}
            {deloadStatus.reasons[0]} Pertimbangkan intensitas ringan hari ini.
          </div>
        </div>
      )}

      {/* Check-in & Readiness Glass Card */}
      <button
        type="button"
        onClick={() => setCheckInOpen(true)}
        className="liquid-glass flex w-full items-center justify-between rounded-[24px] p-4 text-left"
      >
        <div className="flex items-center gap-3.5">
          <div className="liquid-glass-subtle flex h-12 w-12 items-center justify-center rounded-2xl">
            <span className="font-serif-hero tabular-nums text-[26px] text-white">
              {todayCheckIn?.readinessScore ?? readiness.score}
            </span>
          </div>
          <div>
            <div className="text-xs font-semibold text-white">
              Kesiapan · {readiness.label}
            </div>
            <div className="mt-0.5 text-[11px] tabular-nums text-white/55">
              Langkah {(todayCheckIn?.steps ?? steps).toLocaleString("id-ID")} · Protein tambah{" "}
              {todayCheckIn?.totalAddedProteinG ?? totalProtein} g
            </div>
          </div>
        </div>
        <div className="liquid-glass-subtle flex h-9 w-9 items-center justify-center rounded-full text-white/75">
          <SlidersHorizontal size={15} />
        </div>
      </button>

      {/* 3D Anatomical Muscle Focus */}
      <ExerciseStage3D
        posePresetId="idle_vtaper"
        primaryMuscles={todayPrimaryMuscles}
        secondaryMuscles={todaySecondaryMuscles}
        height={195}
        compact
        label="Fokus otot"
      />

      {/* Today's Movement Preview */}
      <section className="liquid-glass rounded-[24px] p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase tracking-[0.16em] text-white/50">
            {day.isRecovery ? "Checklist Pemulihan" : "Daftar Gerakan"}
          </span>
          {doneToday && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] text-white">
              <Check size={11} /> Selesai hari ini
            </span>
          )}
        </div>

        {day.isRecovery && day.recoveryChecklist ? (
          <ul className="space-y-1.5 text-xs text-white/80">
            {day.recoveryChecklist.map((line, i) => (
              <li key={i} className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-3 py-2">
                <Activity size={13} className="shrink-0 text-white/60" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-1.5">
            {resolvedExercises.map(({ slot, exercise }, idx) => (
              <div
                key={`${slot.slotId}-${idx}`}
                className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-medium text-white">{exercise.name}</div>
                  {slot.supersetGroup && (
                    <div className="text-[10px] text-white/45">
                      Superset {slot.supersetGroup}
                    </div>
                  )}
                </div>
                <span className="tabular-nums text-white/70">
                  {slot.setsOverride ?? exercise.defaultSets}×{exercise.repRange[0]}–{exercise.repRange[1]}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ONE Primary Bright Glass Action */}
      {day.isRecovery ? (
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => onStartWorkout(day.id)}
            className="glass-btn-quiet flex-1"
          >
            Panduan mobilitas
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
            <Check size={17} />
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
          <Play size={16} fill="currentColor" />
          <span>Mulai latihan</span>
        </button>
      )}

      {/* Check-in & Protein Quick Sheet */}
      <GlassSheet
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        title="Check-in Harian"
        subtitle="3 tap untuk skor kesiapan & catatan protein tambahan."
      >
        <div className="space-y-4">
          <div className="liquid-glass-subtle flex items-center justify-between rounded-2xl p-3.5">
            <div>
              <div className="text-xs text-white/60">Jam tidur malam tadi</div>
              <div className="font-serif-hero tabular-nums text-3xl text-white">
                {String(sleepHours).replace(".", ",")} jam
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSleepHours((v) => Math.max(3, v - 0.5))}
                className="glass-btn-quiet h-10 w-10 px-0"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => setSleepHours((v) => Math.min(11, v + 0.5))}
                className="glass-btn-quiet h-10 w-10 px-0"
              >
                +
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="liquid-glass-subtle rounded-2xl p-3">
              <div className="mb-2 text-xs text-white/60">Energi (1–5)</div>
              <div className="flex justify-between gap-1">
                {([1, 2, 3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEnergy(n)}
                    className={`h-8 flex-1 rounded-lg text-xs tabular-nums ${
                      energy === n ? "bg-white font-bold text-black" : "bg-white/5 text-white/70"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="liquid-glass-subtle rounded-2xl p-3">
              <div className="mb-2 text-xs text-white/60">Pegal (1–5)</div>
              <div className="flex justify-between gap-1">
                {([1, 2, 3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSoreness(n)}
                    className={`h-8 flex-1 rounded-lg text-xs tabular-nums ${
                      soreness === n ? "bg-white font-bold text-black" : "bg-white/5 text-white/70"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="liquid-glass-subtle flex items-center justify-between rounded-2xl p-3.5">
            <div>
              <div className="text-xs text-white/60">Target langkah (8–10 rb/hari)</div>
              <div className="font-serif-hero tabular-nums text-2xl text-white">
                {steps.toLocaleString("id-ID")} langkah
              </div>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setSteps((s) => Math.max(0, s - 1000))}
                className="glass-btn-quiet h-9 px-3 text-xs"
              >
                -1rb
              </button>
              <button
                type="button"
                onClick={() => setSteps((s) => s + 1000)}
                className="glass-btn-quiet h-9 px-3 text-xs"
              >
                +1rb
              </button>
            </div>
          </div>

          <div className="liquid-glass-subtle rounded-2xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/65">Protein tambahan hari ini</span>
              <span className="font-semibold tabular-nums text-white">{totalProtein} g</span>
            </div>
            <div className="space-y-2">
              {settings.proteinPresets.map((p) => {
                const cnt = proteinCounts[p.id] ?? 0;
                return (
                  <div key={p.id} className="flex items-center justify-between text-xs">
                    <span className="text-white/80">
                      {p.label} (+{p.grams}g)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setProteinCounts((prev) => ({
                            ...prev,
                            [p.id]: Math.max(0, (prev[p.id] ?? 0) - 1),
                          }))
                        }
                        className="rounded-full border border-white/20 px-2.5 py-0.5"
                      >
                        −
                      </button>
                      <span className="w-5 text-center tabular-nums">{cnt}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setProteinCounts((prev) => ({
                            ...prev,
                            [p.id]: (prev[p.id] ?? 0) + 1,
                          }))
                        }
                        className="rounded-full border border-white/20 px-2.5 py-0.5"
                      >
                        <Plus size={11} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button type="button" onClick={() => void saveCheckIn()} className="glass-btn-primary w-full">
            Simpan check-in
          </button>
        </div>
      </GlassSheet>
    </div>
  );
}
