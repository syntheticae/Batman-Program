import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  batmanDb,
  clearActiveDraft,
  ensureSeeded,
  exportPhotosBackupJson,
  getActiveDraft,
  importFullBackupJson,
  resetDatabaseForTests,
  saveActiveDraft,
} from "./batmanDb";
import type { WorkoutDraft } from "@/types/domain";

describe("Dexie v2 workout draft & separate photo backup", () => {
  beforeEach(async () => {
    await resetDatabaseForTests();
    await ensureSeeded();
  });

  it("persists, restores, and clears an active workout draft across reload", async () => {
    const draft: WorkoutDraft = {
      id: "active",
      dayId: "sen",
      sessionDate: "2026-12-17",
      sessionId: "sess-123",
      startedAt: "2026-12-17T00:10:00.000Z",
      slotIndex: 1,
      loggedSets: [
        {
          id: "log-1",
          sessionId: "sess-123",
          date: "2026-12-17",
          slotId: "vertical_push",
          exerciseId: "overhead_press",
          equipmentMode: "adjustable_pair",
          setNumber: 1,
          plateKg: 7,
          handleKg: 0.5,
          totalKg: 7.5,
          platesPerSide: [2, 1.5],
          reps: 8,
          createdAt: "2026-12-17T00:12:00.000Z",
        },
      ],
      swapRecords: [],
      sessionSwaps: {},
      restEndsAt: Date.now() + 90_000,
      restTotalSec: 90,
      updatedAt: "2026-12-17T00:12:00.000Z",
    };

    await saveActiveDraft(draft);
    const restored = await getActiveDraft();
    expect(restored?.sessionId).toBe("sess-123");
    expect(restored?.slotIndex).toBe(1);
    expect(restored?.loggedSets).toHaveLength(1);
    expect(restored?.loggedSets[0].reps).toBe(8);

    await clearActiveDraft();
    expect(await getActiveDraft()).toBeUndefined();
  });

  it("exports and restores separate backup-photos.json cleanly", async () => {
    await batmanDb.photos.put({
      id: "ph-test-1",
      date: "2026-12-17",
      pose: "depan",
      dataUrl: "data:image/jpeg;base64,/9j/4AAQ",
      thumbDataUrl: "data:image/jpeg;base64,/9j/4AAQ",
    });

    const photosJson = await exportPhotosBackupJson();
    await batmanDb.photos.clear();
    expect(await batmanDb.photos.count()).toBe(0);

    const res = await importFullBackupJson(photosJson);
    expect(res.restoredPhotos).toBe(1);
    expect(await batmanDb.photos.count()).toBe(1);
  });
});
