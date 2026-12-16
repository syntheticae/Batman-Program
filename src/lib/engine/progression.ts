import type {
  CheckIn,
  Exercise,
  MuscleGroup,
  Session,
  SetLog,
} from "@/types/domain";
import { findClosestPlateStep, formatWeightId, getNextPlateStep, type PlateStep } from "./plates";

export interface ProgressionAdvice {
  action:
    | "first_session"
    | "add_reps"
    | "tempo_bridge"
    | "increase_plate"
    | "hold_and_push_reps"
    | "swap_or_deload";
  targetPlateKg: number;
  nextPlateKg?: number;
  targetReps: [number, number];
  message: string;
}

export interface DeloadStatus {
  recommended: boolean;
  reasons: string[];
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function calculateEpley1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return round2(weightKg);
  return round2(weightKg * (1 + reps / 30));
}

export function evaluateNextTarget(params: {
  exercise: Exercise;
  lastWorkingSets: SetLog[];
  ladder: PlateStep[];
}): ProgressionAdvice {
  const { exercise, lastWorkingSets, ladder } = params;
  const [minRep, maxRep] = exercise.repRange;

  if (lastWorkingSets.length === 0) {
    const entryStep = ladder[Math.min(1, ladder.length - 1)] ?? ladder[0];
    return {
      action: "first_session",
      targetPlateKg: entryStep?.plateKg ?? 0,
      targetReps: [minRep, maxRep],
      message: `Mulai rapi di ${minRep}–${maxRep} rep (sisakan 1–2 rep).`,
    };
  }

  const discomfortCount = lastWorkingSets.filter(
    (s) => s.discomfort === "nyeri" || s.discomfort === "sedikit_tidak_nyaman",
  ).length;
  const hasPain = lastWorkingSets.some((s) => s.discomfort === "nyeri");
  const currentPlateKg = Math.max(...lastWorkingSets.map((s) => s.plateKg));
  const closest = findClosestPlateStep(currentPlateKg, ladder);

  if (hasPain || discomfortCount >= 2) {
    return {
      action: "swap_or_deload",
      targetPlateKg: closest.plateKg,
      targetReps: [minRep, maxRep],
      message:
        "Sesi lalu ada rasa tidak nyaman. Coba ganti opsi gerakan setara atau kurangi beban.",
    };
  }

  const allHitUpper = lastWorkingSets.every((s) => s.reps >= maxRep);
  const minHit = Math.min(...lastWorkingSets.map((s) => s.reps));
  const rirSamples = lastWorkingSets
    .map((s) => s.rir)
    .filter((r): r is number => typeof r === "number" && Number.isFinite(r));
  const avgRir =
    rirSamples.length > 0
      ? round2(rirSamples.reduce((sum, r) => sum + r, 0) / rirSamples.length)
      : null;

  if (!allHitUpper) {
    if (avgRir !== null && avgRir >= 3) {
      return {
        action: "add_reps",
        targetPlateKg: closest.plateKg,
        targetReps: [Math.min(minHit + 2, maxRep), maxRep],
        message: `Sesi lalu masih ringan (RIR ${String(avgRir).replace(".", ",")}). Pertahankan plat ${formatWeightId(closest.plateKg)}, dorong +2 rep sambil jaga tempo.`,
      };
    }
    return {
      action: "add_reps",
      targetPlateKg: closest.plateKg,
      targetReps: [Math.min(minHit + 1, maxRep), maxRep],
      message: `Pertahankan plat ${formatWeightId(closest.plateKg)}, kejar semua set tembus ${maxRep} rep.`,
    };
  }

  // Effort-based guard: if all sets hit upper reps ONLY at true failure (RIR 0) on non-failure lifts, consolidate first
  if (!exercise.allowFailure && avgRir !== null && avgRir <= 0.25) {
    return {
      action: "hold_and_push_reps",
      targetPlateKg: closest.plateKg,
      targetReps: [maxRep, maxRep],
      message: `Batas atas tercapai tapi RIR 0 (gagal). Konsolidasikan plat ${formatWeightId(closest.plateKg)} hingga tersisa 1–2 rep sebelum naik beban.`,
    };
  }

  const nextStep = getNextPlateStep(closest.plateKg, ladder);
  if (!nextStep) {
    return {
      action: "hold_and_push_reps",
      targetPlateKg: closest.plateKg,
      targetReps: [minRep, maxRep + 2],
      message: `Plat sudah maksimal di mode ini. Tambah rep hingga ${maxRep + 2} atau perlambat turunan 3–4 dtk.`,
    };
  }

  const gapRatio =
    (nextStep.plateKg - closest.plateKg) / Math.max(closest.plateKg, 1);
  if (gapRatio > 0.2 && minHit < maxRep + 2) {
    const diff = round2(nextStep.plateKg - closest.plateKg);
    return {
      action: "tempo_bridge",
      targetPlateKg: closest.plateKg,
      nextPlateKg: nextStep.plateKg,
      targetReps: [minRep, maxRep + 2],
      message: `Lonjakan plat besar (+${formatWeightId(diff)}). Tahan turunan 3–4 dtk atau tembus ${maxRep + 2} rep sebelum naik ke plat ${formatWeightId(nextStep.plateKg)}.`,
    };
  }

  return {
    action: "increase_plate",
    targetPlateKg: nextStep.plateKg,
    nextPlateKg: nextStep.plateKg,
    targetReps: [minRep, minRep],
    message: `Semua set tembus batas atas! Naik ke plat ${formatWeightId(nextStep.plateKg)}, mulai dari ${minRep} rep.`,
  };
}

