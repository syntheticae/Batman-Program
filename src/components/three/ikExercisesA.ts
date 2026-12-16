import type { RigPropType } from "./AnatomyRig";
import type { Vec3 } from "./poseSequences";

export interface IKHandSpec {
  palmPos: Vec3;
  elbowPole: Vec3;
  palmNormal: Vec3;
  fingerDir?: Vec3;
  grip: number;
}

export interface IKLegSpec {
  anklePos: Vec3;
  kneePole: Vec3;
  footPitch?: number;
  footYaw?: number;
}

export interface IKPropSpec {
  type: RigPropType;
  pos?: Vec3;
  axis?: Vec3;
  barY?: number;
  barZ?: number;
  supportBox?: {
    pos: Vec3;
    size: Vec3;
  };
}

export interface IKPoseSpec {
  pelvisPos: Vec3;
  pelvisRot: Vec3;
  spineBend: Vec3;
  headPitch?: number;
  clavicleLift?: number;
  leftHand: IKHandSpec;
  rightHand: IKHandSpec;
  leftLeg: IKLegSpec;
  rightLeg: IKLegSpec;
  prop: IKPropSpec;
}

export type IKEvaluator = (t: number) => IKPoseSpec;

export const lr = (a: number, b: number, t: number) => a + (b - a) * t;
export const lv3 = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lr(a[0], b[0], t),
  lr(a[1], b[1], t),
  lr(a[2], b[2], t),
];

export const STAND_L_LEG: IKLegSpec = {
  anklePos: [0.135, 0.086, -0.04],
  kneePole: [0.18, 0.52, 0.55],
  footPitch: 0,
  footYaw: 0.1,
};

export const STAND_R_LEG: IKLegSpec = {
  anklePos: [-0.135, 0.086, -0.04],
  kneePole: [-0.18, 0.52, 0.55],
  footPitch: 0,
  footYaw: -0.1,
};

export const SUPINE_L_LEG: IKLegSpec = {
  anklePos: [0.14, 0.086, 0.44],
  kneePole: [0.17, 0.65, 0.22],
  footPitch: 0,
  footYaw: 0.08,
};

export const SUPINE_R_LEG: IKLegSpec = {
  anklePos: [-0.14, 0.086, 0.44],
  kneePole: [-0.17, 0.65, 0.22],
  footPitch: 0,
  footYaw: -0.08,
};

