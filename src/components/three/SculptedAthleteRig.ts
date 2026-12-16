import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import type { MuscleGroup } from "@/types/domain";
import type { RigPropType } from "./AnatomyRig";
import type { PoseFrame, PoseSequence, Vec3 } from "./poseSequences";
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

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpVec = (a: Vec3 | undefined, b: Vec3 | undefined, t: number, fb: Vec3 = [0, 0, 0]): Vec3 => {
  const va = a ?? fb;
  const vb = b ?? fb;
  return [lerp(va[0], vb[0], t), lerp(va[1], vb[1], t), lerp(va[2], vb[2], t)];
};

const HANG_L_QUAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2, "XYZ"));
const HANG_R_QUAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2, "XYZ"));
const PULLUP_BAR_Y = 2.16;
const PULLUP_BAR_Z = 0.04;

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
    this.centerDumbbell = makeDumbbell(0.30);
    this.centerDumbbell.rotation.z = Math.PI / 2; // vertical by default for goblet / pullover / overhead tri
    this.shortBarbell = makeDumbbell(0.92);

    const handL = this.bones.get("hand_l")?.bone;
    const handR = this.bones.get("hand_r")?.bone;
    if (handL) {
      this.lDumbbell.position.set(0.036, 0.115, 0);
      this.lDumbbell.rotation.set(0, Math.PI / 2, 0);
      handL.add(this.lDumbbell);
    }
    if (handR) {
      this.rDumbbell.position.set(-0.036, 0.115, 0);
      this.rDumbbell.rotation.set(0, Math.PI / 2, 0);
      handR.add(this.rDumbbell);
    }
    this.root.add(this.centerDumbbell);
    this.root.add(this.shortBarbell);

    this.pullupBar = new THREE.Group();
    this.pullupBar.position.set(0, PULLUP_BAR_Y, PULLUP_BAR_Z);
    const barMesh = new THREE.Mesh(reg(new THREE.CylinderGeometry(0.017, 0.017, 1.35, 16)), barMat);
    barMesh.rotation.z = Math.PI / 2;
    this.pullupBar.add(barMesh);
    this.root.add(this.pullupBar);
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
    const local = new THREE.Vector3(side === "l" ? 0.036 : -0.036, 0.115, 0);
    return rec.bone.localToWorld(local);
  }

  public applyPose(seq: PoseSequence, t01: number): void {
    const s: PoseFrame = seq.start;
    const p: PoseFrame = seq.peak;

    // Reset all tracked bones to bind rest
    for (const rec of this.bones.values()) {
      rec.bone.quaternion.copy(rec.restLocalQuat);
      rec.bone.position.copy(rec.restPos);
    }

    // Hips position & orientation
    const hp = lerpVec(s.hipsPos, p.hipsPos, t01, [0, 0.94, 0]);
    const hr = lerpVec(s.hipsRot, p.hipsRot, t01);
    this.modelRoot.position.set(hp[0], hp[1] - 0.94, hp[2]);
    this.setWorldDelta("pelvis", new THREE.Quaternion().setFromEuler(new THREE.Euler(hr[0], hr[1], hr[2], "XYZ")));

    // Distribute spine bend naturally across spine_01, spine_02, spine_03
    const sr = lerpVec(s.spineRot, p.spineRot, t01);
    const cr = lerpVec(s.chestRot, p.chestRot, t01);
    const totalBend: Vec3 = [sr[0] + cr[0], sr[1] + cr[1], sr[2] + cr[2]];
    this.setWorldDelta("spine_01", new THREE.Quaternion().setFromEuler(new THREE.Euler(totalBend[0] * 0.35, totalBend[1] * 0.35, totalBend[2] * 0.35)));
    this.setWorldDelta("spine_02", new THREE.Quaternion().setFromEuler(new THREE.Euler(totalBend[0] * 0.35, totalBend[1] * 0.35, totalBend[2] * 0.35)));
    this.setWorldDelta("spine_03", new THREE.Quaternion().setFromEuler(new THREE.Euler(totalBend[0] * 0.30, totalBend[1] * 0.30, totalBend[2] * 0.30)));

    // Upper arms: world swing Euler * humeral axial roll (external/internal rotation) * hang-down T-pose offset
    let lArm = lerpVec(s.lUpperArm, p.lUpperArm, t01);
    let rArm = lerpVec(s.rUpperArm, p.rUpperArm, t01);
    let lFore = lerpVec(s.lForearm, p.lForearm, t01);
    let rFore = lerpVec(s.rForearm, p.rForearm, t01);
    let lTwist = lerp(s.lTwist ?? 0, p.lTwist ?? 0, t01);
    let rTwist = lerp(s.rTwist ?? 0, p.rTwist ?? 0, t01);
    const lWrist = lerp(s.lWristBend ?? 0, p.lWristBend ?? 0, t01);
    const rWrist = lerp(s.rWristBend ?? 0, p.rWristBend ?? 0, t01);

    if (seq.circleMode) {
      const a = t01 * Math.PI * 2;
      lArm = [Math.sin(a) * 0.28, 0, 1.48 + Math.cos(a) * 0.16];
      rArm = [Math.sin(a) * 0.28, 0, -1.48 - Math.cos(a) * 0.16];
      lFore = [-0.14, 0, 0];
      rFore = [-0.14, 0, 0];
      lTwist = 0;
      rTwist = 0;
    }

    // Swing around world X/Z, then spin humerus around its own vertical hang axis (Y) for realistic external rotation
    const qSwingL = new THREE.Quaternion().setFromEuler(new THREE.Euler(lArm[0], 0, lArm[2], "XYZ"));
    const qRollL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), lArm[1]);
    this.setWorldDelta("upperarm_l", qSwingL.multiply(qRollL).multiply(HANG_L_QUAT));

    const qSwingR = new THREE.Quaternion().setFromEuler(new THREE.Euler(rArm[0], 0, rArm[2], "XYZ"));
    const qRollR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rArm[1]);
    this.setWorldDelta("upperarm_r", qSwingR.multiply(qRollR).multiply(HANG_R_QUAT));

    // Forearms: pure anatomical elbow flexion (+X) FIRST, then 45% radius/ulna twist (±Y)
    const flexL = Math.max(0.02, Math.min(2.45, -lFore[0]));
    const flexR = Math.max(0.02, Math.min(2.45, -rFore[0]));
    this.setLocalEuler("lowerarm_l", flexL, -lTwist * 0.45 + lFore[1], lFore[2]);
    this.setLocalEuler("lowerarm_r", flexR, rTwist * 0.45 + rFore[1], rFore[2]);

    // Wrists: remaining 55% pronation/supination twist (±Y) + anatomical dorsiflexion (+Z left, -Z right)
    this.setLocalEuler("hand_l", 0, -lTwist * 0.55, lWrist);
    this.setLocalEuler("hand_r", 0, rTwist * 0.55, -rWrist);

    // Legs
    const lTh = lerpVec(s.lThigh, p.lThigh, t01);
    const rTh = lerpVec(s.rThigh, p.rThigh, t01);
    const lSh = lerpVec(s.lShin, p.lShin, t01);
    const rSh = lerpVec(s.rShin, p.rShin, t01);
    this.setWorldDelta("thigh_l", new THREE.Quaternion().setFromEuler(new THREE.Euler(lTh[0], lTh[1], lTh[2], "XYZ")));
    this.setWorldDelta("thigh_r", new THREE.Quaternion().setFromEuler(new THREE.Euler(rTh[0], rTh[1], rTh[2], "XYZ")));
    this.setLocalEuler("calf_l", lSh[0], lSh[1], lSh[2]);
    this.setLocalEuler("calf_r", rSh[0], rSh[1], rSh[2]);

    // Update props & finger grips
    this.setProp(seq.prop, seq.flatHands ?? false, seq.flatLeftHand ?? false);

    // Kinematic anchors (pull-up bar lock, floor-hand ground lock, barbell/center dumbbell tracking)
    if (seq.prop === "pullup_bar") {
      this.root.updateMatrixWorld(true);
      const pl = this.getPalmWorldPos("l");
      const pr = this.getPalmWorldPos("r");
      const mid = pl.add(pr).multiplyScalar(0.5);
      this.root.worldToLocal(mid);
      this.modelRoot.position.y += PULLUP_BAR_Y - mid.y;
      this.modelRoot.position.z += PULLUP_BAR_Z - mid.z;
    } else if (seq.pinHandsToFloor) {
      this.root.updateMatrixWorld(true);
      const pl = this.getPalmWorldPos("l");
      const pr = this.getPalmWorldPos("r");
      const minY = Math.min(pl.y, pr.y);
      this.modelRoot.position.y += 0.045 - minY;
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
          this.shortBarbell.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
        }
      }
      if (this.centerDumbbell.visible) {
        this.centerDumbbell.position.copy(mid);
        // Align vertical shaft along body/forearm axis cleanly
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(0, 0, Math.PI / 2, "XYZ"),
        );
        if (seq.centerDumbbellHorizontal) {
          const dir = lw.clone().sub(rw);
          if (dir.lengthSq() > 0.0001) {
            q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
          }
        }
        this.centerDumbbell.quaternion.copy(q);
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

  public setProp(prop: RigPropType, flatHands = false, flatLeftHand = false): void {
    this.lDumbbell.visible = prop === "dumbbell_pair";
    this.rDumbbell.visible = prop === "dumbbell_pair" || prop === "dumbbell_right";
    this.centerDumbbell.visible = prop === "dumbbell_center";
    this.shortBarbell.visible = prop === "short_barbell";
    this.pullupBar.visible = prop === "pullup_bar";

    const gripL = flatHands || flatLeftHand
      ? 0.04
      : prop === "dumbbell_pair" || prop === "dumbbell_center" || prop === "short_barbell" || prop === "pullup_bar"
        ? 1
        : 0.22;
    const gripR = flatHands
      ? 0.04
      : prop !== "none"
        ? 1
        : 0.22;
    this.applyHandGrip("l", gripL);
    this.applyHandGrip("r", gripR);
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