export function detectPR(
  candidate: SetLog,
  historicalLogs: SetLog[],
): { isPR: boolean; basis: "plate" | "reps" | null } {
  if (candidate.reps <= 0) return { isPR: false, basis: null };
  const peers = historicalLogs.filter(
    (l) =>
      l.id !== candidate.id &&
      l.exerciseId === candidate.exerciseId &&
      l.equipmentMode === candidate.equipmentMode,
  );
  if (peers.length === 0) {
    return candidate.plateKg > 0
      ? { isPR: true, basis: "plate" }
      : { isPR: true, basis: "reps" };
  }

  const maxPlate = Math.max(...peers.map((p) => p.plateKg));
  if (candidate.plateKg > maxPlate + 0.001) {
    return { isPR: true, basis: "plate" };
  }

  const maxRepsAtSameOrHigherPlate = Math.max(
    0,
    ...peers
      .filter((p) => p.plateKg >= candidate.plateKg - 0.001)
      .map((p) => p.reps),
  );
  if (candidate.reps > maxRepsAtSameOrHigherPlate) {
    return { isPR: true, basis: "reps" };
  }
  return { isPR: false, basis: null };
}

export function detectDeloadTrigger(params: {
  recentSessions: Session[];
  recentSetLogs: SetLog[];
  recentCheckIns: CheckIn[];
}): DeloadStatus {
  const reasons: string[] = [];
  const sortedCheckIns = [...params.recentCheckIns].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  if (
    sortedCheckIns.length >= 2 &&
    sortedCheckIns[0].sleepHours < 6 &&
    sortedCheckIns[1].sleepHours < 6
  ) {
    reasons.push("Tidur < 6 jam dua hari beruntun.");
  }

  const recentPain = params.recentSetLogs.filter(
    (l) => l.discomfort === "nyeri",
  );
  if (recentPain.length >= 2) {
    reasons.push("Ada laporan nyeri sendi berulang.");
  }

  // Check if same exercise declined across last 2 logged dates
  const byEx = new Map<string, Map<string, number>>();
  for (const log of params.recentSetLogs) {
    const score = (log.plateKg + 1) * log.reps;
    let dates = byEx.get(log.exerciseId);
    if (!dates) {
      dates = new Map();
      byEx.set(log.exerciseId, dates);
    }
    dates.set(log.date, Math.max(dates.get(log.date) ?? 0, score));
  }
  let dropCount = 0;
  for (const [, dateMap] of byEx) {
    const ordered = Array.from(dateMap.entries()).sort((a, b) =>
      a[0].localeCompare(b[0]),
    );
    if (ordered.length >= 3) {
      const n = ordered.length;
      if (ordered[n - 1][1] < ordered[n - 2][1] && ordered[n - 2][1] < ordered[n - 3][1]) {
        dropCount++;
      }
    }
  }
  if (dropCount > 0) {
    reasons.push("Performa turun 2 sesi beruntun pada gerakan yang sama.");
  }

  return { recommended: reasons.length > 0, reasons };
}

export function computeWeeklyMuscleVolume(
  logs: SetLog[],
  exercisesById: Record<string, Exercise>,
  daysWindow = 7,
): Record<MuscleGroup, number> {
  const totals: Record<MuscleGroup, number> = {
    deltoid_ant: 0,
    deltoid_lat: 0,
    deltoid_post: 0,
    biceps: 0,
    brachialis: 0,
    triceps: 0,
    lats: 0,
    upper_back: 0,
    chest: 0,
    quads: 0,
    hamstrings: 0,
    glutes: 0,
    core: 0,
  };
  const cutoff = Date.now() - daysWindow * 86_400_000;
  for (const log of logs) {
    const t = new Date(`${log.date}T12:00:00Z`).getTime();
    if (Number.isFinite(t) && t < cutoff) continue;
    const ex = exercisesById[log.exerciseId];
    if (!ex) continue;
    for (const m of ex.primaryMuscles) totals[m] += 1;
    for (const m of ex.secondaryMuscles) totals[m] += 0.5;
  }
  return totals;
}

/**
 * Total session tonnage (kg) based on totalKg * reps for loaded sets (and plateKg/0 for bodyweight).
 */
export function computeSessionVolumeKg(logs: SetLog[]): number {
  const sum = logs.reduce((acc, l) => {
    const load = l.equipmentMode === "bodyweight" ? Math.max(0, l.plateKg) : Math.max(0, l.totalKg);
    return acc + load * Math.max(0, l.reps);
  }, 0);
  return Math.round(sum * 10) / 10;
}

/**
 * Compares current session volume against the most recent completed session for the same program day.
 */
export function compareSessionVolume(params: {
  currentLogs: SetLog[];
  dayId: string;
  currentSessionId: string;
  sessions: Session[];
  historicalLogs: SetLog[];
}): {
  currentVolumeKg: number;
  prevVolumeKg: number | null;
  deltaPct: number | null;
  prevDate: string | null;
} {
  const currentVolumeKg = computeSessionVolumeKg(params.currentLogs);
  const prevSameDay = [...params.sessions]
    .filter((s) => s.dayId === params.dayId && s.id !== params.currentSessionId && s.completed)
    .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt))[0];

  if (!prevSameDay) {
    return { currentVolumeKg, prevVolumeKg: null, deltaPct: null, prevDate: null };
  }

  const prevLogs = params.historicalLogs.filter((l) => l.sessionId === prevSameDay.id);
  const prevVolumeKg = computeSessionVolumeKg(prevLogs);
  if (prevVolumeKg <= 0) {
    return { currentVolumeKg, prevVolumeKg: null, deltaPct: null, prevDate: prevSameDay.date };
  }

  const deltaPct = Math.round(((currentVolumeKg - prevVolumeKg) / prevVolumeKg) * 100);
  return { currentVolumeKg, prevVolumeKg, deltaPct, prevDate: prevSameDay.date };
}