export const IK_EXERCISES_A: Record<string, IKEvaluator> = {
  idle_vtaper: (t) => ({
    pelvisPos: [0, 0.945, -0.043],
    pelvisRot: [0, 0, 0],
    spineBend: [lr(0, -0.03, t), 0, 0],
    leftHand: {
      palmPos: [lr(0.28, 0.3, t), lr(0.87, 0.89, t), lr(0.01, 0.03, t)],
      elbowPole: [0.38, 1.15, -0.25],
      palmNormal: [-1, 0, 0],
      grip: 0.22,
    },
    rightHand: {
      palmPos: [lr(-0.28, -0.3, t), lr(0.87, 0.89, t), lr(0.01, 0.03, t)],
      elbowPole: [-0.38, 1.15, -0.25],
      palmNormal: [1, 0, 0],
      grip: 0.22,
    },
    leftLeg: STAND_L_LEG,
    rightLeg: STAND_R_LEG,
    prop: { type: "none" },
  }),

  overhead_press: (t) => ({
    pelvisPos: [0, 0.945, -0.043],
    pelvisRot: [0, 0, 0],
    spineBend: [lr(0.02, -0.03, t), 0, 0],
    clavicleLift: lr(0.02, 0.12, t),
    leftHand: {
      palmPos: [lr(0.35, 0.27, t), lr(1.5, 1.94, t), lr(0.11, 0.02, t)],
      elbowPole: [lr(0.52, 0.4, t), lr(1.18, 1.56, t), lr(0.28, 0.14, t)],
      palmNormal: [0, 0, 1],
      fingerDir: [0, 1, 0.15],
      grip: 1,
    },
    rightHand: {
      palmPos: [lr(-0.35, -0.27, t), lr(1.5, 1.94, t), lr(0.11, 0.02, t)],
      elbowPole: [lr(-0.52, -0.4, t), lr(1.18, 1.56, t), lr(0.28, 0.14, t)],
      palmNormal: [0, 0, 1],
      fingerDir: [0, 1, 0.15],
      grip: 1,
    },
    leftLeg: STAND_L_LEG,
    rightLeg: STAND_R_LEG,
    prop: { type: "dumbbell_pair" },
  }),

  half_kneeling_press: (t) => ({
    pelvisPos: [0, 0.56, -0.02],
    pelvisRot: [0, 0, 0],
    spineBend: [0.02, 0, 0],
    clavicleLift: lr(0.02, 0.1, t),
    leftHand: {
      palmPos: [0.24, 0.58, 0.08],
      elbowPole: [0.42, 0.78, -0.22],
      palmNormal: [-1, 0, 0],
      grip: 0.25,
    },
    rightHand: {
      palmPos: [lr(-0.32, -0.25, t), lr(1.12, 1.56, t), lr(0.1, 0.03, t)],
      elbowPole: [lr(-0.42, -0.34, t), lr(0.78, 1.18, t), lr(0.26, 0.14, t)],
      palmNormal: [0, 0, 1],
      fingerDir: [0, 1, 0.15],
      grip: 1,
    },
    leftLeg: {
      anklePos: [0.15, 0.086, 0.34],
      kneePole: [0.18, 0.52, 0.62],
      footPitch: 0,
      footYaw: 0.08,
    },
    rightLeg: {
      anklePos: [-0.14, 0.12, -0.44],
      kneePole: [-0.15, 0.06, 0.12],
      footPitch: 1.15,
      footYaw: 0,
    },
    prop: { type: "dumbbell_right" },
  }),

  short_barbell_ohp: (t) => {
    const barY = lr(1.48, 1.94, t);
    const barZ = lr(0.16, 0.03, t);
    return {
      pelvisPos: [0, 0.945, -0.043],
      pelvisRot: [0, 0, 0],
      spineBend: [lr(0.02, -0.03, t), 0, 0],
      clavicleLift: lr(0.02, 0.12, t),
      leftHand: {
        palmPos: [0.3, barY, barZ],
        elbowPole: [lr(0.44, 0.38, t), lr(1.18, 1.56, t), lr(0.38, 0.16, t)],
        palmNormal: [0, 0, 1],
        fingerDir: [0, 1, 0.15],
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.3, barY, barZ],
        elbowPole: [lr(-0.44, -0.38, t), lr(1.18, 1.56, t), lr(0.38, 0.16, t)],
        palmNormal: [0, 0, 1],
        fingerDir: [0, 1, 0.15],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "short_barbell", pos: [0, barY, barZ], axis: [1, 0, 0] },
    };
  },

  arnold_press: (t) => {
    const arc = Math.sin(t * Math.PI);
    const lx = lr(0.21, 0.27, t) + arc * 0.13;
    const ly = lr(1.38, 1.92, t);
    const lz = lr(0.28, 0.04, t) + arc * 0.03;
    // Anatomical Arnold rotation: palms start facing face (-Z), sweep INWARD (-X for left, +X for right), finish forward (+Z)
    const ang = lr(Math.PI, 0, t);
    const pNormL: Vec3 = [-Math.sin(ang), 0, Math.cos(ang)];
    const pNormR: Vec3 = [Math.sin(ang), 0, Math.cos(ang)];
    return {
      pelvisPos: [0, 0.945, -0.043],
      pelvisRot: [0, 0, 0],
      spineBend: [lr(0.02, -0.02, t), 0, 0],
      clavicleLift: lr(0, 0.12, t),
      leftHand: {
        palmPos: [lx, ly, lz],
        elbowPole: [lr(0.23, 0.36, t) + arc * 0.2, lr(1.13, 1.56, t), lr(0.32, 0.12, t)],
        palmNormal: pNormL,
        fingerDir: [0, 1, 0.1],
        grip: 1,
      },
      rightHand: {
        palmPos: [-lx, ly, lz],
        elbowPole: [lr(-0.23, -0.36, t) - arc * 0.2, lr(1.13, 1.56, t), lr(0.32, 0.12, t)],
        palmNormal: pNormR,
        fingerDir: [0, 1, 0.1],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "dumbbell_pair" },
    };
  },

  lateral_raise: (t) => {
    const ang = lr(0.2, 1.48, t);
    const r = 0.56;
    const x = 0.21 + Math.sin(ang) * r;
    const y = 1.45 - Math.cos(ang) * r;
    const z = 0.06 + Math.sin(ang) * 0.1;
    return {
      pelvisPos: [0, 0.945, -0.043],
      pelvisRot: [0, 0, 0],
      spineBend: [0.1, 0, 0],
      clavicleLift: lr(0, 0.06, t),
      leftHand: {
        palmPos: [x, y, z],
        elbowPole: [x * 0.72, y + 0.04, z - 0.26],
        palmNormal: [-Math.cos(ang), -Math.sin(ang), 0],
        grip: 1,
      },
      rightHand: {
        palmPos: [-x, y, z],
        elbowPole: [-x * 0.72, y + 0.04, z - 0.26],
        palmNormal: [Math.cos(ang), -Math.sin(ang), 0],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "dumbbell_pair" },
    };
  },

  leaning_lateral_raise: (t) => {
    const ang = lr(0.22, 1.5, t);
    const r = 0.48;
    const rx = -0.22 - Math.sin(ang) * r;
    const ry = 1.44 - Math.cos(ang) * r;
    const rz = 0.05 + Math.sin(ang) * 0.08;
    return {
      pelvisPos: [-0.05, 0.94, -0.043],
      pelvisRot: [0, 0, -0.14],
      spineBend: [0.06, 0, -0.08],
      leftHand: {
        palmPos: [0.58, 1.24, 0.04],
        elbowPole: [0.42, 1.18, -0.22],
        palmNormal: [0, -1, 0],
        grip: 0.9,
      },
      rightHand: {
        palmPos: [rx, ry, rz],
        elbowPole: [rx * 0.72, ry + 0.05, rz - 0.26],
        palmNormal: [Math.cos(ang), -Math.sin(ang), 0],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "dumbbell_right" },
    };
  },

  kneeling_lateral_raise: (t) => {
    const ang = lr(0.24, 1.48, t);
    const r = 0.56;
    const x = 0.21 + Math.sin(ang) * r;
    const y = 1.07 - Math.cos(ang) * r;
    const z = 0.06 + Math.sin(ang) * 0.1;
    return {
      pelvisPos: [0, 0.56, -0.02],
      pelvisRot: [0, 0, 0],
      spineBend: [0.08, 0, 0],
      leftHand: {
        palmPos: [x, y, z],
        elbowPole: [x * 0.72, y + 0.04, z - 0.26],
        palmNormal: [-Math.cos(ang), -Math.sin(ang), 0],
        grip: 1,
      },
      rightHand: {
        palmPos: [-x, y, z],
        elbowPole: [-x * 0.72, y + 0.04, z - 0.26],
        palmNormal: [Math.cos(ang), -Math.sin(ang), 0],
        grip: 1,
      },
      leftLeg: {
        anklePos: [0.14, 0.12, -0.44],
        kneePole: [0.16, 0.06, 0.12],
        footPitch: 1.15,
      },
      rightLeg: {
        anklePos: [-0.14, 0.12, -0.44],
        kneePole: [-0.16, 0.06, 0.12],
        footPitch: 1.15,
      },
      prop: { type: "dumbbell_pair" },
    };
  },

  // True hinge-only kickback: elbows locked stationary high along ribs while forearms swing cleanly back!
  triceps_kickback: (t) => {
    const elbowY = 1.2;
    const elbowZ = 0.06;
    const ang = lr(-Math.PI / 2, -0.08, t);
    const r = 0.32;
    const hy = elbowY + Math.sin(ang) * r;
    const hz = elbowZ - Math.cos(ang) * r;
    return {
      pelvisPos: [0, 0.89, -0.14],
      pelvisRot: [0.22, 0, 0],
      spineBend: [0.72, 0, 0],
      headPitch: -0.42,
      leftHand: {
        palmPos: [0.26, hy, hz],
        elbowPole: [0.28, 1.48, -0.16],
        palmNormal: [-1, 0, 0],
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.26, hy, hz],
        elbowPole: [-0.28, 1.48, -0.16],
        palmNormal: [1, 0, 0],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "dumbbell_pair" },
    };
  },

  // Supine floor skull crusher: upper arms stay tilted slightly back while forearms hinge smoothly beside ears
  floor_skull_crusher: (t) => {
    const elbowY = 0.34;
    const elbowZ = -0.52;
    const ang = lr(2.65, 1.45, t);
    const r = 0.32;
    const hy = elbowY + Math.sin(ang) * r;
    const hz = elbowZ + Math.cos(ang) * r;
    return {
      pelvisPos: [0, 0.1, 0.02],
      pelvisRot: [-1.55, 0, 0],
      spineBend: [0, 0, 0],
      leftHand: {
        palmPos: [0.23, hy, hz],
        elbowPole: [0.26, 0.56, -0.3],
        palmNormal: [-1, 0, 0],
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.23, hy, hz],
        elbowPole: [-0.26, 0.56, -0.3],
        palmNormal: [1, 0, 0],
        grip: 1,
      },
      leftLeg: SUPINE_L_LEG,
      rightLeg: SUPINE_R_LEG,
      prop: { type: "dumbbell_pair" },
    };
  },

  // Two-handed overhead triceps extension: both palms cupping underside of top bell on shared center dumbbell!
  triceps_overhead: (t) => {
    const ang = lr(2.62, 1.48, t);
    const handY = 1.65 + Math.sin(ang) * 0.27;
    const handZ = -0.05 + Math.cos(ang) * 0.25;
    return {
      pelvisPos: [0, 0.945, -0.043],
      pelvisRot: [0, 0, 0],
      spineBend: [0, 0, 0],
      clavicleLift: 0.1,
      leftHand: {
        palmPos: [0.068, handY, handZ],
        elbowPole: [0.19, 1.72, 0.28],
        palmNormal: [-0.8, 0.6, 0],
        fingerDir: [0, 0.36, -0.93],
        grip: 0.72,
      },
      rightHand: {
        palmPos: [-0.068, handY, handZ],
        elbowPole: [-0.19, 1.72, 0.28],
        palmNormal: [0.8, 0.6, 0],
        fingerDir: [0, 0.36, -0.93],
        grip: 0.72,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "dumbbell_center", pos: [0, handY - 0.076, handZ], axis: [0, 1, 0] },
    };
  },

  arm_circles: (t) => {
    const a = t * Math.PI * 2;
    const r = 0.14;
    const x = 0.72;
    const y = 1.44 + Math.cos(a) * r;
    const z = 0.02 + Math.sin(a) * r;
    return {
      pelvisPos: [0, 0.945, -0.043],
      pelvisRot: [0, 0, 0],
      spineBend: [0, 0, 0],
      leftHand: {
        palmPos: [x, y, z],
        elbowPole: [0.46, y, z - 0.25],
        palmNormal: [0, -1, 0],
        grip: 0.15,
      },
      rightHand: {
        palmPos: [-x, y, z],
        elbowPole: [-0.46, y, z - 0.25],
        palmNormal: [0, -1, 0],
        grip: 0.15,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "none" },
    };
  },
};
