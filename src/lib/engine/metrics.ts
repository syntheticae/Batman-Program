import type { Measurement, ProteinPreset } from "@/types/domain";

export function inchesToCm(inches: number): number {
  return Math.round(inches * 2.54 * 10) / 10;
}

export function cmToInches(cm: number): number {
  return Math.round((cm / 2.54) * 100) / 100;
}

export function computeMovingAverage(
  points: { date: string; value: number }[],
  windowDays = 7,
): { date: string; value: number; avg: number }[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((pt, idx) => {
    const ptMs = new Date(`${pt.date}T12:00:00Z`).getTime();
    const cutoff = ptMs - (windowDays - 1) * 86_400_000;
    const inWin = sorted
      .slice(0, idx + 1)
      .filter((p) => new Date(`${p.date}T12:00:00Z`).getTime() >= cutoff);
    const sum = inWin.reduce((acc, cur) => acc + cur.value, 0);
    return {
      date: pt.date,
      value: pt.value,
      avg: Math.round((sum / Math.max(inWin.length, 1)) * 100) / 100,
    };
  });
}

export function computeReadinessScore(input: {
  sleepHours: number;
  energy: number;
  soreness: number;
}): { score: number; label: string; guidance: string } {
  const sleepPts = Math.max(0, Math.min(45, ((input.sleepHours - 4) / 4.5) * 45));
  const energyPts = Math.max(0, Math.min(35, ((input.energy - 1) / 4) * 35));
  const sorenessPts = Math.max(0, Math.min(20, ((5 - input.soreness) / 4) * 20));
  const score = Math.round(sleepPts + energyPts + sorenessPts);

  if (score >= 78) {
    return {
      score,
      label: "Siap dorong",
      guidance: "Kondisi prima. Kejar target rep atas hari ini.",
    };
  }
  if (score >= 55) {
    return {
      score,
      label: "Stabil",
      guidance: "Fokus teknik rapi dan sisakan 1–2 rep.",
    };
  }
  return {
    score,
    label: "Perlu pemulihan",
    guidance: "Jaga tempo, jangan paksa ke gagal, atau ambil hari jalan santai.",
  };
}

export function evaluateWaistPlateau(measurements: Measurement[]): {
  plateaued: boolean;
  message: string | null;
} {
  const sorted = [...measurements]
    .filter((m) => m.waistCm > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length < 2) return { plateaued: false, message: null };

  const first = sorted[0];
  const latest = sorted[sorted.length - 1];
  const spanDays =
    (new Date(`${latest.date}T12:00:00Z`).getTime() -
      new Date(`${first.date}T12:00:00Z`).getTime()) /
    86_400_000;

  if (spanDays < 21 || latest.waistCm < 85.5) {
    return { plateaued: false, message: null };
  }

  const waistDelta = latest.waistCm - first.waistCm;
  const weightDelta =
    latest.weightKg && first.weightKg ? latest.weightKg - first.weightKg : 0;

  if (waistDelta >= -0.3 && weightDelta >= -0.2) {
    return {
      plateaued: true,
      message:
        "Pinggang & berat rata-rata bertahan ≥21 hari. Kurangi sekitar ¼ porsi nasi atau tambah +2.000 langkah/hari.",
    };
  }
  return { plateaued: false, message: null };
}

export function computeProteinTotal(
  counts: Record<string, number>,
  presets: ProteinPreset[],
): number {
  return presets.reduce((sum, p) => sum + (counts[p.id] ?? 0) * p.grams, 0);
}
