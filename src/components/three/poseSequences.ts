import type { AnatomyRig, RigPropType } from "./AnatomyRig";

export type Vec3 = [number, number, number];

export interface PoseFrame {
  hipsPos?: Vec3;
  hipsRot?: Vec3;
  spineRot?: Vec3;
  chestRot?: Vec3;
  lUpperArm?: Vec3;
  rUpperArm?: Vec3;
  lForearm?: Vec3;
  rForearm?: Vec3;
  lThigh?: Vec3;
  rThigh?: Vec3;
  lShin?: Vec3;
  rShin?: Vec3;
}

export interface PoseSequence {
  prop: RigPropType;
  cycleSec: number;
  defaultAzimuth: number;
  defaultPolar: number;
  targetY: number;
  camDist?: number;
  start: PoseFrame;
  peak: PoseFrame;
  circleMode?: boolean;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function lerpVec(a: Vec3 | undefined, b: Vec3 | undefined, t: number, fallback: Vec3 = [0, 0, 0]): Vec3 {
  const va = a ?? fallback;
  const vb = b ?? fallback;
  return [lerp(va[0], vb[0], t), lerp(va[1], vb[1], t), lerp(va[2], vb[2], t)];
}

export function applyPoseFrame(rig: AnatomyRig, seq: PoseSequence, t01: number): void {
  const j = rig.joints;
  const { start, peak } = seq;

  const hp = lerpVec(start.hipsPos, peak.hipsPos, t01, [0, 0.94, 0]);
  j.hips.position.set(hp[0], hp[1], hp[2]);
  j.hips.rotation.set(...lerpVec(start.hipsRot, peak.hipsRot, t01));
  j.spine.rotation.set(...lerpVec(start.spineRot, peak.spineRot, t01));
  j.chest.rotation.set(...lerpVec(start.chestRot, peak.chestRot, t01));

  if (seq.circleMode) {
    const a = t01 * Math.PI * 2;
    j.lUpperArm.rotation.set(Math.sin(a) * 0.45, 0, 1.45 + Math.cos(a) * 0.25);
    j.rUpperArm.rotation.set(Math.sin(a) * 0.45, 0, -1.45 - Math.cos(a) * 0.25);
    j.lForearm.rotation.set(-0.2, 0, 0);
    j.rForearm.rotation.set(-0.2, 0, 0);
  } else {
    j.lUpperArm.rotation.set(...lerpVec(start.lUpperArm, peak.lUpperArm, t01));
    j.rUpperArm.rotation.set(...lerpVec(start.rUpperArm, peak.rUpperArm, t01));
    j.lForearm.rotation.set(...lerpVec(start.lForearm, peak.lForearm, t01));
    j.rForearm.rotation.set(...lerpVec(start.rForearm, peak.rForearm, t01));
  }

  j.lThigh.rotation.set(...lerpVec(start.lThigh, peak.lThigh, t01));
  j.rThigh.rotation.set(...lerpVec(start.rThigh, peak.rThigh, t01));
  j.lShin.rotation.set(...lerpVec(start.lShin, peak.lShin, t01));
  j.rShin.rotation.set(...lerpVec(start.rShin, peak.rShin, t01));

  rig.setProp(seq.prop);
  rig.positionShortBarbellBetweenHands();
}

export const POSE_SEQUENCES_PRIMARY: Record<string, PoseSequence> = {
  idle_vtaper: {
    prop: "none",
    cycleSec: 4.5,
    defaultAzimuth: 0.35,
    defaultPolar: 1.42,
    targetY: 1.04,
    camDist: 3.3,
    start: { lUpperArm: [0, 0, 0.14], rUpperArm: [0, 0, -0.14], lForearm: [-0.2, 0, 0], rForearm: [-0.2, 0, 0] },
    peak: { spineRot: [-0.04, 0, 0], lUpperArm: [0, 0, 0.22], rUpperArm: [0, 0, -0.22], lForearm: [-0.32, 0, 0], rForearm: [-0.32, 0, 0] },
  },
  overhead_press: {
    prop: "dumbbell_pair",
    cycleSec: 3.8,
    defaultAzimuth: 0.42,
    defaultPolar: 1.42,
    targetY: 1.24,
    camDist: 3.55,
    start: { lUpperArm: [-0.4, 0, 1.05], rUpperArm: [-0.4, 0, -1.05], lForearm: [-1.85, 0, 0], rForearm: [-1.85, 0, 0] },
    peak: { lUpperArm: [-0.15, 0, 2.85], rUpperArm: [-0.15, 0, -2.85], lForearm: [-0.12, 0, 0], rForearm: [-0.12, 0, 0] },
  },
  half_kneeling_press: {
    prop: "dumbbell_right",
    cycleSec: 3.8,
    defaultAzimuth: -0.45,
    defaultPolar: 1.42,
    targetY: 0.92,
    start: {
      hipsPos: [0, 0.56, 0],
      lThigh: [-1.45, 0, 0],
      lShin: [1.45, 0, 0],
      rThigh: [0.15, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-0.25, 0, 0.15],
      rUpperArm: [-0.4, 0, -1.0],
      rForearm: [-1.9, 0, 0],
    },
    peak: {
      hipsPos: [0, 0.56, 0],
      lThigh: [-1.45, 0, 0],
      lShin: [1.45, 0, 0],
      rThigh: [0.15, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-0.25, 0, 0.15],
      rUpperArm: [-0.15, 0, -2.85],
      rForearm: [-0.12, 0, 0],
    },
  },
  short_barbell_ohp: {
    prop: "short_barbell",
    cycleSec: 3.8,
    defaultAzimuth: 0.42,
    defaultPolar: 1.42,
    targetY: 1.24,
    camDist: 3.55,
    start: { lUpperArm: [-0.75, 0, 0.45], rUpperArm: [-0.75, 0, -0.45], lForearm: [-2.05, 0, 0], rForearm: [-2.05, 0, 0] },
    peak: { lUpperArm: [-0.15, 0, 2.9], rUpperArm: [-0.15, 0, -2.9], lForearm: [-0.1, 0, 0], rForearm: [-0.1, 0, 0] },
  },
  arnold_press: {
    prop: "dumbbell_pair",
    cycleSec: 4.0,
    defaultAzimuth: 0.2,
    defaultPolar: 1.42,
    targetY: 1.24,
    camDist: 3.55,
    start: { lUpperArm: [-0.85, 0, 0.15], rUpperArm: [-0.85, 0, -0.15], lForearm: [-2.1, 0.7, 0], rForearm: [-2.1, -0.7, 0] },
    peak: { lUpperArm: [-0.15, 0, 2.85], rUpperArm: [-0.15, 0, -2.85], lForearm: [-0.12, 0, 0], rForearm: [-0.12, 0, 0] },
  },
  lateral_raise: {
    prop: "dumbbell_pair",
    cycleSec: 3.4,
    defaultAzimuth: 0.18,
    defaultPolar: 1.42,
    targetY: 1.12,
    start: { spineRot: [0.12, 0, 0], lUpperArm: [-0.12, 0, 0.18], rUpperArm: [-0.12, 0, -0.18], lForearm: [-0.3, 0, 0], rForearm: [-0.3, 0, 0] },
    peak: { spineRot: [0.12, 0, 0], lUpperArm: [-0.22, 0, 1.46], rUpperArm: [-0.22, 0, -1.46], lForearm: [-0.32, 0, 0], rForearm: [-0.32, 0, 0] },
  },
  leaning_lateral_raise: {
    prop: "dumbbell_right",
    cycleSec: 3.4,
    defaultAzimuth: 0.1,
    defaultPolar: 1.42,
    targetY: 1.12,
    start: { spineRot: [0.1, 0, -0.22], lUpperArm: [-0.2, 0, 1.05], rUpperArm: [0, 0, 0.18], rForearm: [-0.25, 0, 0] },
    peak: { spineRot: [0.1, 0, -0.22], lUpperArm: [-0.2, 0, 1.05], rUpperArm: [-0.15, 0, -1.62], rForearm: [-0.28, 0, 0] },
  },
  kneeling_lateral_raise: {
    prop: "dumbbell_pair",
    cycleSec: 3.8,
    defaultAzimuth: 0.18,
    defaultPolar: 1.42,
    targetY: 0.9,
    start: {
      hipsPos: [0, 0.56, 0],
      lThigh: [0, 0, 0],
      rThigh: [0, 0, 0],
      lShin: [1.55, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-0.12, 0, 0.18],
      rUpperArm: [-0.12, 0, -0.18],
      lForearm: [-0.3, 0, 0],
      rForearm: [-0.3, 0, 0],
    },
    peak: {
      hipsPos: [0, 0.56, 0],
      lThigh: [0, 0, 0],
      rThigh: [0, 0, 0],
      lShin: [1.55, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-0.2, 0, 1.48],
      rUpperArm: [-0.2, 0, -1.48],
      lForearm: [-0.32, 0, 0],
      rForearm: [-0.32, 0, 0],
    },
  },
  triceps_kickback: {
    prop: "dumbbell_pair",
    cycleSec: 3.4,
    defaultAzimuth: 1.25,
    defaultPolar: 1.38,
    targetY: 1.0,
    start: {
      hipsPos: [0, 0.9, 0],
      spineRot: [0.45, 0, 0],
      chestRot: [0.35, 0, 0],
      lThigh: [-0.25, 0, 0],
      rThigh: [-0.25, 0, 0],
      lShin: [0.4, 0, 0],
      rShin: [0.4, 0, 0],
      lUpperArm: [0.55, 0, 0.1],
      rUpperArm: [0.55, 0, -0.1],
      lForearm: [-1.55, 0, 0],
      rForearm: [-1.55, 0, 0],
    },
    peak: {
      hipsPos: [0, 0.9, 0],
      spineRot: [0.45, 0, 0],
      chestRot: [0.35, 0, 0],
      lThigh: [-0.25, 0, 0],
      rThigh: [-0.25, 0, 0],
      lShin: [0.4, 0, 0],
      rShin: [0.4, 0, 0],
      lUpperArm: [0.55, 0, 0.1],
      rUpperArm: [0.55, 0, -0.1],
      lForearm: [-0.1, 0, 0],
      rForearm: [-0.1, 0, 0],
    },
  },
  floor_skull_crusher: {
    prop: "dumbbell_pair",
    cycleSec: 3.8,
    defaultAzimuth: 1.35,
    defaultPolar: 1.18,
    targetY: 0.40,
    camDist: 3.6,
    start: {
      hipsPos: [0, 0.16, 0.06],
      hipsRot: [-1.55, 0, 0],
      lThigh: [-0.75, 0, 0],
      rThigh: [-0.75, 0, 0],
      lShin: [1.55, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-1.35, 0, 0.1],
      rUpperArm: [-1.35, 0, -0.1],
      lForearm: [-2.05, 0, 0],
      rForearm: [-2.05, 0, 0],
    },
    peak: {
      hipsPos: [0, 0.16, 0.06],
      hipsRot: [-1.55, 0, 0],
      lThigh: [-0.75, 0, 0],
      rThigh: [-0.75, 0, 0],
      lShin: [1.55, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-1.35, 0, 0.1],
      rUpperArm: [-1.35, 0, -0.1],
      lForearm: [-0.1, 0, 0],
      rForearm: [-0.1, 0, 0],
    },
  },
  triceps_overhead: {
    prop: "dumbbell_right",
    cycleSec: 3.8,
    defaultAzimuth: 1.15,
    defaultPolar: 1.35,
    targetY: 1.25,
    start: { lUpperArm: [-2.85, 0, -0.18], rUpperArm: [-2.85, 0, 0.18], lForearm: [-2.15, 0, 0], rForearm: [-2.15, 0, 0] },
    peak: { lUpperArm: [-2.9, 0, -0.18], rUpperArm: [-2.9, 0, 0.18], lForearm: [-0.15, 0, 0], rForearm: [-0.15, 0, 0] },
  },
};
