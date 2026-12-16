import type { AnatomyRig, RigPropType } from "./AnatomyRig";

export type Vec3 = [number, number, number];

export interface PoseFrame {
  hipsPos?: Vec3;
  hipsRot?: Vec3;
  spineRot?: Vec3;
  chestRot?: Vec3;
  /** [pitchX (forward < 0), humeralRollY (+ external on L / - external on R), abductZ (+ out on L / - out on R)] */
  lUpperArm?: Vec3;
  rUpperArm?: Vec3;
  /** [elbowFlexX (< 0 flexes), extraY, extraZ] */
  lForearm?: Vec3;
  rForearm?: Vec3;
  /** Anatomical forearm rotation: + supination (palm up/forward), - pronation (palm down/back), 0 neutral */
  lTwist?: number;
  rTwist?: number;
  /** Anatomical wrist dorsiflexion (+ bends hand back flat onto floor/thigh) */
  lWristBend?: number;
  rWristBend?: number;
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
  flatHands?: boolean;
  flatLeftHand?: boolean;
  pinHandsToFloor?: boolean;
  centerDumbbellHorizontal?: boolean;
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
    j.lUpperArm.rotation.set(Math.sin(a) * 0.28, 0, 1.48 + Math.cos(a) * 0.16);
    j.rUpperArm.rotation.set(Math.sin(a) * 0.28, 0, -1.48 - Math.cos(a) * 0.16);
    j.lForearm.rotation.set(-0.14, 0, 0);
    j.rForearm.rotation.set(-0.14, 0, 0);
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
    start: {
      lUpperArm: [0, 0, 0.16],
      rUpperArm: [0, 0, -0.16],
      lForearm: [-0.18, 0, 0],
      rForearm: [-0.18, 0, 0],
    },
    peak: {
      spineRot: [-0.03, 0, 0],
      lUpperArm: [0, 0, 0.21],
      rUpperArm: [0, 0, -0.21],
      lForearm: [-0.26, 0, 0],
      rForearm: [-0.26, 0, 0],
    },
  },
  // Scapular-plane DB Overhead Press: forearms vertical beside shoulders -> straight overhead lockout (+Z palms)
  overhead_press: {
    prop: "dumbbell_pair",
    cycleSec: 3.8,
    defaultAzimuth: 0.42,
    defaultPolar: 1.42,
    targetY: 1.24,
    camDist: 3.55,
    start: {
      lUpperArm: [-0.28, 1.25, 0.96],
      rUpperArm: [-0.28, -1.25, -0.96],
      lForearm: [-1.72, 0, 0],
      rForearm: [-1.72, 0, 0],
      lTwist: -0.15,
      rTwist: -0.15,
    },
    peak: {
      lUpperArm: [0.1, 1.36, 2.9],
      rUpperArm: [0.1, -1.36, -2.9],
      lForearm: [-0.12, 0, 0],
      rForearm: [-0.12, 0, 0],
      lTwist: -0.15,
      rTwist: -0.15,
    },
  },
  // Half-kneeling right-arm overhead press: left foot flat on floor, right knee grounded, right palm forward (+Z)
  half_kneeling_press: {
    prop: "dumbbell_right",
    cycleSec: 3.8,
    defaultAzimuth: -0.45,
    defaultPolar: 1.4,
    targetY: 0.94,
    start: {
      hipsPos: [0, 0.56, 0],
      lThigh: [-1.42, 0, 0.08],
      lShin: [1.45, 0, 0],
      rThigh: [0.12, 0, -0.05],
      rShin: [1.48, 0, 0],
      lUpperArm: [-0.15, 0, 0.22],
      lForearm: [-0.35, 0, 0],
      rUpperArm: [-0.28, -1.25, -0.96],
      rForearm: [-1.72, 0, 0],
      rTwist: -0.15,
    },
    peak: {
      hipsPos: [0, 0.56, 0],
      lThigh: [-1.42, 0, 0.08],
      lShin: [1.45, 0, 0],
      rThigh: [0.12, 0, -0.05],
      rShin: [1.48, 0, 0],
      lUpperArm: [-0.15, 0, 0.22],
      lForearm: [-0.35, 0, 0],
      rUpperArm: [0.1, -1.36, -2.9],
      rForearm: [-0.12, 0, 0],
      rTwist: -0.15,
    },
  },
  // Short barbell OHP: pronated grip forward (+Z), barbell clears face cleanly at front rack -> vertical overhead
  short_barbell_ohp: {
    prop: "short_barbell",
    cycleSec: 3.8,
    defaultAzimuth: 0.45,
    defaultPolar: 1.42,
    targetY: 1.24,
    camDist: 3.55,
    start: {
      lUpperArm: [-0.48, 1.12, 0.8],
      rUpperArm: [-0.48, -1.12, -0.8],
      lForearm: [-1.88, 0, 0],
      rForearm: [-1.88, 0, 0],
      lTwist: -0.22,
      rTwist: -0.22,
    },
    peak: {
      lUpperArm: [0.1, 1.36, 2.92],
      rUpperArm: [0.1, -1.36, -2.92],
      lForearm: [-0.1, 0, 0],
      rForearm: [-0.1, 0, 0],
      lTwist: -0.15,
      rTwist: -0.15,
    },
  },
  // Arnold Press: starts supinated in front of chest (palms facing face) -> rotates out & presses pronated overhead
  arnold_press: {
    prop: "dumbbell_pair",
    cycleSec: 4.0,
    defaultAzimuth: 0.24,
    defaultPolar: 1.42,
    targetY: 1.24,
    camDist: 3.55,
    start: {
      lUpperArm: [-1.05, 0.05, 0.22],
      rUpperArm: [-1.05, -0.05, -0.22],
      lForearm: [-1.85, 0, 0],
      rForearm: [-1.85, 0, 0],
      lTwist: 1.42,
      rTwist: 1.42,
    },
    peak: {
      lUpperArm: [0.1, 1.36, 2.9],
      rUpperArm: [0.1, -1.36, -2.9],
      lForearm: [-0.12, 0, 0],
      rForearm: [-0.12, 0, 0],
      lTwist: -0.15,
      rTwist: -0.15,
    },
  },
  // Lateral Raise: slight 10 deg torso lean, scapular plane sweep, palms facing cleanly downward
  lateral_raise: {
    prop: "dumbbell_pair",
    cycleSec: 3.4,
    defaultAzimuth: 0.2,
    defaultPolar: 1.42,
    targetY: 1.12,
    start: {
      spineRot: [0.1, 0, 0],
      lUpperArm: [-0.16, 0, 0.22],
      rUpperArm: [-0.16, 0, -0.22],
      lForearm: [-0.24, 0, 0],
      rForearm: [-0.24, 0, 0],
    },
    peak: {
      spineRot: [0.1, 0, 0],
      lUpperArm: [-0.24, 0, 1.44],
      rUpperArm: [-0.24, 0, -1.44],
      lForearm: [-0.26, 0, 0],
      rForearm: [-0.26, 0, 0],
    },
  },
  // Leaning One-Arm Lateral Raise: left hand braces on imaginary doorframe, right arm sweeps cleanly out
  leaning_lateral_raise: {
    prop: "dumbbell_right",
    cycleSec: 3.4,
    defaultAzimuth: 0.14,
    defaultPolar: 1.42,
    targetY: 1.12,
    start: {
      spineRot: [0.08, 0, -0.18],
      lUpperArm: [-0.18, 0, 1.05],
      lForearm: [-0.2, 0, 0],
      rUpperArm: [-0.16, 0, -0.22],
      rForearm: [-0.22, 0, 0],
    },
    peak: {
      spineRot: [0.08, 0, -0.18],
      lUpperArm: [-0.18, 0, 1.05],
      lForearm: [-0.2, 0, 0],
      rUpperArm: [-0.2, 0, -1.56],
      rForearm: [-0.24, 0, 0],
    },
  },
  // Tall-kneeling lateral raise: shins grounded cleanly on floor, strict zero momentum
  kneeling_lateral_raise: {
    prop: "dumbbell_pair",
    cycleSec: 3.6,
    defaultAzimuth: 0.2,
    defaultPolar: 1.42,
    targetY: 0.88,
    start: {
      hipsPos: [0, 0.54, 0],
      lThigh: [0, 0, 0.05],
      rThigh: [0, 0, -0.05],
      lShin: [1.55, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-0.16, 0, 0.24],
      rUpperArm: [-0.16, 0, -0.24],
      lForearm: [-0.24, 0, 0],
      rForearm: [-0.24, 0, 0],
    },
    peak: {
      hipsPos: [0, 0.54, 0],
      lThigh: [0, 0, 0.05],
      rThigh: [0, 0, -0.05],
      lShin: [1.55, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-0.24, 0, 1.44],
      rUpperArm: [-0.24, 0, -1.44],
      lForearm: [-0.26, 0, 0],
      rForearm: [-0.26, 0, 0],
    },
  },
  // Triceps Kickback: upper arms tucked parallel to torso (clear of hips), neutral palms, pure elbow extension
  triceps_kickback: {
    prop: "dumbbell_pair",
    cycleSec: 3.4,
    defaultAzimuth: 1.25,
    defaultPolar: 1.38,
    targetY: 1.0,
    start: {
      hipsPos: [0, 0.9, 0],
      spineRot: [0.46, 0, 0],
      chestRot: [0.34, 0, 0],
      lThigh: [-0.24, 0, 0.05],
      rThigh: [-0.24, 0, -0.05],
      lShin: [0.38, 0, 0],
      rShin: [0.38, 0, 0],
      lUpperArm: [0.56, 0, 0.16],
      rUpperArm: [0.56, 0, -0.16],
      lForearm: [-1.52, 0, 0],
      rForearm: [-1.52, 0, 0],
    },
    peak: {
      hipsPos: [0, 0.9, 0],
      spineRot: [0.46, 0, 0],
      chestRot: [0.34, 0, 0],
      lThigh: [-0.24, 0, 0.05],
      rThigh: [-0.24, 0, -0.05],
      lShin: [0.38, 0, 0],
      rShin: [0.38, 0, 0],
      lUpperArm: [0.56, 0, 0.16],
      rUpperArm: [0.56, 0, -0.16],
      lForearm: [-0.08, 0, 0],
      rForearm: [-0.08, 0, 0],
    },
  },
  // Floor DB Skull Crusher: back grounded on floor rings, upper arms slightly angled back, neutral palms clear of ears
  floor_skull_crusher: {
    prop: "dumbbell_pair",
    cycleSec: 3.8,
    defaultAzimuth: 1.35,
    defaultPolar: 1.18,
    targetY: 0.34,
    camDist: 3.6,
    start: {
      hipsPos: [0, 0.07, 0.06],
      hipsRot: [-1.55, 0, 0],
      lThigh: [-0.75, 0, 0.06],
      rThigh: [-0.75, 0, -0.06],
      lShin: [1.55, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-1.62, 0, 0.12],
      rUpperArm: [-1.62, 0, -0.12],
      lForearm: [-1.95, 0, 0],
      rForearm: [-1.95, 0, 0],
    },
    peak: {
      hipsPos: [0, 0.07, 0.06],
      hipsRot: [-1.55, 0, 0],
      lThigh: [-0.75, 0, 0.06],
      rThigh: [-0.75, 0, -0.06],
      lShin: [1.55, 0, 0],
      rShin: [1.55, 0, 0],
      lUpperArm: [-1.62, 0, 0.12],
      rUpperArm: [-1.62, 0, -0.12],
      lForearm: [-0.1, 0, 0],
      rForearm: [-0.1, 0, 0],
    },
  },
  // Overhead Triceps Extension (legacy/optional): two hands gripping 1 vertical center dumbbell behind head
  triceps_overhead: {
    prop: "dumbbell_center",
    cycleSec: 3.8,
    defaultAzimuth: 1.15,
    defaultPolar: 1.35,
    targetY: 1.24,
    camDist: 3.7,
    start: {
      lUpperArm: [-2.88, 0, -0.06],
      rUpperArm: [-2.88, 0, 0.06],
      lForearm: [-2.0, 0, 0],
      rForearm: [-2.0, 0, 0],
    },
    peak: {
      lUpperArm: [-2.92, 0, -0.06],
      rUpperArm: [-2.92, 0, 0.06],
      lForearm: [-0.12, 0, 0],
      rForearm: [-0.12, 0, 0],
    },
  },
};
