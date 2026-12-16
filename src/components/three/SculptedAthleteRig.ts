import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { MuscleGroup } from "@/types/domain";
import type { RigPropType } from "./AnatomyRig";
import {
  computeHandWorldQuat,
  getPalmLocalOffset,
  palmToWristTarget,
  setBoneWorldQuat,
  setFootWorldFlat,
  solveTwoBoneIK,
} from "./ikSolver";
import type { IKHandSpec, IKLegSpec } from "./ikExercisesA";
import { evaluateExerciseIK } from "./ikExercisesB";
import {
  createSculptedAnatomyMaterial,
  updateMuscleUniforms,
  type MuscleShaderUniforms,
} from "./muscleShader";

let cachedTemplatePromise: Promise<THREE.Object3D> | null = null;

function loadAthleteTemplate(): Promise<THREE.Object3D> {
  if (!cachedTemplatePromise) {
    const loader = new GLTFLoader();
    cachedTemplatePromise = new Promise((resolve, reject) => {
      loader.load(
        "/models/athlete.glb",
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => {
          cachedTemplatePromise = null;
          reject(err);
        },
      );
    });
  }
  return cachedTemplatePromise;
}

interface BoneRecord {
  bone: THREE.Object3D;
  restLocalQuat: THREE.Quaternion;
  restWorldQuat: THREE.Quaternion;
  restWorldQuatInv: THREE.Quaternion;
  restPos: THREE.Vector3;
}

const REST_PELVIS_POS = new THREE.Vector3(0, 0.949, -0.043);

