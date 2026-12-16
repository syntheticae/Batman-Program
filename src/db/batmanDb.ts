import Dexie, { type Table } from "dexie";
import type {
  AppSettings,
  CheckIn,
  ExerciseSwap,
  Measurement,
  ProgressPhoto,
  Session,
  SetLog,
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
  }
}

export const batmanDb = new BatmanDatabase();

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

export async function importFullBackupJson(rawJson: string): Promise<{
  restoredSetLogs: number;
  restoredMeasurements: number;
  restoredSessions: number;
}> {
  const parsed = JSON.parse(rawJson) as BatmanBackupPayload;
  if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.setLogs)) {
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
    },
  );

  return {
    restoredSetLogs: parsed.setLogs.length,
    restoredMeasurements: parsed.measurements?.length ?? 0,
    restoredSessions: parsed.sessions?.length ?? 0,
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
  ]);
}
