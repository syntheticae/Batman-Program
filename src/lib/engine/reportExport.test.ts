import { describe, expect, it } from "vitest";
import {
  generateAiMarkdownReport,
  generateMeasurementsCsv,
  generateSetLogsCsv,
} from "./reportExport";
import type { Exercise, Measurement, SetLog } from "@/types/domain";

const rowExercise: Exercise = {
  id: "staggered_row",
  slotId: "horizontal_pull",
  name: "One-Arm DB Row (Tumpuan Lutut)",
  primaryMuscles: ["lats", "upper_back"],
  secondaryMuscles: ["biceps", "deltoid_post"],
  allowedModes: ["adjustable_single", "short_barbell"],
  defaultMode: "adjustable_single",
  requiresBench: false,
  requiresPullUpBar: false,
  usesConnectorRod: false,
  repRange: [8, 12],
  defaultSets: 3,
  restSec: 90,
  tempo: "2-1-1",
  rirTarget: "1-2",
  allowFailure: false,
  equivalentNote: "",
  cues: ["a", "b", "c"],
  mistakes: ["x", "y"],
  cameraAngle: "side",
  posePresetId: "staggered_row",
};

describe("reportExport", () => {
  it("renders separate plateKg & handleKg and joint notes in Markdown & CSV", () => {
    const logs: SetLog[] = [
      {
        id: "l1",
        sessionId: "s1",
        date: "2026-12-16",
        slotId: "horizontal_pull",
        exerciseId: "staggered_row",
        equipmentMode: "adjustable_single",
        setNumber: 1,
        plateKg: 7,
        handleKg: 0.5,
        totalKg: 7.5,
        platesPerSide: [2, 1.5],
        reps: 10,
        discomfort: "nyaman",
        createdAt: "2026-12-16T08:00:00Z",
      },
    ];
    const ms: Measurement[] = [
      {
        id: "m1",
        date: "2026-12-12",
        waistCm: 88.9,
        waistIn: 35,
        armCm: 33,
        armIn: 13,
        shoulderWidthCm: 40.6,
        shoulderWidthIn: 16,
        weightKg: 65,
      },
    ];
    const md = generateAiMarkdownReport(
      {
        profile: {
          name: "Batman",
          age: 23,
          heightCm: 171,
          startingWeightKg: 65,
          targetWaistCm: 85,
          proteinTargetRangeG: [105, 130],
          stepTarget: 8500,
        },
        equipment: {
          handleWithCollarsKg: 0.5,
          handleEstimated: true,
          connectorRodKg: 0.4,
          plateInventory: { 2: 4, 1.5: 4, 1.25: 4 },
          fixedDumbbellsKg: [3],
          maxPlatesPerSleeve: 3,
          hasPullUpBar: true,
          hasBench: false,
        },
        protocol: {
          locked: true,
          armState: "rileks",
          armSide: "kanan",
          waistPoint: "pusar",
        },
        programDays: [],
        exercisesById: { staggered_row: rowExercise },
        swaps: [],
        sessions: [],
        setLogs: logs,
        measurements: ms,
        checkIns: [],
      },
      28,
    );
    expect(md).toContain("One-Arm DB Row (Tumpuan Lutut)");
    expect(md).toContain("Plat 7 kg");
    expect(generateSetLogsCsv(logs, { staggered_row: rowExercise })).toContain("7,0.5,7.5");
    expect(generateMeasurementsCsv(ms)).toContain("88.9,35,33,13,40.6,16");
  });
});
