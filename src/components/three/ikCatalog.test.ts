import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { EXERCISES } from "@/data/exercises";
import { IK_EXERCISES, evaluateExerciseIK } from "./ikExercisesB";
import {
  computeHandWorldQuat,
  getPalmLocalOffset,
  palmToWristTarget,
  setBoneWorldQuat,
  setFootWorldFlat,
  solveTwoBoneIK,
} from "./ikSolver";

function loadGlbSkeleton() {
  const buf = fs.readFileSync(path.resolve(process.cwd(), "public/models/athlete.glb"));
  const jsonLen = buf.readUInt32LE(12);
  const j = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")) as {
    nodes: { name?: string; translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[] }[];
  };
  const objs = j.nodes.map((n) => {
    const o = new THREE.Object3D();
    o.name = n.name ?? "";
    if (n.translation) o.position.set(n.translation[0], n.translation[1], n.translation[2]);
    if (n.rotation) o.quaternion.set(n.rotation[0], n.rotation[1], n.rotation[2], n.rotation[3]);
    if (n.scale) o.scale.set(n.scale[0], n.scale[1], n.scale[2]);
    return o;
  });
  const hasParent = new Set<number>();
  j.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => {
    objs[i].add(objs[c]);
    hasParent.add(c);
  }));
  const modelRoot = new THREE.Group();
  objs.forEach((o, i) => {
    if (!hasParent.has(i)) modelRoot.add(o);
  });
  const root = new THREE.Group();
  root.add(modelRoot);
  root.updateMatrixWorld(true);

  const tracked = [
    "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head",
    "clavicle_l", "clavicle_r", "upperarm_l", "upperarm_r", "lowerarm_l", "lowerarm_r",
    "hand_l", "hand_r", "thigh_l", "thigh_r", "calf_l", "calf_r", "foot_l", "foot_r",
  ];
  const bones = new Map<
    string,
    {
      bone: THREE.Object3D;
      restLocalQuat: THREE.Quaternion;
      restWorldQuat: THREE.Quaternion;
      restWorldQuatInv: THREE.Quaternion;
      restPos: THREE.Vector3;
    }
  >();
  for (const nm of tracked) {
    const b = modelRoot.getObjectByName(nm);
    if (!b) continue;
    const wq = new THREE.Quaternion();
    b.getWorldQuaternion(wq);
    bones.set(nm, {
      bone: b,
      restLocalQuat: b.quaternion.clone(),
      restWorldQuat: wq.clone(),
      restWorldQuatInv: wq.clone().invert(),
      restPos: b.position.clone(),
    });
  }
  return { root, modelRoot, bones };
}

