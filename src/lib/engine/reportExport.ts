import type {
  CheckIn,
  EquipmentConfig,
  Exercise,
  ExerciseSwap,
  Measurement,
  MeasurementProtocol,
  ProgramDay,
  Session,
  SetLog,
  UserProfile,
} from "@/types/domain";
import { formatWeightId } from "./plates";
import { calculateEpley1RM, computeWeeklyMuscleVolume, detectDeloadTrigger } from "./progression";
import { computeMovingAverage } from "./metrics";

export interface ReportDataset {
  profile: UserProfile;
  equipment: EquipmentConfig;
  protocol: MeasurementProtocol;
  programDays: ProgramDay[];
  exercisesById: Record<string, Exercise>;
  swaps: ExerciseSwap[];
  sessions: Session[];
  setLogs: SetLog[];
  measurements: Measurement[];
  checkIns: CheckIn[];
}

function filterByDays<T extends { date: string }>(
  items: T[],
  rangeDays: 28 | 84 | "all",
): T[] {
  if (rangeDays === "all" || items.length === 0) return items;
  const maxDate = items.reduce(
    (latest, cur) => (cur.date > latest ? cur.date : latest),
    items[0].date,
  );
  const cutoff =
    new Date(`${maxDate}T12:00:00Z`).getTime() - rangeDays * 86_400_000;
  return items.filter(
    (it) => new Date(`${it.date}T12:00:00Z`).getTime() >= cutoff,
  );
}

export function generateAiMarkdownReport(
  data: ReportDataset,
  rangeDays: 28 | 84 | "all",
): string {
  const logs = filterByDays(data.setLogs, rangeDays);
  const sessions = filterByDays(data.sessions, rangeDays);
  const checkIns = filterByDays(data.checkIns, rangeDays);
  const measurements = [...data.measurements].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const latestM = measurements[measurements.length - 1];
  const firstM = measurements[0];

  const handleNote = data.equipment.handleEstimated
    ? `${formatWeightId(data.equipment.handleWithCollarsKg)} (estimasi)`
    : `${formatWeightId(data.equipment.handleWithCollarsKg)} (terukur)`;

  const volume = computeWeeklyMuscleVolume(logs, data.exercisesById, 7);
  const deload = detectDeloadTrigger({
    recentSessions: sessions,
    recentSetLogs: logs,
    recentCheckIns: checkIns,
  });

  // Top plate-based e1RM per exercise
  const bestByEx = new Map<string, { plateKg: number; reps: number; e1rm: number }>();
  for (const log of logs) {
    const e1rm = calculateEpley1RM(log.plateKg, log.reps);
    const cur = bestByEx.get(log.exerciseId);
    if (!cur || e1rm > cur.e1rm) {
      bestByEx.set(log.exerciseId, { plateKg: log.plateKg, reps: log.reps, e1rm });
    }
  }

  const lines: string[] = [
    `# Laporan Latihan Personal — Batman (${rangeDays === "all" ? "Semua Riwayat" : `${rangeDays} Hari Terakhir`})`,
    "",
    "## 1. Profil & Target Fisik",
    `- Usia: ${data.profile.age} tahun · Tinggi: ${data.profile.heightCm} cm · Berat awal: ${data.profile.startingWeightKg} kg`,
    `- Tujuan: bahu & lengan lebar (siluet V lean, tidak bulky), kaki proporsional tidak membesar, pinggang turun menuju ±${data.profile.targetWaistCm} cm.`,
    `- Target harian: ${data.profile.stepTarget} langkah · Protein ±${data.profile.proteinTargetRangeG[0]}–${data.profile.proteinTargetRangeG[1]} g (telur, tempe, tahu).`,
    "",
    "## 2. Peralatan & Akuntansi Beban",
    `- Set adjustable 20 kg: plat 4×2 kg, 4×1,5 kg, 4×1,25 kg + batang penghubung 40 cm (${formatWeightId(data.equipment.connectorRodKg)}).`,
    `- Berat 1 handle + 2 mur: ${handleNote} (disimpan terpisah dari \`plateKg\`; progresi berbasis plat murni).`,
    `- Sepasang dumbbell tetap: ${data.equipment.fixedDumbbellsKg.map(formatWeightId).join(", ")} · Pull-up bar: ${data.equipment.hasPullUpBar ? "Ada" : "Tidak ada"}.`,
    "",
    "## 3. Pengukuran Tubuh (Tren Terpisah — Lebar bahu & lingkar pinggang tidak dihitung rasio)",
    `- Protokol terkunci: lengan ${data.protocol.armState ?? "belum dikunci"} (${data.protocol.armSide ?? "-"}), pinggang ${data.protocol.waistPoint ?? "belum dikunci"}.`,
  ];

  if (latestM) {
    const weightMa = computeMovingAverage(
      measurements.filter((m) => m.weightKg).map((m) => ({ date: m.date, value: m.weightKg! })),
    );
    const lastWeightMa = weightMa[weightMa.length - 1]?.avg;
    const chestText = latestM.chestCm !== undefined ? `${latestM.chestCm} cm` : "belum diukur";
    lines.push(
      `- Awal (${firstM.date}): pinggang ${firstM.waistCm} cm (${firstM.waistIn} in), lengan ${firstM.armCm ?? "-"} cm, lebar bahu ${firstM.shoulderWidthCm ?? "-"} cm.`,
      `- Terbaru (${latestM.date}): pinggang ${latestM.waistCm} cm (${latestM.waistIn} in), lengan ${latestM.armCm ?? "-"} cm, lebar bahu ${latestM.shoulderWidthCm ?? "-"} cm, dada ${chestText}, berat ${latestM.weightKg ?? "-"} kg (MA 7h: ${lastWeightMa ?? "-"} kg).`,
    );
  }

  lines.push(
    "",
    "## 4. Riwayat Pergantian Gerakan (Alternatif & Kenyamanan)",
    data.swaps.length
      ? data.swaps
          .map(
            (sw) =>
              `- ${sw.date}: \`${sw.fromExerciseId}\` → \`${sw.toExerciseId}\` (${sw.scope === "permanent" ? "utama" : "sesi"}) — Alasan: ${sw.reason}`,
          )
          .join("\n")
      : "- Belum ada pergantian tambahan.",
    "",
    "## 5. Volume Mingguan (7 Hari Terakhir) & e1RM Plat",
    `- Sesi selesai: ${sessions.filter((s) => s.completed).length} · Peringatan deload: ${deload.recommended ? deload.reasons.join("; ") : "Tidak ada"}.`,
    `- Set efektif: Delt samping ${volume.deltoid_lat}, Delt depan ${volume.deltoid_ant}, Delt belakang ${volume.deltoid_post}, Lat ${volume.lats}, Bisep ${volume.biceps}, Trisep ${volume.triceps}, Quad ${volume.quads}.`,
    "",
    "| Gerakan | Plat Terbaik | Rep | e1RM Plat |",
    "|---|---:|---:|---:|",
  );

  for (const [exId, best] of bestByEx.entries()) {
    const name = data.exercisesById[exId]?.name ?? exId;
    lines.push(
      `| ${name} | Plat ${formatWeightId(best.plateKg)} | ${best.reps} | ${formatWeightId(best.e1rm)} |`,
    );
  }

  const discomfortLogs = logs.filter(
    (l) => l.discomfort && l.discomfort !== "nyaman",
  );
  lines.push(
    "",
    "## 6. Catatan Ketidaknyamanan Sendi",
    discomfortLogs.length
      ? discomfortLogs
          .map(
            (l) =>
              `- ${l.date} · ${data.exercisesById[l.exerciseId]?.name ?? l.exerciseId} (${l.discomfort}): ${l.discomfortNote ?? "-"}`,
          )
          .join("\n")
      : "- Tidak ada keluhan nyeri tercatat pada periode ini.",
    "",
    "## 7. Log Set Terbaru (maks 40 baris)",
    "| Tanggal | Gerakan | Mode | Set | Plat | Handle | Total | Rep | RIR | Nyaman |",
    "|---|---|---|---:|---:|---:|---:|---:|---:|---|",
  );

  for (const l of logs.slice(-40)) {
    const name = data.exercisesById[l.exerciseId]?.name ?? l.exerciseId;
    const rirText = l.rir !== undefined ? (l.rir >= 3 ? "3+" : String(l.rir)) : "-";
    lines.push(
      `| ${l.date} | ${name} | ${l.equipmentMode} | ${l.setNumber} | ${formatWeightId(l.plateKg)} | ${formatWeightId(l.handleKg)} | ${formatWeightId(l.totalKg)} | ${l.reps} | ${rirText} | ${l.discomfort ?? "nyaman"} |`,
    );
  }

  lines.push(
    "",
    "## 8. Pertanyaan untuk AI Coach",
    "1. Berdasarkan tren plat & e1RM di atas, gerakan mana yang sudah siap naik ke anak tangga plat berikutnya atau perlu jembatan tempo?",
    "2. Apakah perkembangan lingkar pinggang dan lebar bahu sudah mengarah ke siluet V lean tanpa membuat kaki membesar?",
    "3. Dengan rata-rata tidur, langkah, dan protein tambahan di atas, perlu penyesuaian volume atau porsi harian?",
  );

  return lines.join("\n");
}

