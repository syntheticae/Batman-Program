export type EquipmentMode =
  | "fixed_pair"
  | "adjustable_pair"
  | "adjustable_single"
  | "short_barbell"
  | "bodyweight";

export type MuscleGroup =
  | "deltoid_ant"
  | "deltoid_lat"
  | "deltoid_post"
  | "biceps"
  | "brachialis"
  | "triceps"
  | "lats"
  | "upper_back"
  | "chest"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "core";

export type DiscomfortLevel = "nyaman" | "sedikit_tidak_nyaman" | "nyeri";

export interface EquipmentConfig {
  /** Berat 1 bar halter + 2 mur pengunci dalam kg */
  handleWithCollarsKg: number;
  /** True jika pengguna memilih estimasi 0,5 kg sementara */
  handleEstimated: boolean;
  /** Berat 1 batang penghubung 40 cm (kg) */
  connectorRodKg: number;
  /** Jumlah keping plat total */
  plateInventory: {
    2: number;
    1.5: number;
    1.25: number;
  };
  fixedDumbbellsKg: number[];
  maxPlatesPerSleeve: number;
  hasPullUpBar: boolean;
  hasBench: boolean;
}

export interface MeasurementProtocol {
  locked: boolean;
  armState: "rileks" | "menekuk" | null;
  armSide: "kanan" | "kiri" | null;
  waistPoint: "pusar" | "tersempit" | null;
  lockedAt?: string;
}

export interface UserProfile {
  name: string;
  age: number;
  heightCm: number;
  startingWeightKg: number;
  targetWaistCm: number;
  proteinTargetRangeG: [number, number];
  stepTarget: number;
}

export interface ProteinPreset {
  id: string;
  label: string;
  grams: number;
}

export interface AppSettings {
  id: "singleton";
  onboarded: boolean;
  equipment: EquipmentConfig;
  protocol: MeasurementProtocol;
  profile: UserProfile;
  proteinPresets: ProteinPreset[];
  activeBlock: "fondasi" | "progresi" | "deload";
  scheduleMode?: "calendar" | "cycle";
  cycleDayIndex?: number;
  lastBackupAt?: string;
  weeklyMeasureReminder?: boolean;
}

export interface Exercise {
  id: string;
  slotId: string;
  name: string;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  allowedModes: EquipmentMode[];
  defaultMode: EquipmentMode;
  requiresBench: boolean;
  requiresPullUpBar: boolean;
  usesConnectorRod: boolean;
  repRange: [number, number];
  defaultSets: number;
  restSec: number;
  tempo: string;
  rirTarget: string;
  allowFailure: boolean;
  isRecovery?: boolean;
  flaggedUncomfortable?: boolean;
  flagReason?: string;
  equivalentNote: string;
  cues: [string, string, string];
  mistakes: [string, string];
  cameraAngle: "front" | "side" | "iso" | "top";
  posePresetId: string;
}

export interface ProgramSlotItem {
  slotId: string;
  defaultExerciseId: string;
  setsOverride?: number;
  supersetGroup?: string;
}

export interface ProgramDay {
  id: string;
  dayIndex: number; // 0 = Sen, 6 = Min
  shortDay: string;
  title: string;
  focus: string;
  estMinutes: number;
  isRecovery: boolean;
  slots: ProgramSlotItem[];
  recoveryChecklist?: string[];
  notes?: string;
}

export interface ExerciseSwap {
  id: string;
  slotId: string;
  fromExerciseId: string;
  toExerciseId: string;
  scope: "session" | "permanent";
  reason: string;
  date: string;
  sessionId?: string;
}

export interface Session {
  id: string;
  date: string; // YYYY-MM-DD
  startedAt: string;
  finishedAt?: string;
  dayId: string;
  dayTitle: string;
  durationSec: number;
  blockPhase: "fondasi" | "progresi" | "deload";
  completed: boolean;
  notes?: string;
  readinessScore?: number;
}

export interface SetLog {
  id: string;
  sessionId: string;
  date: string;
  slotId: string;
  exerciseId: string;
  equipmentMode: EquipmentMode;
  setNumber: number;
  /** Berat total plat murni (tanpa handle/mur) */
  plateKg: number;
  /** Berat handle + 2 mur (atau 2 handle + batang penghubung) */
  handleKg: number;
  /** plateKg + handleKg */
  totalKg: number;
  platesPerSide: number[];
  handleUnknownAtLog?: boolean;
  reps: number;
  rir?: number;
  discomfort?: DiscomfortLevel;
  discomfortNote?: string;
  isPR?: boolean;
  createdAt: string;
}

export interface Measurement {
  id: string;
  date: string;
  waistCm: number;
  waistIn: number;
  armCm?: number;
  armIn?: number;
  shoulderWidthCm?: number;
  shoulderWidthIn?: number;
  chestCm?: number;
  chestIn?: number;
  weightKg?: number;
  note?: string;
}

export type PhotoPose = "depan" | "samping" | "belakang";

export interface ProgressPhoto {
  id: string;
  date: string;
  pose: PhotoPose;
  dataUrl: string;
  thumbDataUrl: string;
  note?: string;
}

export interface CheckIn {
  id: string;
  date: string;
  sleepHours: number;
  energy: 1 | 2 | 3 | 4 | 5;
  soreness: 1 | 2 | 3 | 4 | 5;
  steps: number;
  proteinItems: { presetId: string; label: string; count: number; gramsEach: number }[];
  totalAddedProteinG: number;
  readinessScore: number;
}

export interface WorkoutDraft {
  id: "active";
  dayId: string;
  sessionDate: string;
  sessionId: string;
  startedAt: string;
  slotIndex: number;
  loggedSets: SetLog[];
  swapRecords: ExerciseSwap[];
  sessionSwaps: Record<string, string>;
  restEndsAt?: number;
  restTotalSec?: number;
  lightMode?: boolean;
  notes?: string;
  updatedAt: string;
}
