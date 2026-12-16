import { describe, expect, it } from "vitest";
import { EXERCISES } from "@/data/exercises";
import { POSE_SEQUENCES } from "./posePresetsExtra";

describe("3D pose presets coverage", () => {
  it("provides a valid PoseSequence for every exercise in EXERCISES", () => {
    expect(POSE_SEQUENCES.idle_vtaper).toBeDefined();
    for (const ex of EXERCISES) {
      expect(POSE_SEQUENCES[ex.posePresetId], `Missing pose for ${ex.id}`).toBeDefined();
    }
  });
});