export function generateSetLogsCsv(
  logs: SetLog[],
  exercisesById: Record<string, Exercise>,
): string {
  const header =
    "date,sessionId,exerciseId,exerciseName,equipmentMode,setNumber,plateKg,handleKg,totalKg,reps,rir,discomfort,isPR";
  const rows = logs.map((l) => {
    const name = (exercisesById[l.exerciseId]?.name ?? l.exerciseId).replace(/,/g, " ");
    return [
      l.date,
      l.sessionId,
      l.exerciseId,
      name,
      l.equipmentMode,
      l.setNumber,
      l.plateKg,
      l.handleKg,
      l.totalKg,
      l.reps,
      l.rir ?? "",
      l.discomfort ?? "nyaman",
      l.isPR ? "true" : "false",
    ].join(",");
  });
  return [header, ...rows].join("\n");
}

export function generateMeasurementsCsv(measurements: Measurement[]): string {
  const header =
    "date,waistCm,waistIn,armCm,armIn,shoulderWidthCm,shoulderWidthIn,chestCm,chestIn,weightKg,note";
  const rows = measurements.map((m) =>
    [
      m.date,
      m.waistCm,
      m.waistIn,
      m.armCm ?? "",
      m.armIn ?? "",
      m.shoulderWidthCm ?? "",
      m.shoulderWidthIn ?? "",
      m.chestCm ?? "",
      m.chestIn ?? "",
      m.weightKg ?? "",
      (m.note ?? "").replace(/,/g, " "),
    ].join(","),
  );
  return [header, ...rows].join("\n");
}