export class SculptedAthleteRig {
  public readonly root = new THREE.Group();
  private readonly bones = new Map<string, BoneRecord>();
  private readonly uniforms: MuscleShaderUniforms;
  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];
  private readonly lDumbbell: THREE.Group;
  private readonly rDumbbell: THREE.Group;
  private readonly centerDumbbell: THREE.Group;
  private readonly shortBarbell: THREE.Group;
  private readonly pullupBar: THREE.Group;
  private readonly supportBox: THREE.Group;
  private readonly modelRoot: THREE.Object3D;

  private constructor(clonedScene: THREE.Object3D) {
    this.modelRoot = clonedScene;
    const { material, uniforms } = createSculptedAnatomyMaterial();
    this.uniforms = uniforms;
    this.disposableMats.push(material);

    clonedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (/^Face/i.test(mesh.name)) {
          mesh.visible = false;
          return;
        }
        mesh.material = material;
        mesh.frustumCulled = false;
      }
    });

    this.root.add(clonedScene);
    this.root.updateMatrixWorld(true);

    const trackedNames = [
      "pelvis",
      "spine_01",
      "spine_02",
      "spine_03",
      "neck_01",
      "Head",
      "clavicle_l",
      "clavicle_r",
      "upperarm_l",
      "upperarm_r",
      "lowerarm_l",
      "lowerarm_r",
      "hand_l",
      "hand_r",
      "thigh_l",
      "thigh_r",
      "calf_l",
      "calf_r",
      "foot_l",
      "foot_r",
      ...["index", "middle", "ring", "pinky", "thumb"].flatMap((f) =>
        ["01", "02", "03"].flatMap((j) => [`${f}_${j}_l`, `${f}_${j}_r`]),
      ),
    ];

    for (const nm of trackedNames) {
      const bone = clonedScene.getObjectByName(nm);
      if (!bone) continue;
      const wq = new THREE.Quaternion();
      bone.getWorldQuaternion(wq);
      this.bones.set(nm, {
        bone,
        restLocalQuat: bone.quaternion.clone(),
        restWorldQuat: wq.clone(),
        restWorldQuatInv: wq.clone().invert(),
        restPos: bone.position.clone(),
      });
    }

    const barMat = new THREE.MeshStandardMaterial({ color: 0xe6e6ec, roughness: 0.22, metalness: 0.9 });
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x1d1d21, roughness: 0.34, metalness: 0.65 });
    this.disposableMats.push(barMat, plateMat);

    const reg = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposableGeos.push(g);
      return g;
    };

    const makeDumbbell = (length: number) => {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(reg(new THREE.CylinderGeometry(0.015, 0.015, length, 14)), barMat);
      shaft.rotation.z = Math.PI / 2;
      g.add(shaft);
      for (const s of [-1, 1]) {
        const inner = new THREE.Mesh(reg(new THREE.CylinderGeometry(0.072, 0.072, 0.024, 24)), plateMat);
        inner.rotation.z = Math.PI / 2;
        inner.position.x = s * (length * 0.34);
        g.add(inner);
        const outer = new THREE.Mesh(reg(new THREE.CylinderGeometry(0.056, 0.056, 0.02, 24)), plateMat);
        outer.rotation.z = Math.PI / 2;
        outer.position.x = s * (length * 0.43);
        g.add(outer);
        const rim = new THREE.Mesh(reg(new THREE.TorusGeometry(0.072, 0.0035, 8, 28)), barMat);
        rim.rotation.y = Math.PI / 2;
        rim.position.x = s * (length * 0.34);
        g.add(rim);
      }
      return g;
    };

    this.lDumbbell = makeDumbbell(0.28);
    this.rDumbbell = makeDumbbell(0.28);
    this.centerDumbbell = makeDumbbell(0.28);
    this.shortBarbell = makeDumbbell(0.92);

    const handL = this.bones.get("hand_l")?.bone;
    const handR = this.bones.get("hand_r")?.bone;
    if (handL) {
      this.lDumbbell.position.copy(getPalmLocalOffset("l"));
      this.lDumbbell.rotation.set(0, Math.PI / 2, 0);
      handL.add(this.lDumbbell);
    }
    if (handR) {
      this.rDumbbell.position.copy(getPalmLocalOffset("r"));
      this.rDumbbell.rotation.set(0, Math.PI / 2, 0);
      handR.add(this.rDumbbell);
    }
    this.root.add(this.centerDumbbell);
    this.root.add(this.shortBarbell);

    this.pullupBar = new THREE.Group();
    this.pullupBar.position.set(0, 2.16, 0.04);
    const barMesh = new THREE.Mesh(reg(new THREE.CylinderGeometry(0.017, 0.017, 1.35, 16)), barMat);
    barMesh.rotation.z = Math.PI / 2;
    this.pullupBar.add(barMesh);
    this.root.add(this.pullupBar);

    // Minimalist monochrome matte studio bench/seat block (only shown for seated/bench-supported presets)
    this.supportBox = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.55, metalness: 0.25 });
    const topRimMat = new THREE.MeshStandardMaterial({ color: 0x3a3a42, roughness: 0.35, metalness: 0.55 });
    this.disposableMats.push(boxMat, topRimMat);
    const bodyMesh = new THREE.Mesh(reg(new THREE.BoxGeometry(1, 1, 1)), boxMat);
    const topTrim = new THREE.Mesh(reg(new THREE.BoxGeometry(1.01, 0.03, 1.01)), topRimMat);
    topTrim.position.y = 0.49;
    this.supportBox.add(bodyMesh, topTrim);
    this.supportBox.visible = false;
    this.root.add(this.supportBox);
  }

  public static async create(): Promise<SculptedAthleteRig> {
    const template = await loadAthleteTemplate();
    const cloned = SkeletonUtils.clone(template);
    return new SculptedAthleteRig(cloned);
  }

  private setWorldDelta(name: string, worldQuat: THREE.Quaternion): void {
    const rec = this.bones.get(name);
    if (!rec) return;
    const localDelta = rec.restWorldQuatInv.clone().multiply(worldQuat).multiply(rec.restWorldQuat);
    rec.bone.quaternion.copy(rec.restLocalQuat).multiply(localDelta);
  }

  private setLocalEuler(name: string, x: number, y: number, z: number): void {
    const rec = this.bones.get(name);
    if (!rec) return;
    const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "XYZ"));
    rec.bone.quaternion.copy(rec.restLocalQuat).multiply(dq);
  }

  private getPalmWorldPos(side: "l" | "r"): THREE.Vector3 {
    const rec = this.bones.get(`hand_${side}`);
    if (!rec) return new THREE.Vector3();
    return rec.bone.localToWorld(getPalmLocalOffset(side));
  }

  private solveArmIK(side: "l" | "r", spec: IKHandSpec): void {
    const ua = this.bones.get(`upperarm_${side}`)?.bone;
    const la = this.bones.get(`lowerarm_${side}`)?.bone;
    const hand = this.bones.get(`hand_${side}`)?.bone;
    if (!ua || !la || !hand) return;

    const palmTarget = new THREE.Vector3(...spec.palmPos);
    const polePos = new THREE.Vector3(...spec.elbowPole);
    const desiredPalmNorm = new THREE.Vector3(...spec.palmNormal).normalize();

    const shPos = new THREE.Vector3();
    ua.getWorldPosition(shPos);

    // Determine finger direction: explicit (push-up flat / bar grip / OHP) OR naturally aligned along solved forearm
    let fingerDir = spec.fingerDir
      ? new THREE.Vector3(...spec.fingerDir).normalize()
      : palmTarget.clone().sub(shPos).normalize();

    let qHand = computeHandWorldQuat(side, fingerDir, desiredPalmNorm);
    let wristTarget = palmToWristTarget(side, palmTarget, qHand);
    let solved = solveTwoBoneIK(ua, la, hand, wristTarget, polePos, 0);

    // Pass 2: align wrist naturally with actual forearm axis when fingerDir is not fixed, and compute natural forearm twist
    const forearmDir = solved.endPos.clone().sub(solved.midPos).normalize();
    if (!spec.fingerDir) {
      fingerDir = forearmDir;
      qHand = computeHandWorldQuat(side, fingerDir, desiredPalmNorm);
      wristTarget = palmToWristTarget(side, palmTarget, qHand);
      solved = solveTwoBoneIK(ua, la, hand, wristTarget, polePos, 0);
    }

    // Measure angular difference between lowerarm's natural palm axis & desired palm normal -> distribute 48% radius-ulna twist onto lowerarm
    const laWorldQ = new THREE.Quaternion();
    la.getWorldQuaternion(laWorldQ);
    const naturalPalm = new THREE.Vector3(side === "l" ? 1 : -1, 0, 0).applyQuaternion(laWorldQ);
    const curProj = naturalPalm.clone().addScaledVector(forearmDir, -naturalPalm.dot(forearmDir));
    const tgtProj = desiredPalmNorm
      .clone()
      .addScaledVector(forearmDir, -desiredPalmNorm.dot(forearmDir));
    if (curProj.lengthSq() > 1e-4 && tgtProj.lengthSq() > 1e-4) {
      curProj.normalize();
      tgtProj.normalize();
      const sinA = new THREE.Vector3().crossVectors(curProj, tgtProj).dot(forearmDir);
      const cosA = curProj.dot(tgtProj);
      const twistAngle = Math.atan2(sinA, cosA);
      // Clamp natural anatomical radius-ulna pronation/supination twist
      const forearmTwist = Math.max(-1.45, Math.min(1.45, twistAngle * 0.5));
      solveTwoBoneIK(ua, la, hand, wristTarget, polePos, forearmTwist);
    }

    // Lock hand to exact world palm orientation -> guarantees 0.000mm palm contact on props/floor/bar!
    setBoneWorldQuat(hand, qHand);
    this.applyHandGrip(side, spec.grip);
  }

  private solveLegIK(side: "l" | "r", spec: IKLegSpec): void {
    const thigh = this.bones.get(`thigh_${side}`)?.bone;
    const calf = this.bones.get(`calf_${side}`)?.bone;
    const footRec = this.bones.get(`foot_${side}`);
    if (!thigh || !calf || !footRec) return;

    solveTwoBoneIK(
      thigh,
      calf,
      footRec.bone,
      new THREE.Vector3(...spec.anklePos),
      new THREE.Vector3(...spec.kneePole),
      0,
    );
    setFootWorldFlat(
      footRec.bone,
      footRec.restWorldQuat,
      spec.footYaw ?? 0,
      spec.footPitch ?? 0,
    );
  }

  public applyIKPose(presetId: string, t01: number, propOverride?: RigPropType): void {
    const spec = evaluateExerciseIK(presetId, t01);

    // 1. Reset all tracked bones
    for (const rec of this.bones.values()) {
      rec.bone.quaternion.copy(rec.restLocalQuat);
      rec.bone.position.copy(rec.restPos);
    }

    // 2. Pelvis, spine, head gaze & subtle natural clavicle motion
    this.modelRoot.position.set(
      spec.pelvisPos[0] - REST_PELVIS_POS.x,
      spec.pelvisPos[1] - REST_PELVIS_POS.y,
      spec.pelvisPos[2] - REST_PELVIS_POS.z,
    );
    this.setWorldDelta(
      "pelvis",
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(spec.pelvisRot[0], spec.pelvisRot[1], spec.pelvisRot[2], "XYZ"),
      ),
    );

    const sb = spec.spineBend;
    this.setWorldDelta(
      "spine_01",
      new THREE.Quaternion().setFromEuler(new THREE.Euler(sb[0] * 0.34, sb[1] * 0.34, sb[2] * 0.34)),
    );
    this.setWorldDelta(
      "spine_02",
      new THREE.Quaternion().setFromEuler(new THREE.Euler(sb[0] * 0.34, sb[1] * 0.34, sb[2] * 0.34)),
    );
    this.setWorldDelta(
      "spine_03",
      new THREE.Quaternion().setFromEuler(new THREE.Euler(sb[0] * 0.32, sb[1] * 0.32, sb[2] * 0.32)),
    );

    if (spec.headPitch) {
      this.setWorldDelta(
        "neck_01",
        new THREE.Quaternion().setFromEuler(new THREE.Euler(spec.headPitch * 0.5, 0, 0)),
      );
      this.setWorldDelta(
        "Head",
        new THREE.Quaternion().setFromEuler(new THREE.Euler(spec.headPitch * 0.5, 0, 0)),
      );
    }
    if (spec.clavicleLift) {
      this.setWorldDelta(
        "clavicle_l",
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, spec.clavicleLift)),
      );
      this.setWorldDelta(
        "clavicle_r",
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -spec.clavicleLift)),
      );
    }

    this.root.updateMatrixWorld(true);

    // 3. Solve both legs with analytical 2-bone IK + grounded flat/toe foot orientation
    this.solveLegIK("l", spec.leftLeg);
    this.solveLegIK("r", spec.rightLeg);

    // 4. Solve both arms with analytical 2-bone IK + exact world palm lock + natural forearm twist
    this.solveArmIK("l", spec.leftHand);
    this.solveArmIK("r", spec.rightHand);

    // 5. Update and position props cleanly in exact palm grip space
    const effectiveProp = propOverride ?? spec.prop.type;
    this.lDumbbell.visible = effectiveProp === "dumbbell_pair";
    this.rDumbbell.visible = effectiveProp === "dumbbell_pair" || effectiveProp === "dumbbell_right";
    this.centerDumbbell.visible = effectiveProp === "dumbbell_center";
    this.shortBarbell.visible = effectiveProp === "short_barbell";
    this.pullupBar.visible = effectiveProp === "pullup_bar";

    if (spec.prop.supportBox) {
      this.supportBox.visible = true;
      this.supportBox.position.set(...spec.prop.supportBox.pos);
      this.supportBox.scale.set(...spec.prop.supportBox.size);
    } else {
      this.supportBox.visible = false;
    }

    if (this.pullupBar.visible) {
      this.pullupBar.position.set(0, spec.prop.barY ?? 2.16, spec.prop.barZ ?? 0.04);
    }

    if (this.shortBarbell.visible || this.centerDumbbell.visible) {
      this.root.updateMatrixWorld(true);
      const lw = this.getPalmWorldPos("l");
      const rw = this.getPalmWorldPos("r");
      const mid = lw.clone().add(rw).multiplyScalar(0.5);
      this.root.worldToLocal(mid);

      if (this.shortBarbell.visible) {
        this.shortBarbell.position.copy(mid);
        const dir = lw.clone().sub(rw);
        if (dir.lengthSq() > 0.0001) {
          this.shortBarbell.quaternion.setFromUnitVectors(
            new THREE.Vector3(1, 0, 0),
            dir.normalize(),
          );
        }
      }
      if (this.centerDumbbell.visible) {
        if (spec.prop.pos) {
          this.centerDumbbell.position.set(...spec.prop.pos);
        } else {
          this.centerDumbbell.position.copy(mid);
        }
        const axis = spec.prop.axis
          ? new THREE.Vector3(...spec.prop.axis).normalize()
          : new THREE.Vector3(0, 1, 0);
        this.centerDumbbell.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), axis);
      }
    }
  }

  private applyHandGrip(side: "l" | "r", grip: number): void {
    const c1 = 1.15 * grip;
    const c2 = 1.35 * grip;
    const c3 = 0.95 * grip;
    for (const f of ["index", "middle", "ring", "pinky"]) {
      this.setLocalEuler(`${f}_01_${side}`, c1, 0, 0);
      this.setLocalEuler(`${f}_02_${side}`, c2, 0, 0);
      this.setLocalEuler(`${f}_03_${side}`, c3, 0, 0);
    }
    this.setLocalEuler(`thumb_01_${side}`, 0.48 * grip, 0, 0);
    this.setLocalEuler(`thumb_02_${side}`, 0.72 * grip, 0, 0);
    this.setLocalEuler(`thumb_03_${side}`, 0.55 * grip, 0, 0);
  }

  public setHighlightedMuscles(
    primary: MuscleGroup[],
    secondary: MuscleGroup[],
    pulse01: number,
  ): void {
    updateMuscleUniforms(this.uniforms, primary, secondary, pulse01);
  }

  public createFloorStage(): THREE.Group {
    const g = new THREE.Group();
    const radii = [0.46, 0.74, 1.06, 1.42];
    radii.forEach((r, idx) => {
      const geo = new THREE.RingGeometry(r, r + 0.006, 72);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.22 - idx * 0.042,
        side: THREE.DoubleSide,
      });
      this.disposableGeos.push(geo);
      this.disposableMats.push(mat);
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.002;
      g.add(ring);
    });
    return g;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
