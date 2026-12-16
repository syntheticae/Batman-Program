import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  batmanDb,
  ensureSeeded,
  exportFullBackupJson,
  importFullBackupJson,
  resetDatabaseForTests,
} from "./batmanDb";

describe("batmanDb & backup/restore", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
  });

  it("seeds Dec 12 measurement, Dec 13 session 1, and triceps kickback swap", async () => {
    await ensureSeeded();
    const ms = await batmanDb.measurements.toArray();
    expect(ms.some((m) => m.date === "2026-12-12" && m.waistIn === 35)).toBe(true);

    const logs = await batmanDb.setLogs.toArray();
    expect(logs.some((l) => l.exerciseId === "overhead_press" && l.plateKg === 7)).toBe(true);
    expect(logs.some((l) => l.exerciseId === "lateral_raise" && l.plateKg === 3)).toBe(true);

    const swaps = await batmanDb.exerciseSwaps.toArray();
    expect(swaps.some((s) => s.toExerciseId === "triceps_kickback")).toBe(true);
  });

  it("exports & restores full backup JSON cleanly without duplicating IDs", async () => {
    await ensureSeeded();
    await batmanDb.checkIns.put({
      id: "chk-1",
      date: "2026-12-16",
      sleepHours: 7.5,
      energy: 4,
      soreness: 2,
      steps: 8800,
      proteinItems: [{ presetId: "telur", label: "Telur", count: 3, gramsEach: 6 }],
      totalAddedProteinG: 18,
      readinessScore: 84,
    });
    const json = await exportFullBackupJson();
    await resetDatabaseForTests();
    const res = await importFullBackupJson(json);
    expect(res.restoredSetLogs).toBe(8);
    expect(await batmanDb.checkIns.count()).toBe(1);
    // Import twice to verify zero duplication
    await importFullBackupJson(json);
    expect(await batmanDb.setLogs.count()).toBe(8);
    expect(await batmanDb.checkIns.count()).toBe(1);
  });
});
