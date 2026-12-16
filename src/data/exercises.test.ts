import { describe, expect, it } from "vitest";
import { EXERCISES, EXERCISES_BY_ID, getAlternativesForSlot } from "./exercises";
import { BASE_PROGRAM_DAYS, getProgramDayWithBlock } from "./program";

describe("exercise catalog & program", () => {
  it("contains zero-bench default & >=2 alternatives per training slot", () => {
    const slotsToCheck = [
      "vertical_push",
      "lateral_delt",
      "triceps",
      "horizontal_push",
      "vertical_pull",
      "horizontal_pull",
      "biceps",
      "brachialis",
      "rear_delt",
      "legs_quad",
      "legs_post",
    ];
    for (const slotId of slotsToCheck) {
      const alts = getAlternativesForSlot(slotId);
      expect(alts.length).toBeGreaterThanOrEqual(2);
      expect(alts.some((e) => !e.requiresBench)).toBe(true);
    }
  });

  it("sets staggered knee-supported one-arm row as default horizontal_pull & flags overhead triceps", () => {
    const selDay = BASE_PROGRAM_DAYS.find((d) => d.id === "sel");
    const rowSlot = selDay?.slots.find((s) => s.slotId === "horizontal_pull");
    expect(rowSlot?.defaultExerciseId).toBe("staggered_row");
    expect(EXERCISES_BY_ID.staggered_row.requiresBench).toBe(false);
    expect(EXERCISES_BY_ID.triceps_overhead.flaggedUncomfortable).toBe(true);
    expect(EXERCISES_BY_ID.short_barbell_rdl.usesConnectorRod).toBe(true);
    expect(EXERCISES.length).toBeGreaterThanOrEqual(24);
  });

  it("applies Fondasi / Progresi / Deload volume modifiers cleanly", () => {
    const baseSel = getProgramDayWithBlock("sel", "fondasi");
    const progSel = getProgramDayWithBlock("sel", "progresi");
    const deloadSel = getProgramDayWithBlock("sel", "deload");
    const baseCurl = baseSel.slots.find((s) => s.slotId === "biceps")?.setsOverride;
    const progCurl = progSel.slots.find((s) => s.slotId === "biceps")?.setsOverride;
    const deloadPull = deloadSel.slots.find((s) => s.slotId === "vertical_pull")?.setsOverride;
    expect(progCurl).toBe((baseCurl ?? 3) + 1);
    expect(deloadPull).toBeLessThan(4);
  });
});
