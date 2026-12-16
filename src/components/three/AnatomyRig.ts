import * as THREE from "three";
import type { MuscleGroup } from "@/types/domain";

export type RigPropType =
  | "none"
  | "dumbbell_pair"
  | "dumbbell_right"
  | "dumbbell_center"
  | "short_barbell"
  | "pullup_bar";

export interface RigJoints {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  lShoulder: THREE.Group;
  rShoulder: THREE.Group;
  lUpperArm: THREE.Group;
  rUpperArm: THREE.Group;
  lForearm: THREE.Group;
  rForearm: THREE.Group;
  lHand: THREE.Group;
  rHand: THREE.Group;
  lThigh: THREE.Group;
  rThigh: THREE.Group;
  lShin: THREE.Group;
  rShin: THREE.Group;
  lFoot: THREE.Group;
  rFoot: THREE.Group;
  pullupBar: THREE.Group;
}

export class AnatomyRig {
  public readonly joints: RigJoints;
  private readonly muscleMaterials = new Map<MuscleGroup, THREE.MeshStandardMaterial>();
  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];
  private lDumbbell!: THREE.Group;
  private rDumbbell!: THREE.Group;
  private shortBarbell!: THREE.Group;

  constructor() {
    const baseMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a1a1d,
      emissive: 0x09090b,
      roughness: 0.28,
      metalness: 0.18,
      clearcoat: 0.7,
      clearcoatRoughness: 0.22,
      transparent: true,
      opacity: 0.92,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0x3a3a40,
      emissive: 0x111114,
      roughness: 0.35,
      metalness: 0.45,
    });
    const propMat = new THREE.MeshStandardMaterial({
      color: 0xdadade,
      emissive: 0x222226,
      roughness: 0.25,
      metalness: 0.85,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x2b2b30,
      roughness: 0.4,
      metalness: 0.55,
    });
    this.disposableMats.push(baseMat, jointMat, propMat, plateMat);

    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposableGeos.push(g);
      return g;
    };

    const getMuscleMat = (m: MuscleGroup): THREE.MeshStandardMaterial => {
      let mat = this.muscleMaterials.get(m);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: 0x2b2b2f,
          emissive: 0xffffff,
          emissiveIntensity: 0.02,
          roughness: 0.25,
          metalness: 0.15,
        });
        this.muscleMaterials.set(m, mat);
        this.disposableMats.push(mat);
      }
      return mat;
    };

    const makeLimb = (rTop: number, rBot: number, len: number, mat: THREE.Material, yCenter = -len / 2) => {
      const geo = regGeo(new THREE.CylinderGeometry(rTop, rBot, len, 14));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = yCenter;
      return mesh;
    };

    const makeMuscle = (
      m: MuscleGroup,
      rx: number,
      ry: number,
      rz: number,
      pos: [number, number, number],
      rot: [number, number, number] = [0, 0, 0],
    ) => {
      const geo = regGeo(new THREE.SphereGeometry(1, 14, 12));
      const mesh = new THREE.Mesh(geo, getMuscleMat(m));
      mesh.scale.set(rx, ry, rz);
      mesh.position.set(...pos);
      mesh.rotation.set(...rot);
      return mesh;
    };

    const root = new THREE.Group();
    const hips = new THREE.Group();
    hips.position.set(0, 0.94, 0);
    root.add(hips);

    // Pelvis + Glutes
    const pelvis = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.145, 0.125, 0.15, 16)), baseMat);
    hips.add(pelvis);
    hips.add(makeMuscle("glutes", 0.085, 0.09, 0.075, [0.068, -0.02, -0.055]));
    hips.add(makeMuscle("glutes", 0.085, 0.09, 0.075, [-0.068, -0.02, -0.055]));

    // Spine + Core
    const spine = new THREE.Group();
    spine.position.set(0, 0.08, 0);
    hips.add(spine);
    spine.add(makeLimb(0.145, 0.125, 0.22, baseMat, 0.11));
    spine.add(makeMuscle("core", 0.095, 0.105, 0.055, [0, 0.12, 0.068]));

    // Chest (V-taper flared upper torso)
    const chest = new THREE.Group();
    chest.position.set(0, 0.22, 0);
    spine.add(chest);
    chest.add(makeLimb(0.20, 0.145, 0.25, baseMat, 0.125));
    // Lats (V-silhouette wings)
    chest.add(makeMuscle("lats", 0.095, 0.125, 0.055, [0.135, 0.09, -0.04], [0, 0, 0.26]));
    chest.add(makeMuscle("lats", 0.095, 0.125, 0.055, [-0.135, 0.09, -0.04], [0, 0, -0.26]));
    // Upper back / traps
    chest.add(makeMuscle("upper_back", 0.10, 0.07, 0.055, [0, 0.20, -0.075]));
    // Chest pecs
    chest.add(makeMuscle("chest", 0.088, 0.068, 0.05, [0.082, 0.155, 0.082]));
    chest.add(makeMuscle("chest", 0.088, 0.068, 0.05, [-0.082, 0.155, 0.082]));

    // Neck & Head
    const neck = new THREE.Group();
    neck.position.set(0, 0.27, 0);
    chest.add(neck);
    neck.add(makeLimb(0.052, 0.058, 0.09, baseMat, 0.045));
    const head = new THREE.Group();
    head.position.set(0, 0.11, 0.01);
    neck.add(head);
    const headMesh = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.102, 16, 14)), baseMat);
    headMesh.scale.set(0.88, 1.08, 0.96);
    headMesh.position.y = 0.085;
    head.add(headMesh);

    const buildArm = (side: 1 | -1) => {
      const sh = new THREE.Group();
      sh.position.set(side * 0.235, 0.22, 0);
      chest.add(sh);
      sh.add(new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.058, 12, 10)), jointMat));

      const ua = new THREE.Group();
      sh.add(ua);
      ua.add(makeLimb(0.052, 0.044, 0.28, baseMat));
      // 3-head deltoid cap on upper arm top
      ua.add(makeMuscle("deltoid_ant", 0.05, 0.055, 0.045, [0, -0.025, 0.032]));
      ua.add(makeMuscle("deltoid_lat", 0.052, 0.058, 0.045, [side * 0.032, -0.025, 0]));
      ua.add(makeMuscle("deltoid_post", 0.048, 0.055, 0.045, [0, -0.025, -0.032]));
      // Biceps & Triceps
      ua.add(makeMuscle("biceps", 0.044, 0.085, 0.044, [0, -0.145, 0.022]));
      ua.add(makeMuscle("triceps", 0.045, 0.09, 0.045, [0, -0.145, -0.024]));

      const fa = new THREE.Group();
      fa.position.set(0, -0.28, 0);
      ua.add(fa);
      fa.add(new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.038, 10, 10)), jointMat));
      fa.add(makeLimb(0.042, 0.030, 0.25, baseMat));
      fa.add(makeMuscle("brachialis", 0.036, 0.068, 0.036, [side * 0.015, -0.06, 0.016]));

      const hand = new THREE.Group();
      hand.position.set(0, -0.25, 0);
      fa.add(hand);
      hand.add(new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.034, 10, 10)), jointMat));
      return { sh, ua, fa, hand };
    };

    const leftArm = buildArm(1);
    const rightArm = buildArm(-1);

    const buildLeg = (side: 1 | -1) => {
      const th = new THREE.Group();
      th.position.set(side * 0.105, -0.06, 0);
      hips.add(th);
      th.add(new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.062, 10, 10)), jointMat));
      th.add(makeLimb(0.072, 0.052, 0.42, baseMat));
      th.add(makeMuscle("quads", 0.058, 0.14, 0.055, [0, -0.20, 0.032]));
      th.add(makeMuscle("hamstrings", 0.052, 0.135, 0.05, [0, -0.20, -0.032]));

      const shin = new THREE.Group();
      shin.position.set(0, -0.42, 0);
      th.add(shin);
      shin.add(new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.045, 10, 10)), jointMat));
      shin.add(makeLimb(0.048, 0.034, 0.40, baseMat));

      const foot = new THREE.Group();
      foot.position.set(0, -0.40, 0.03);
      shin.add(foot);
      const footMesh = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.075, 0.045, 0.17)), baseMat);
      footMesh.position.set(0, -0.025, 0.03);
      foot.add(footMesh);
      return { th, shin, foot };
    };

    const leftLeg = buildLeg(1);
    const rightLeg = buildLeg(-1);

    // Build Dumbbell & Barbell Props
    const makeDumbbell = (length = 0.28) => {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.014, 0.014, length, 10)), propMat);
      bar.rotation.z = Math.PI / 2;
      g.add(bar);
      for (const sx of [-1, 1]) {
        const p1 = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.026, 16)), plateMat);
        p1.rotation.z = Math.PI / 2;
        p1.position.x = sx * (length * 0.36);
        g.add(p1);
        const rim = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.068, 0.004, 8, 20)), propMat);
        rim.rotation.y = Math.PI / 2;
        rim.position.x = sx * (length * 0.36);
        g.add(rim);
      }
      return g;
    };

    this.lDumbbell = makeDumbbell(0.28);
    this.rDumbbell = makeDumbbell(0.28);
    this.shortBarbell = makeDumbbell(0.84);
    leftArm.hand.add(this.lDumbbell);
    rightArm.hand.add(this.rDumbbell);
    chest.add(this.shortBarbell);

    // Overhead pull-up bar
    const pullupBar = new THREE.Group();
    pullupBar.position.set(0, 2.08, 0.04);
    const barMesh = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.018, 0.018, 1.25, 12)), propMat);
    barMesh.rotation.z = Math.PI / 2;
    pullupBar.add(barMesh);
    root.add(pullupBar);

    this.joints = {
      root,
      hips,
      spine,
      chest,
      neck,
      head,
      lShoulder: leftArm.sh,
      rShoulder: rightArm.sh,
      lUpperArm: leftArm.ua,
      rUpperArm: rightArm.ua,
      lForearm: leftArm.fa,
      rForearm: rightArm.fa,
      lHand: leftArm.hand,
      rHand: rightArm.hand,
      lThigh: leftLeg.th,
      rThigh: rightLeg.th,
      lShin: leftLeg.shin,
      rShin: rightLeg.shin,
      lFoot: leftLeg.foot,
      rFoot: rightLeg.foot,
      pullupBar,
    };
  }

  public setProp(prop: RigPropType): void {
    this.lDumbbell.visible = prop === "dumbbell_pair";
    this.rDumbbell.visible =
      prop === "dumbbell_pair" || prop === "dumbbell_right" || prop === "dumbbell_center";
    this.shortBarbell.visible = prop === "short_barbell";
    this.joints.pullupBar.visible = prop === "pullup_bar";
  }

  public positionShortBarbellBetweenHands(): void {
    if (!this.shortBarbell.visible) return;
    const lw = new THREE.Vector3();
    const rw = new THREE.Vector3();
    this.joints.lHand.getWorldPosition(lw);
    this.joints.rHand.getWorldPosition(rw);
    const mid = lw.clone().add(rw).multiplyScalar(0.5);
    this.joints.chest.worldToLocal(mid);
    this.shortBarbell.position.copy(mid);
    const dir = lw.sub(rw);
    if (dir.lengthSq() > 0.0001) {
      this.shortBarbell.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
    }
  }

  public setHighlightedMuscles(
    primary: MuscleGroup[],
    secondary: MuscleGroup[],
    contraction01: number,
  ): void {
    const pSet = new Set(primary);
    const sSet = new Set(secondary);
    const pulse = 0.55 + 0.85 * Math.max(0, Math.min(1, contraction01));
    for (const [muscle, mat] of this.muscleMaterials.entries()) {
      if (pSet.has(muscle)) {
        mat.color.setHex(0xffffff);
        mat.emissiveIntensity = pulse;
      } else if (sSet.has(muscle)) {
        mat.color.setHex(0x88888d);
        mat.emissiveIntensity = 0.18 + 0.12 * contraction01;
      } else {
        mat.color.setHex(0x26262a);
        mat.emissiveIntensity = 0.015;
      }
    }
  }

  public createFloorRings(): THREE.Group {
    const g = new THREE.Group();
    const radii = [0.42, 0.68, 0.96, 1.26];
    radii.forEach((r, idx) => {
      const geo = this.disposableGeos[this.disposableGeos.push(new THREE.RingGeometry(r, r + 0.008, 64)) - 1];
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.24 - idx * 0.045,
        side: THREE.DoubleSide,
      });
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
