import { describe, expect, it } from "vitest";
import {
  findClosestPlateStep,
  formatWeightId,
  getNextPlateStep,
  getPlateLadder,
} from "./plates";
import type { EquipmentConfig } from "@/types/domain";

const baseEquipment: EquipmentConfig = {
  handleWithCollarsKg: 0.5,
  handleEstimated: true,
  connectorRodKg: 0.4,
  plateInventory: { 2: 4, 1.5: 4, 1.25: 4 },
  fixedDumbbellsKg: [3],
  maxPlatesPerSleeve: 3,
  hasPullUpBar: true,
  hasBench: false,
};

describe("plates engine", () => {
  it("builds exact adjustable_pair ladder (2.5 -> 3 -> 4 -> 5.5 -> 6.5 -> 7 -> 9.5 kg)", () => {
    const ladder = getPlateLadder("adjustable_pair", baseEquipment);
    const plates = ladder.map((s) => s.plateKg);
    expect(plates).toEqual([2.5, 3, 4, 5.5, 6.5, 7, 9.5]);

    const step7 = ladder.find((s) => s.plateKg === 7);
    expect(step7).toBeDefined();
    expect(step7?.handleKg).toBe(0.5);
    expect(step7?.totalKg).toBe(7.5);
    expect(step7?.platesPerSide).toEqual([2, 1.5]);
  });

  it("builds short_barbell ladder combining 2 handles + connector rod", () => {
    const ladder = getPlateLadder("short_barbell", baseEquipment);
    const plates = ladder.map((s) => s.plateKg);
    expect(plates).toContain(11);
    const step7 = ladder.find((s) => s.plateKg === 7);
    expect(step7?.handleKg).toBeCloseTo(1.4, 2);
    expect(step7?.totalKg).toBeCloseTo(8.4, 2);
  });

  it("returns fixed 3 kg pair with zero handle offset", () => {
    const ladder = getPlateLadder("fixed_pair", baseEquipment);
    expect(ladder).toHaveLength(1);
    expect(ladder[0].plateKg).toBe(3);
    expect(ladder[0].handleKg).toBe(0);
    expect(ladder[0].totalKg).toBe(3);
  });

  it("finds closest & next plate step accurately", () => {
    const ladder = getPlateLadder("adjustable_pair", baseEquipment);
    expect(findClosestPlateStep(6.8, ladder).plateKg).toBe(7);
    expect(getNextPlateStep(7, ladder)?.plateKg).toBe(9.5);
    expect(getNextPlateStep(9.5, ladder)).toBeNull();
  });

  it("formats Indonesian weights cleanly", () => {
    expect(formatWeightId(7)).toBe("7 kg");
    expect(formatWeightId(6.5)).toBe("6,5 kg");
    expect(formatWeightId(1.25)).toBe("1,25 kg");
  });
});
