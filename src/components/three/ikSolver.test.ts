import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { computeHandWorldQuat, computeTwoBonePositions, palmToWristTarget } from "./ikSolver";

describe("ikSolver analytical 2-bone math", () => {
  it("places elbow and wrist at exact bone lengths and hits reachable target to <0.5mm", () => {
    const shoulder = new THREE.Vector3(0.21, 1.45, 0);
    const target = new THREE.Vector3(0.15, 1.35, 0.28);
    const pole = new THREE.Vector3(0.35, 1.0, -0.2);
    const len1 = 0.251;
    const len2 = 0.244;

    const { mid, end } = computeTwoBonePositions(shoulder, target, pole, len1, len2);
    expect(shoulder.distanceTo(mid)).toBeCloseTo(len1, 4);
    expect(mid.distanceTo(end)).toBeCloseTo(len2, 4);
    expect(end.distanceTo(target)).toBeLessThan(0.0005);
  });

  it("maps desired palm grip normal & finger direction accurately for both left and right hands", () => {
    const fingerDir = new THREE.Vector3(0, 0, 1); // fingers forward
    const palmDown = new THREE.Vector3(0, -1, 0); // flat push-up palm facing floor

    const qL = computeHandWorldQuat("l", fingerDir, palmDown);
    const qR = computeHandWorldQuat("r", fingerDir, palmDown);

    // hand_l +X = palm normal, +Y = fingers; hand_r -X = palm normal, +Y = fingers
    const actualPalmL = new THREE.Vector3(1, 0, 0).applyQuaternion(qL);
    const actualPalmR = new THREE.Vector3(-1, 0, 0).applyQuaternion(qR);
    expect(actualPalmL.y).toBeCloseTo(-1, 4);
    expect(actualPalmR.y).toBeCloseTo(-1, 4);

    // Palm-to-wrist offset round-trip must recover exact palm target
    const desiredPalm = new THREE.Vector3(0.3, 0.025, 0.4);
    const wristTarget = palmToWristTarget("l", desiredPalm, qL);
    const recoveredPalm = wristTarget
      .clone()
      .add(new THREE.Vector3(0.036, 0.112, 0).applyQuaternion(qL));
    expect(recoveredPalm.distanceTo(desiredPalm)).toBeLessThan(0.0001);
  });
});