describe("4-Limb IK Exercise Catalog Biomechanical Audit", () => {
  it("provides a dedicated IK evaluator for every single exercise preset", () => {
    for (const ex of EXERCISES) {
      expect(IK_EXERCISES[ex.posePresetId], `Missing IK evaluator for ${ex.posePresetId}`).toBeDefined();
    }
  });

  it("solves all 24 poses across 5 keyframes with reachable limbs, zero floor sink, and zero torso/head clipping", () => {
    const { root, modelRoot, bones } = loadGlbSkeleton();
    const REST_PELVIS = new THREE.Vector3(0, 0.949, -0.043);
    const setWD = (nm: string, wq: THREE.Quaternion) => {
      const r = bones.get(nm);
      if (!r) return;
      r.bone.quaternion
        .copy(r.restLocalQuat)
        .multiply(r.restWorldQuatInv.clone().multiply(wq).multiply(r.restWorldQuat));
    };

    const failures: string[] = [];

    for (const presetId of Object.keys(IK_EXERCISES)) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const spec = evaluateExerciseIK(presetId, t);
        for (const r of bones.values()) {
          r.bone.quaternion.copy(r.restLocalQuat);
          r.bone.position.copy(r.restPos);
        }
        modelRoot.position.set(
          spec.pelvisPos[0] - REST_PELVIS.x,
          spec.pelvisPos[1] - REST_PELVIS.y,
          spec.pelvisPos[2] - REST_PELVIS.z,
        );
        setWD("pelvis", new THREE.Quaternion().setFromEuler(new THREE.Euler(...spec.pelvisRot, "XYZ")));
        const sb = spec.spineBend;
        setWD("spine_01", new THREE.Quaternion().setFromEuler(new THREE.Euler(sb[0] * 0.34, sb[1] * 0.34, sb[2] * 0.34)));
        setWD("spine_02", new THREE.Quaternion().setFromEuler(new THREE.Euler(sb[0] * 0.34, sb[1] * 0.34, sb[2] * 0.34)));
        setWD("spine_03", new THREE.Quaternion().setFromEuler(new THREE.Euler(sb[0] * 0.32, sb[1] * 0.32, sb[2] * 0.32)));
        if (spec.clavicleLift) {
          setWD("clavicle_l", new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, spec.clavicleLift)));
          setWD("clavicle_r", new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -spec.clavicleLift)));
        }
        root.updateMatrixWorld(true);

        // Legs + Anti-Thigh-Twist Guard (prevents 180-deg hip candy-wrapper shrinkage!)
        const pelvisX = new THREE.Vector3(1, 0, 0).applyQuaternion(
          bones.get("pelvis")!.bone.getWorldQuaternion(new THREE.Quaternion()),
        );
        for (const side of ["l", "r"] as const) {
          const ls = side === "l" ? spec.leftLeg : spec.rightLeg;
          const th = bones.get(`thigh_${side}`)!.bone;
          const ca = bones.get(`calf_${side}`)!.bone;
          const ft = bones.get(`foot_${side}`)!;
          solveTwoBoneIK(th, ca, ft.bone, new THREE.Vector3(...ls.anklePos), new THREE.Vector3(...ls.kneePole), 0);
          setFootWorldFlat(ft.bone, ft.restWorldQuat, ls.footYaw ?? 0, ls.footPitch ?? 0);
          const thighX = new THREE.Vector3(1, 0, 0).applyQuaternion(
            th.getWorldQuaternion(new THREE.Quaternion()),
          );
          const hipAlignment = pelvisX.dot(thighX);
          if (hipAlignment < 0.35) {
            failures.push(`${presetId} t=${t} thigh_${side} TWISTED_HIP dot=${hipAlignment.toFixed(2)}`);
          }
          const actualAnkle = new THREE.Vector3();
          ft.bone.getWorldPosition(actualAnkle);
          const legErr = actualAnkle.distanceTo(new THREE.Vector3(...ls.anklePos));
          if (legErr > 0.04) {
            failures.push(`${presetId} t=${t} leg_${side} UNREACHABLE err=${legErr.toFixed(3)}m`);
          }
          if (actualAnkle.y < 0.04) {
            failures.push(`${presetId} t=${t} ankle_${side} TOO_LOW y=${actualAnkle.y.toFixed(3)}m`);
          }
        }

        // Arms
        for (const side of ["l", "r"] as const) {
          const hs = side === "l" ? spec.leftHand : spec.rightHand;
          const ua = bones.get(`upperarm_${side}`)!.bone;
          const la = bones.get(`lowerarm_${side}`)!.bone;
          const hd = bones.get(`hand_${side}`)!.bone;
          const palmTgt = new THREE.Vector3(...hs.palmPos);
          const pole = new THREE.Vector3(...hs.elbowPole);
          const pNorm = new THREE.Vector3(...hs.palmNormal).normalize();
          const shPos = new THREE.Vector3();
          ua.getWorldPosition(shPos);
          let fDir = hs.fingerDir ? new THREE.Vector3(...hs.fingerDir).normalize() : palmTgt.clone().sub(shPos).normalize();
          let qH = computeHandWorldQuat(side, fDir, pNorm);
          let wTgt = palmToWristTarget(side, palmTgt, qH);
          let solved = solveTwoBoneIK(ua, la, hd, wTgt, pole, 0);
          if (!hs.fingerDir) {
            fDir = solved.endPos.clone().sub(solved.midPos).normalize();
            qH = computeHandWorldQuat(side, fDir, pNorm);
            wTgt = palmToWristTarget(side, palmTgt, qH);
            solved = solveTwoBoneIK(ua, la, hd, wTgt, pole, 0);
          }
          setBoneWorldQuat(hd, qH);
          root.updateMatrixWorld(true);

          const actualPalm = hd.localToWorld(getPalmLocalOffset(side));
          const handErr = actualPalm.distanceTo(palmTgt);
          if (handErr > 0.03) {
            failures.push(`${presetId} t=${t} hand_${side} UNREACHABLE err=${handErr.toFixed(3)}m actual=${actualPalm.toArray().map((v) => v.toFixed(2))} tgt=${hs.palmPos.map((v) => v.toFixed(2))}`);
          }
          if (actualPalm.y < 0.0) {
            failures.push(`${presetId} t=${t} hand_${side} BELOW_FLOOR y=${actualPalm.y.toFixed(3)}m`);
          }
          for (const coreName of ["spine_02", "spine_03", "Head"]) {
            const cp = new THREE.Vector3();
            bones.get(coreName)!.bone.getWorldPosition(cp);
            if (actualPalm.distanceTo(cp) < 0.145) {
              failures.push(`${presetId} t=${t} hand_${side} CLIP ${coreName} d=${actualPalm.distanceTo(cp).toFixed(3)}`);
            }
            if (solved.midPos.distanceTo(cp) < 0.145) {
              failures.push(`${presetId} t=${t} elbow_${side} CLIP ${coreName} d=${solved.midPos.distanceTo(cp).toFixed(3)}`);
            }
          }
        }
      }
    }

    expect(failures, failures.join("\n")).toEqual([]);
  });
});
