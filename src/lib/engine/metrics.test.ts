import { describe, expect, it } from "vitest";
import {
  cmToInches,
  computeMovingAverage,
  computeReadinessScore,
  evaluateWaistPlateau,
  inchesToCm,
} from "./metrics";
import { generateAiMarkdownReport, generateSetLogsCsv } from "./reportExport";
import type { Measurement } from "@/types/domain";

describe("metrics & report engines", () => {
  it("converts inches <-> cm cleanly", () => {
    expect(inchesToCm(35)).toBe(88.9);
    expect(inchesToCm(13)).toBe(33);
    expect(inchesToCm(16)).toBe(40.6);
    expect(cmToInches(88.9)).toBe(35);
  });

  it("detects 21-day waist plateau above 85.5 cm", () => {
    const ms: Measurement[] = [
      { id: "1", date: "2026-12-01", waistCm: 88.9, waistIn: 35, weightKg: 65 },
      { id: "2", date: "2026-12-10", waistCm: 89.0, waistIn: 35.04, weightKg: 65.1 },
      { id: "3", date: "2026-12-23", waistCm: 88.9, waistIn: 35, weightKg: 65.0 },
    ];
    expect(evaluateWaistPlateau(ms).plateaued).toBe(true);
  });

  it("computes moving average & readiness deterministically", () => {
    const ma = computeMovingAverage([
      { date: "2026-12-01", value: 65 },
      { date: "2026-12-02", value: 64.5 },
    ]);
    expect(ma[1].avg).toBeCloseTo(64.75, 2);
    const r = computeReadinessScore({ sleepHours: 8, energy: 4, soreness: 2 });
    expect(r.score).toBeGreaterThanOrEqual(75);
  });

  it("generates AI Markdown report with separate shoulder/waist trends and swap log", () => {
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
        exercisesById: {},
        swaps: [
          {
            id: "sw1",
            slotId: "triceps",
            fromExerciseId: "triceps_overhead",
            toExerciseId: "triceps_kickback",
            scope: "permanent",
            reason: "Tidak nyaman / nyeri",
            date: "2026-12-13",
          },
        ],
        sessions: [],
        setLogs: [],
        measurements: [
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
        ],
        checkIns: [],
      },
      "all",
    );
    expect(md).toContain("Lebar bahu");
    expect(md).toContain("tidak dihitung rasio");
    expect(md).toContain("triceps_kickback");
    expect(md).toContain("Pertanyaan untuk AI");
    expect(generateSetLogsCsv([], {})).toContain("plateKg,handleKg,totalKg");
  });
});
