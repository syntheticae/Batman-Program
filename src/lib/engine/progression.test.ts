import { describe, expect, it } from "vitest";
import { getPlateLadder } from "./plates";
import {
  calculateEpley1RM,
  computeWeeklyMuscleVolume,
  detectDeloadTrigger,
  detectPR,
  evaluateNextTarget,
} from "./progression";
import type { CheckIn, EquipmentConfig, Exercise, Session, SetLog } from "@/types/domain";

const equipA: EquipmentConfig = {
  handleWithCollarsKg: 0.5,
  handleEstimated: true,
  connectorRodKg: 0.4,
  plateInventory: { 2: 4, 1.5: 4, 1.25: 4 },
  fixedDumbbellsKg: [3],
  maxPlatesPerSleeve: 3,
  hasPullUpBar: true,
  hasBench: false,
};

const ohpExercise: Exercise = {
  id: "overhead_press",
  slotId: "vertical_push",
  name: "Overhead Press",
  primaryMuscles: ["deltoid_ant", "deltoid_lat"],
  secondaryMuscles: ["triceps"],
  allowedModes: ["adjustable_pair", "short_barbell"],
  defaultMode: "adjustable_pair",
  requiresBench: false,
  requiresPullUpBar: false,
  usesConnectorRod: false,
  repRange: [6, 10],
  defaultSets: 3,
  restSec: 120,
  tempo: "3-1-1",
  rirTarget: "1-2",
  allowFailure: false,
  equivalentNote: "",
  cues: ["a", "b", "c"],
  mistakes: ["x", "y"],
  cameraAngle: "front",
  posePresetId: "overhead_press",
};

const makeLog = (partial: Partial<SetLog>): SetLog => ({
  id: "s1",
  sessionId: "sess1",
  date: "2026-12-13",
  slotId: "vertical_push",
  exerciseId: "overhead_press",
  equipmentMode: "adjustable_pair",
  setNumber: 1,
  plateKg: 7,
  handleKg: 0.5,
  totalKg: 7.5,
  platesPerSide: [2, 1.5],
  reps: 10,
  discomfort: "nyaman",
  createdAt: "2026-12-13T08:00:00Z",
  ...partial,
});

describe("progression engine", () => {
  it("suggests tempo bridge on >20% plate jump (7 -> 9.5 kg)", () => {
    const ladder = getPlateLadder("adjustable_pair", equipA);
    const advice = evaluateNextTarget({
      exercise: ohpExercise,
      lastWorkingSets: [makeLog({ setNumber: 1, reps: 10 }), makeLog({ setNumber: 2, reps: 10 }), makeLog({ setNumber: 3, reps: 10 })],
      ladder,
    });
    expect(advice.action).toBe("tempo_bridge");
    expect(advice.targetPlateKg).toBe(7);
    expect(advice.nextPlateKg).toBe(9.5);
  });

  it("does NOT trigger false PR when handleWithCollarsKg changes but plateKg & reps match", () => {
    const oldLog = makeLog({ plateKg: 7, handleKg: 0.5, totalKg: 7.5, reps: 8 });
    const newLogWithHeavyHandle = makeLog({
      id: "s2",
      plateKg: 7,
      handleKg: 0.9,
      totalKg: 7.9,
      reps: 8,
    });
    expect(detectPR(newLogWithHeavyHandle, [oldLog]).isPR).toBe(false);
    const realRepPR = makeLog({ id: "s3", plateKg: 7, handleKg: 0.9, totalKg: 7.9, reps: 9 });
    expect(detectPR(realRepPR, [oldLog])).toEqual({ isPR: true, basis: "reps" });
  });

  it("triggers deload on 2 consecutive short-sleep check-ins or 2-session drop", () => {
    const sessions: Session[] = [
      { id: "1", date: "2026-12-14", startedAt: "", dayId: "sen", dayTitle: "Dorong", durationSec: 1800, blockPhase: "fondasi", completed: true },
      { id: "2", date: "2026-12-16", startedAt: "", dayId: "kam", dayTitle: "Dorong", durationSec: 1800, blockPhase: "fondasi", completed: true },
    ];
    const checkIns: CheckIn[] = [
      { id: "c1", date: "2026-12-15", sleepHours: 5.5, energy: 2, soreness: 3, steps: 5000, proteinItems: [], totalAddedProteinG: 0, readinessScore: 45 },
      { id: "c2", date: "2026-12-16", sleepHours: 5.0, energy: 2, soreness: 4, steps: 6000, proteinItems: [], totalAddedProteinG: 0, readinessScore: 40 },
    ];
    const deload = detectDeloadTrigger({ recentSessions: sessions, recentSetLogs: [], recentCheckIns: checkIns });
    expect(deload.recommended).toBe(true);
  });

  it("computes weekly muscle volume (1.0 primary, 0.5 secondary)", () => {
    const nowIso = new Date().toISOString().slice(0, 10);
    const vol = computeWeeklyMuscleVolume(
      [makeLog({ date: nowIso }), makeLog({ id: "s2", date: nowIso, setNumber: 2 })],
      { overhead_press: ohpExercise },
    );
    expect(vol.deltoid_ant).toBe(2);
    expect(vol.deltoid_lat).toBe(2);
    expect(vol.triceps).toBe(1);
    expect(calculateEpley1RM(7, 10)).toBeGreaterThan(9);
  });
});
