import Dexie, { type Table } from "dexie";
import type {
  AppSettings,
  CheckIn,
  ExerciseSwap,
  Measurement,
  ProgressPhoto,
  Session,
  SetLog,
  WorkoutDraft,
} from "@/types/domain";
import {
  DEFAULT_SETTINGS,
  SEED_MEASUREMENT,
  SEED_SESSION,
  SEED_SET_LOGS,
  SEED_SWAP,
} from "@/data/seed";

export class BatmanDatabase extends Dexie {
  settings!: Table<AppSettings, "singleton">;
  exerciseSwaps!: Table<ExerciseSwap, string>;
  sessions!: Table<Session, string>;
  setLogs!: Table<SetLog, string>;
  measurements!: Table<Measurement, string>;
  photos!: Table<ProgressPhoto, string>;
  checkIns!: Table<CheckIn, string>;
  drafts!: Table<WorkoutDraft, "active">;

  constructor() {
    super("batman-db");
    this.version(1).stores({
      settings: "id",
      exerciseSwaps: "id, slotId, date, scope",
      sessions: "id, date, dayId",
      setLogs: "id, sessionId, date, exerciseId, slotId",
      measurements: "id, date",
      photos: "id, date, pose",
      checkIns: "id, date",
    });
    this.version(2).stores({
      settings: "id",
      exerciseSwaps: "id, slotId, date, scope",
      sessions: "id, date, dayId",
      setLogs: "id, sessionId, date, exerciseId, slotId",
      measurements: "id, date",
      photos: "id, date, pose",
      checkIns: "id, date",
      drafts: "id",
    });
  }
}

export const batmanDb = new BatmanDatabase();

export async function getActiveDraft(): Promise<WorkoutDraft | undefined> {
  return batmanDb.drafts.get("active");
}

export async function saveActiveDraft(draft: WorkoutDraft): Promise<void> {
  await batmanDb.drafts.put({ ...draft, id: "active", updatedAt: new Date().toISOString() });
}

export async function clearActiveDraft(): Promise<void> {
  await batmanDb.drafts.delete("active");
}

export interface BatmanBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  settings: AppSettings[];
  exerciseSwaps: ExerciseSwap[];
  sessions: Session[];
  setLogs: SetLog[];
  measurements: Measurement[];
  checkIns: CheckIn[];
  photosMeta: { id: string; date: string; pose: string; note?: string }[];
}

export async function ensureSeeded(): Promise<AppSettings> {
  const existing = await batmanDb.settings.get("singleton");
  if (!existing) {
    await batmanDb.transaction(
      "rw",
      [
        batmanDb.settings,
        batmanDb.measurements,
        batmanDb.sessions,
        batmanDb.setLogs,
        batmanDb.exerciseSwaps,
      ],
      async () => {
        await batmanDb.settings.put(DEFAULT_SETTINGS);
        await batmanDb.measurements.put(SEED_MEASUREMENT);
        await batmanDb.sessions.put(SEED_SESSION);
        await batmanDb.setLogs.bulkPut(SEED_SET_LOGS);
        await batmanDb.exerciseSwaps.put(SEED_SWAP);
      },
    );
    return DEFAULT_SETTINGS;
  }
  return existing;
}

export async function exportFullBackupJson(): Promise<string> {
  const [settings, exerciseSwaps, sessions, setLogs, measurements, checkIns, photos] =
    await Promise.all([
      batmanDb.settings.toArray(),
      batmanDb.exerciseSwaps.toArray(),
      batmanDb.sessions.toArray(),
      batmanDb.setLogs.toArray(),
      batmanDb.measurements.toArray(),
      batmanDb.checkIns.toArray(),
      batmanDb.photos.toArray(),
    ]);
  const payload: BatmanBackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    exerciseSwaps,
    sessions,
    setLogs,
    measurements,
    checkIns,
    photosMeta: photos.map((p) => ({
      id: p.id,
      date: p.date,
      pose: p.pose,
      note: p.note,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export interface BatmanPhotosBackupPayload {
  schemaVersion: 1;
  kind: "photos";
  exportedAt: string;
  photos: ProgressPhoto[];
}

export async function exportPhotosBackupJson(): Promise<string> {
  const photos = await batmanDb.photos.toArray();
  const payload: BatmanPhotosBackupPayload = {
    schemaVersion: 1,
    kind: "photos",
    exportedAt: new Date().toISOString(),
    photos,
  };
  return JSON.stringify(payload);
}

export async function importFullBackupJson(rawJson: string): Promise<{
  restoredSetLogs: number;
  restoredMeasurements: number;
  restoredSessions: number;
  restoredPhotos: number;
}> {
  const parsed = JSON.parse(rawJson) as Partial<BatmanBackupPayload & BatmanPhotosBackupPayload>;
  if (!parsed || parsed.schemaVersion !== 1) {
    throw new Error("Format backup.json tidak valid.");
  }

  // Separate backup-photos.json support
  if (parsed.kind === "photos" && Array.isArray(parsed.photos)) {
    if (parsed.photos.length > 0) {
      await batmanDb.photos.bulkPut(parsed.photos);
    }
    return {
      restoredSetLogs: 0,
      restoredMeasurements: 0,
      restoredSessions: 0,
      restoredPhotos: parsed.photos.length,
    };
  }

  if (!Array.isArray(parsed.setLogs)) {
    throw new Error("Format backup.json tidak valid.");
  }

  await batmanDb.transaction(
    "rw",
    [
      batmanDb.settings,
      batmanDb.exerciseSwaps,
      batmanDb.sessions,
      batmanDb.setLogs,
      batmanDb.measurements,
      batmanDb.checkIns,
      batmanDb.photos,
    ],
    async () => {
      if (parsed.settings?.length) await batmanDb.settings.bulkPut(parsed.settings);
      if (parsed.exerciseSwaps?.length)
        await batmanDb.exerciseSwaps.bulkPut(parsed.exerciseSwaps);
      if (parsed.sessions?.length) await batmanDb.sessions.bulkPut(parsed.sessions);
      if (parsed.setLogs?.length) await batmanDb.setLogs.bulkPut(parsed.setLogs);
      if (parsed.measurements?.length)
        await batmanDb.measurements.bulkPut(parsed.measurements);
      if (parsed.checkIns?.length) await batmanDb.checkIns.bulkPut(parsed.checkIns);
      if (Array.isArray(parsed.photos) && parsed.photos.length)
        await batmanDb.photos.bulkPut(parsed.photos);
    },
  );

  return {
    restoredSetLogs: parsed.setLogs.length,
    restoredMeasurements: parsed.measurements?.length ?? 0,
    restoredSessions: parsed.sessions?.length ?? 0,
    restoredPhotos: Array.isArray(parsed.photos) ? parsed.photos.length : 0,
  };
}

export async function resetDatabaseForTests(): Promise<void> {
  await Promise.all([
    batmanDb.settings.clear(),
    batmanDb.exerciseSwaps.clear(),
    batmanDb.sessions.clear(),
    batmanDb.setLogs.clear(),
    batmanDb.measurements.clear(),
    batmanDb.photos.clear(),
    batmanDb.checkIns.clear(),
    batmanDb.drafts.clear(),
  ]);
}
