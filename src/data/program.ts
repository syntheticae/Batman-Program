import type { AppSettings, ProgramDay } from "@/types/domain";

export const BASE_PROGRAM_DAYS: ProgramDay[] = [
  {
    id: "sen",
    dayIndex: 0,
    shortDay: "SEN",
    title: "Dorong · Bahu",
    focus: "Bahu depan & samping + trisep",
    estMinutes: 40,
    isRecovery: false,
    slots: [
      { slotId: "vertical_push", defaultExerciseId: "overhead_press", setsOverride: 3 },
      { slotId: "lateral_delt", defaultExerciseId: "lateral_raise", setsOverride: 3, supersetGroup: "A" },
      { slotId: "triceps", defaultExerciseId: "triceps_kickback", setsOverride: 3, supersetGroup: "A" },
      { slotId: "horizontal_push", defaultExerciseId: "push_up", setsOverride: 2 },
    ],
    notes: "Superset A (Lateral Raise + Kickback) menghemat ±30% waktu sesi.",
  },
  {
    id: "sel",
    dayIndex: 1,
    shortDay: "SEL",
    title: "Tarik · Lengan",
    focus: "Lebar lat + bisep & bahu belakang",
    estMinutes: 45,
    isRecovery: false,
    slots: [
      { slotId: "vertical_pull", defaultExerciseId: "pull_up", setsOverride: 4 },
      { slotId: "horizontal_pull", defaultExerciseId: "staggered_row", setsOverride: 3 },
      { slotId: "biceps", defaultExerciseId: "db_curl", setsOverride: 3 },
      { slotId: "brachialis", defaultExerciseId: "hammer_curl", setsOverride: 2 },
      { slotId: "lateral_delt", defaultExerciseId: "lateral_raise", setsOverride: 2, supersetGroup: "B" },
      { slotId: "rear_delt", defaultExerciseId: "rear_delt_fly", setsOverride: 2, supersetGroup: "B" },
    ],
  },
  {
    id: "rab",
    dayIndex: 2,
    shortDay: "RAB",
    title: "Pemulihan Aktif",
    focus: "Mobilitas bahu & langkah harian",
    estMinutes: 30,
    isRecovery: true,
    slots: [
      { slotId: "recovery_mobility", defaultExerciseId: "arm_circles_recovery", setsOverride: 3 },
    ],
    recoveryChecklist: [
      "Jalan kaki 8.000–10.000 langkah santai",
      "Arm circles depan & belakang",
      "Rear delt fly 3 kg 3×15 santai (jauh dari gagal)",
    ],
  },
  {
    id: "kam",
    dayIndex: 3,
    shortDay: "KAM",
    title: "Dorong · Bahu",
    focus: "Bahu & dada atas + trisep",
    estMinutes: 40,
    isRecovery: false,
    slots: [
      { slotId: "vertical_push", defaultExerciseId: "overhead_press", setsOverride: 3 },
      { slotId: "lateral_delt", defaultExerciseId: "lateral_raise", setsOverride: 3, supersetGroup: "A" },
      { slotId: "triceps", defaultExerciseId: "triceps_kickback", setsOverride: 3, supersetGroup: "A" },
      { slotId: "horizontal_push", defaultExerciseId: "pike_push_up", setsOverride: 2 },
    ],
  },
  {
    id: "jum",
    dayIndex: 4,
    shortDay: "JUM",
    title: "Tarik · Lengan",
    focus: "Lat, lengan penuh & postur",
    estMinutes: 45,
    isRecovery: false,
    slots: [
      { slotId: "vertical_pull", defaultExerciseId: "pull_up", setsOverride: 4 },
      { slotId: "horizontal_pull", defaultExerciseId: "staggered_row", setsOverride: 3 },
      { slotId: "biceps", defaultExerciseId: "db_curl", setsOverride: 3 },
      { slotId: "brachialis", defaultExerciseId: "hammer_curl", setsOverride: 2 },
      { slotId: "lateral_delt", defaultExerciseId: "lateral_raise", setsOverride: 2, supersetGroup: "B" },
      { slotId: "rear_delt", defaultExerciseId: "rear_delt_fly", setsOverride: 2, supersetGroup: "B" },
    ],
  },
  {
    id: "sab",
    dayIndex: 5,
    shortDay: "SAB",
    title: "Kaki · Ringan",
    focus: "Pemeliharaan kaki tanpa bulky",
    estMinutes: 25,
    isRecovery: false,
    slots: [
      { slotId: "legs_quad", defaultExerciseId: "goblet_squat", setsOverride: 3 },
      { slotId: "legs_post", defaultExerciseId: "db_rdl", setsOverride: 3 },
    ],
    notes: "Volume dijaga ±6 set/minggu lalu jalan santai 20–30 menit.",
  },
  {
    id: "min",
    dayIndex: 6,
    shortDay: "MIN",
    title: "Pemulihan Aktif + Ukur",
    focus: "Jalan 8–10 rb langkah + foto & ukur pagi",
    estMinutes: 30,
    isRecovery: true,
    slots: [
      { slotId: "recovery_mobility", defaultExerciseId: "arm_circles_recovery", setsOverride: 2 },
    ],
    recoveryChecklist: [
      "Ukur pinggang, lengan, bahu, dada (pagi sebelum makan)",
      "Foto progres depan/samping/belakang",
      "Jalan 8.000–10.000 langkah santai + arm circles",
    ],
  },
];

export function getProgramDayWithBlock(
  dayId: string,
  block: AppSettings["activeBlock"],
): ProgramDay {
  const base =
    BASE_PROGRAM_DAYS.find((d) => d.id === dayId) ?? BASE_PROGRAM_DAYS[0];
  if (block === "fondasi" || base.isRecovery) {
    return base;
  }

  return {
    ...base,
    slots: base.slots.map((slot) => {
      const baseSets = slot.setsOverride ?? 3;
      if (block === "progresi") {
        const bump =
          slot.slotId === "lateral_delt" ||
          slot.slotId === "horizontal_pull" ||
          slot.slotId === "biceps" ||
          slot.slotId === "triceps"
            ? 1
            : 0;
        return { ...slot, setsOverride: baseSets + bump };
      }
      // deload: -30% set (minimum 1)
      return { ...slot, setsOverride: Math.max(1, Math.floor(baseSets * 0.7)) };
    }),
  };
}

export function getTodayProgramDayId(date = new Date()): string {
  const jsDay = date.getDay(); // 0=Min, 1=Sen ... 6=Sab
  const map = ["min", "sen", "sel", "rab", "kam", "jum", "sab"];
  return map[jsDay] ?? "sen";
}

export function resolveSlotExerciseId(
  slotId: string,
  defaultExerciseId: string,
  permanentSwaps: { slotId: string; toExerciseId: string; date: string }[],
  sessionSwaps: Record<string, string> = {},
): string {
  if (sessionSwaps[slotId]) return sessionSwaps[slotId];
  const perm = [...permanentSwaps]
    .filter((s) => s.slotId === slotId)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return perm?.toExerciseId ?? defaultExerciseId;
}
