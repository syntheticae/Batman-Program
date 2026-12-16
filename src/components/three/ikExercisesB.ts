import {
  IK_EXERCISES_A,
  STAND_L_LEG,
  STAND_R_LEG,
  SUPINE_L_LEG,
  SUPINE_R_LEG,
  lr,
  type IKEvaluator,
  type IKPoseSpec,
} from "./ikExercisesA";
import type { Vec3 } from "./poseSequences";

const IK_EXERCISES_B: Record<string, IKEvaluator> = {
  // Push-up: flat palms GLUED at y=0.022, toes GLUED on floor, 45-deg arrow elbows, rigid plank!
  push_up: (t) => ({
    pelvisPos: [0, lr(0.38, 0.2, t), -0.14],
    pelvisRot: [lr(1.32, 1.48, t), 0, 0],
    spineBend: [0, 0, 0],
    headPitch: -0.35,
    leftHand: {
      palmPos: [0.29, 0.022, 0.44],
      elbowPole: [0.46, lr(0.24, 0.36, t), 0.16],
      palmNormal: [0, -1, 0],
      fingerDir: [0, 0, 1],
      grip: 0.03,
    },
    rightHand: {
      palmPos: [-0.29, 0.022, 0.44],
      elbowPole: [-0.46, lr(0.24, 0.36, t), 0.16],
      palmNormal: [0, -1, 0],
      fingerDir: [0, 0, 1],
      grip: 0.03,
    },
    leftLeg: {
      anklePos: [0.13, 0.13, -1.0],
      kneePole: [0.14, 0.24, -0.54],
      footPitch: 1.18,
    },
    rightLeg: {
      anklePos: [-0.13, 0.13, -1.0],
      kneePole: [-0.14, 0.24, -0.54],
      footPitch: 1.18,
    },
    prop: { type: "none" },
  }),

  // Diamond Push-up: close flat palms angled slightly inward on floor, elbows tucked cleanly back
  diamond_push_up: (t) => ({
    pelvisPos: [0, lr(0.38, 0.2, t), -0.14],
    pelvisRot: [lr(1.32, 1.48, t), 0, 0],
    spineBend: [0, 0, 0],
    headPitch: -0.35,
    leftHand: {
      palmPos: [0.1, 0.022, 0.44],
      elbowPole: [0.34, lr(0.24, 0.36, t), 0.12],
      palmNormal: [0, -1, 0],
      fingerDir: [-0.35, 0, 0.94],
      grip: 0.03,
    },
    rightHand: {
      palmPos: [-0.1, 0.022, 0.44],
      elbowPole: [-0.34, lr(0.24, 0.36, t), 0.12],
      palmNormal: [0, -1, 0],
      fingerDir: [0.35, 0, 0.94],
      grip: 0.03,
    },
    leftLeg: {
      anklePos: [0.13, 0.13, -1.0],
      kneePole: [0.14, 0.24, -0.54],
      footPitch: 1.18,
    },
    rightLeg: {
      anklePos: [-0.13, 0.13, -1.0],
      kneePole: [-0.14, 0.24, -0.54],
      footPitch: 1.18,
    },
    prop: { type: "none" },
  }),

  // Pike Push-up: razor-sharp straight-back inverted-V with BOTH flat palms & toes anchored on floor
  pike_push_up: (t) => ({
    pelvisPos: [0, lr(0.76, 0.66, t), lr(-0.18, -0.12, t)],
    pelvisRot: [lr(2.16, 2.26, t), 0, 0],
    spineBend: [0.06, 0, 0],
    headPitch: -0.1,
    leftHand: {
      palmPos: [0.27, 0.022, 0.38],
      elbowPole: [0.46, lr(0.32, 0.38, t), 0.14],
      palmNormal: [0, -1, 0],
      fingerDir: [0, 0, 1],
      grip: 0.03,
    },
    rightHand: {
      palmPos: [-0.27, 0.022, 0.38],
      elbowPole: [-0.46, lr(0.32, 0.38, t), 0.14],
      palmNormal: [0, -1, 0],
      fingerDir: [0, 0, 1],
      grip: 0.03,
    },
    leftLeg: {
      anklePos: [0.15, 0.12, -0.78],
      kneePole: [0.15, 0.44, -0.32],
      footPitch: 1.05,
    },
    rightLeg: {
      anklePos: [-0.15, 0.12, -0.78],
      kneePole: [-0.15, 0.44, -0.32],
      footPitch: 1.05,
    },
    prop: { type: "none" },
  }),

  // DB Floor Press: elbows touch floor at 45 deg, forearms vertical, pressing straight up
  db_floor_press: (t) => ({
    pelvisPos: [0, 0.1, 0.02],
    pelvisRot: [-1.55, 0, 0],
    spineBend: [0, 0, 0],
    leftHand: {
      palmPos: [lr(0.36, 0.22, t), lr(0.36, 0.66, t), -0.44],
      elbowPole: [lr(0.44, 0.36, t), lr(0.06, 0.34, t), -0.34],
      palmNormal: [-0.55, 0, 0.83],
      fingerDir: [0, 1, 0],
      grip: 1,
    },
    rightHand: {
      palmPos: [lr(-0.36, -0.22, t), lr(0.36, 0.66, t), -0.44],
      elbowPole: [lr(-0.44, -0.36, t), lr(0.06, 0.34, t), -0.34],
      palmNormal: [0.55, 0, 0.83],
      fingerDir: [0, 1, 0],
      grip: 1,
    },
    leftLeg: SUPINE_L_LEG,
    rightLeg: SUPINE_R_LEG,
    prop: { type: "dumbbell_pair" },
  }),

  // Pull-up: wide pronated closed fists LOCKED 0.000m on fixed bar in front of chin!
  pull_up: (t) => {
    const pelvY = lr(1.12, 1.43, t);
    return {
      pelvisPos: [0, pelvY, -0.04],
      pelvisRot: [0, 0, 0],
      spineBend: [lr(0.02, -0.16, t), 0, 0],
      clavicleLift: lr(0.14, -0.04, t),
      leftHand: {
        palmPos: [0.34, 2.12, 0.1],
        elbowPole: [0.46, lr(1.82, 1.5, t), 0.22],
        palmNormal: [0, 0, 1],
        fingerDir: [0, 1, 0],
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.34, 2.12, 0.1],
        elbowPole: [-0.46, lr(1.82, 1.5, t), 0.22],
        palmNormal: [0, 0, 1],
        fingerDir: [0, 1, 0],
        grip: 1,
      },
      leftLeg: {
        anklePos: [0.12, pelvY - 0.72, -0.34],
        kneePole: [0.14, pelvY - 0.42, 0.25],
        footPitch: 0.35,
      },
      rightLeg: {
        anklePos: [-0.12, pelvY - 0.72, -0.34],
        kneePole: [-0.14, pelvY - 0.42, 0.25],
        footPitch: 0.35,
      },
      prop: { type: "pullup_bar", barY: 2.12, barZ: 0.1 },
    };
  },

  // Chin-up: shoulder-width SUPINATED grip (palms facing face -Z) locked 0.000m on bar in front of chin!
  chin_up: (t) => {
    const pelvY = lr(1.14, 1.45, t);
    return {
      pelvisPos: [0, pelvY, -0.04],
      pelvisRot: [0, 0, 0],
      spineBend: [lr(0.02, -0.16, t), 0, 0],
      clavicleLift: lr(0.12, -0.04, t),
      leftHand: {
        palmPos: [0.22, 2.12, 0.1],
        elbowPole: [0.26, lr(1.82, 1.5, t), 0.38],
        palmNormal: [0, 0, -1],
        fingerDir: [0, 1, 0],
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.22, 2.12, 0.1],
        elbowPole: [-0.26, lr(1.82, 1.5, t), 0.38],
        palmNormal: [0, 0, -1],
        fingerDir: [0, 1, 0],
        grip: 1,
      },
      leftLeg: {
        anklePos: [0.12, pelvY - 0.72, -0.34],
        kneePole: [0.14, pelvY - 0.42, 0.25],
        footPitch: 0.35,
      },
      rightLeg: {
        anklePos: [-0.12, pelvY - 0.72, -0.34],
        kneePole: [-0.14, pelvY - 0.42, 0.25],
        footPitch: 0.35,
      },
      prop: { type: "pullup_bar", barY: 2.12, barZ: 0.1 },
    };
  },

  // Floor DB Pullover: both hands locked onto top bell of center dumbbell sweeping overhead -> chest
  floor_db_pullover: (t) => {
    const ang = lr(2.92, 1.52, t);
    const shY = 0.18;
    const shZ = -0.44;
    const r = 0.48;
    const handY = shY + Math.sin(ang) * r;
    const handZ = shZ + Math.cos(ang) * r;
    const axY = Math.sin(ang);
    const axZ = Math.cos(ang);
    return {
      pelvisPos: [0, 0.1, 0.02],
      pelvisRot: [-1.55, 0, 0],
      spineBend: [0, 0, 0],
      leftHand: {
        palmPos: [0.064, handY, handZ],
        elbowPole: [0.22, handY - 0.14, handZ + 0.12],
        palmNormal: [-0.88, -axY * 0.45, -axZ * 0.45],
        grip: 0.72,
      },
      rightHand: {
        palmPos: [-0.064, handY, handZ],
        elbowPole: [-0.22, handY - 0.14, handZ + 0.12],
        palmNormal: [0.88, -axY * 0.45, -axZ * 0.45],
        grip: 0.72,
      },
      leftLeg: SUPINE_L_LEG,
      rightLeg: SUPINE_R_LEG,
      prop: {
        type: "dumbbell_center",
        pos: [0, handY - axY * 0.075, handZ - axZ * 0.075],
        axis: [0, axY, axZ],
      },
    };
  },

  // Staggered-Stance One-Arm DB Row (Tumpuan Lutut): flat left palm planted DIRECTLY ON LEFT THIGH/KNEE!
  staggered_row: (t) => ({
    pelvisPos: [0, 0.73, -0.08],
    pelvisRot: [0.26, 0, 0],
    spineBend: [0.78, 0, 0],
    headPitch: -0.45,
    leftHand: {
      palmPos: [0.14, 0.61, 0.22],
      elbowPole: [0.34, 0.85, 0.12],
      palmNormal: [0, -1, 0],
      fingerDir: [0, -0.25, 0.97],
      grip: 0.04,
    },
    rightHand: {
      palmPos: [lr(-0.24, -0.25, t), lr(0.58, 0.89, t), lr(0.24, 0.0, t)],
      elbowPole: [lr(-0.34, -0.36, t), lr(0.96, 1.26, t), lr(0.06, -0.32, t)],
      palmNormal: [1, 0, 0],
      grip: 1,
    },
    leftLeg: {
      anklePos: [0.15, 0.086, 0.34],
      kneePole: [0.16, 0.56, 0.62],
      footPitch: 0,
      footYaw: 0.08,
    },
    rightLeg: {
      anklePos: [-0.15, 0.13, -0.56],
      kneePole: [-0.16, 0.44, -0.18],
      footPitch: 0.55,
      footYaw: -0.08,
    },
    prop: { type: "dumbbell_right" },
  }),

  two_arm_db_row: (t) => ({
    pelvisPos: [0, 0.88, -0.15],
    pelvisRot: [0.22, 0, 0],
    spineBend: [0.7, 0, 0],
    headPitch: -0.42,
    leftHand: {
      palmPos: [0.25, lr(0.74, 1.02, t), lr(0.22, 0.0, t)],
      elbowPole: [0.35, lr(1.08, 1.38, t), lr(0.04, -0.34, t)],
      palmNormal: [-1, 0, 0],
      grip: 1,
    },
    rightHand: {
      palmPos: [-0.25, lr(0.74, 1.02, t), lr(0.22, 0.0, t)],
      elbowPole: [-0.35, lr(1.08, 1.38, t), lr(0.04, -0.34, t)],
      palmNormal: [1, 0, 0],
      grip: 1,
    },
    leftLeg: STAND_L_LEG,
    rightLeg: STAND_R_LEG,
    prop: { type: "dumbbell_pair" },
  }),

  short_barbell_row: (t) => {
    const barY = lr(0.74, 1.02, t);
    const barZ = lr(0.22, 0.04, t);
    return {
      pelvisPos: [0, 0.88, -0.15],
      pelvisRot: [0.22, 0, 0],
      spineBend: [0.7, 0, 0],
      headPitch: -0.42,
      leftHand: {
        palmPos: [0.26, barY, barZ],
        elbowPole: [0.38, lr(1.08, 1.38, t), lr(0.02, -0.34, t)],
        palmNormal: [0, 0, -1],
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.26, barY, barZ],
        elbowPole: [-0.38, lr(1.08, 1.38, t), lr(0.02, -0.34, t)],
        palmNormal: [0, 0, -1],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "short_barbell", pos: [0, barY, barZ], axis: [1, 0, 0] },
    };
  },

  // True locked-elbow supinated DB Curl: elbows stay stationary beside ribs while hands trace clean circular curl arc!
  db_curl: (t) => {
    const ang = lr(-1.38, 1.05, t);
    const elbowY = 1.18;
    const elbowZ = -0.02;
    const r = 0.28;
    const hy = elbowY + Math.sin(ang) * r;
    const hz = elbowZ + Math.cos(ang) * r;
    const pNorm: Vec3 = [0, Math.cos(ang) * 0.85, -Math.sin(ang) * 0.85 + 0.15];
    return {
      pelvisPos: [0, 0.945, -0.043],
      pelvisRot: [0, 0, 0],
      spineBend: [0, 0, 0],
      leftHand: {
        palmPos: [0.24, hy, hz],
        elbowPole: [0.26, 1.12, -0.35],
        palmNormal: pNorm,
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.24, hy, hz],
        elbowPole: [-0.26, 1.12, -0.35],
        palmNormal: pNorm,
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "dumbbell_pair" },
    };
  },

  short_barbell_curl: (t) => {
    const ang = lr(-1.28, 1.0, t);
    const elbowY = 1.18;
    const elbowZ = 0.0;
    const r = 0.28;
    const barY = elbowY + Math.sin(ang) * r;
    const barZ = elbowZ + Math.cos(ang) * r;
    const pNorm: Vec3 = [0, Math.cos(ang) * 0.85, -Math.sin(ang) * 0.85 + 0.15];
    return {
      pelvisPos: [0, 0.945, -0.043],
      pelvisRot: [0, 0, 0],
      spineBend: [0, 0, 0],
      leftHand: {
        palmPos: [0.24, barY, barZ],
        elbowPole: [0.26, 1.12, -0.35],
        palmNormal: pNorm,
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.24, barY, barZ],
        elbowPole: [-0.26, 1.12, -0.35],
        palmNormal: pNorm,
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "short_barbell", pos: [0, barY, barZ], axis: [1, 0, 0] },
    };
  },

  concentration_curl: (t) => {
    const ang = lr(-1.25, 1.05, t);
    const elbowY = 0.72;
    const elbowZ = 0.14;
    const r = 0.24;
    const hy = elbowY + Math.sin(ang) * r;
    const hz = elbowZ + Math.cos(ang) * r;
    const pNorm: Vec3 = [0, Math.cos(ang) * 0.85, -Math.sin(ang) * 0.85 + 0.15];
    return {
      pelvisPos: [0, 0.56, -0.16],
      pelvisRot: [0.16, 0, 0],
      spineBend: [0.55, 0, 0],
      headPitch: -0.3,
      leftHand: {
        palmPos: [0.25, 0.54, 0.24],
        elbowPole: [0.4, 0.76, 0.08],
        palmNormal: [0, -1, 0],
        fingerDir: [0, -0.2, 0.98],
        grip: 0.04,
      },
      rightHand: {
        palmPos: [-0.2, hy, hz],
        elbowPole: [-0.24, 0.58, 0.26],
        palmNormal: pNorm,
        grip: 1,
      },
      leftLeg: {
        anklePos: [0.26, 0.086, 0.24],
        kneePole: [0.38, 0.52, 0.54],
        footPitch: 0,
        footYaw: 0.28,
      },
      rightLeg: {
        anklePos: [-0.26, 0.086, 0.24],
        kneePole: [-0.38, 0.52, 0.54],
        footPitch: 0,
        footYaw: -0.28,
      },
      prop: { type: "dumbbell_right" },
    };
  },

  hammer_curl: (t) => {
    const ang = lr(-1.38, 1.05, t);
    const elbowY = 1.18;
    const elbowZ = -0.02;
    const r = 0.28;
    const hy = elbowY + Math.sin(ang) * r;
    const hz = elbowZ + Math.cos(ang) * r;
    return {
      pelvisPos: [0, 0.945, -0.043],
      pelvisRot: [0, 0, 0],
      spineBend: [0, 0, 0],
      leftHand: {
        palmPos: [0.25, hy, hz],
        elbowPole: [0.28, 1.12, -0.35],
        palmNormal: [-1, 0, 0],
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.25, hy, hz],
        elbowPole: [-0.28, 1.12, -0.35],
        palmNormal: [1, 0, 0],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "dumbbell_pair" },
    };
  },

  cross_hammer_curl: (t) => {
    const ang = lr(-1.35, 1.0, t);
    const elbowY = 1.18;
    const elbowZ = 0.0;
    const r = 0.28;
    const hy = elbowY + Math.sin(ang) * r;
    const hz = elbowZ + Math.cos(ang) * r;
    return {
      pelvisPos: [0, 0.945, -0.043],
      pelvisRot: [0, 0, 0],
      spineBend: [0, 0, 0],
      leftHand: {
        palmPos: [0.28, 0.87, 0.02],
        elbowPole: [0.36, 1.15, -0.25],
        palmNormal: [-1, 0, 0],
        grip: 0.22,
      },
      rightHand: {
        palmPos: [lr(-0.26, 0.04, t), hy, hz + 0.04],
        elbowPole: [-0.32, 1.12, -0.22],
        palmNormal: [0.65, 0.2, -0.73],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "dumbbell_right" },
    };
  },

  rear_delt_fly: (t) => {
    const ang = lr(0.18, 1.48, t);
    const r = 0.54;
    const x = 0.21 + Math.sin(ang) * r;
    const y = 1.24 - Math.cos(ang) * r;
    const z = 0.24;
    return {
      pelvisPos: [0, 0.88, -0.15],
      pelvisRot: [0.22, 0, 0],
      spineBend: [0.76, 0, 0],
      headPitch: -0.4,
      leftHand: {
        palmPos: [x, y, z],
        elbowPole: [x * 0.72, y + 0.14, z - 0.2],
        palmNormal: [-Math.cos(ang), -Math.sin(ang), 0],
        grip: 1,
      },
      rightHand: {
        palmPos: [-x, y, z],
        elbowPole: [-x * 0.72, y + 0.14, z - 0.2],
        palmNormal: [Math.cos(ang), -Math.sin(ang), 0],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "dumbbell_pair" },
    };
  },

  prone_reverse_fly: (t) => ({
    pelvisPos: [0, 0.1, 0],
    pelvisRot: [1.54, 0, 0],
    spineBend: [lr(-0.08, -0.22, t), 0, 0],
    headPitch: -0.25,
    leftHand: {
      palmPos: [lr(0.64, 0.68, t), lr(0.08, 0.28, t), 0.34],
      elbowPole: [0.46, lr(0.16, 0.34, t), 0.26],
      palmNormal: [0, -1, 0],
      grip: 1,
    },
    rightHand: {
      palmPos: [lr(-0.64, -0.68, t), lr(0.08, 0.28, t), 0.34],
      elbowPole: [-0.46, lr(0.16, 0.34, t), 0.26],
      palmNormal: [0, -1, 0],
      grip: 1,
    },
    leftLeg: {
      anklePos: [0.13, 0.12, -0.88],
      kneePole: [0.14, 0.16, -0.46],
      footPitch: 1.15,
    },
    rightLeg: {
      anklePos: [-0.13, 0.12, -0.88],
      kneePole: [-0.14, 0.16, -0.46],
      footPitch: 1.15,
    },
    prop: { type: "dumbbell_pair" },
  }),

  // Goblet Squat: BOTH hands physically CUPPING the top bell/plate of vertical center dumbbell (0.000mm gap!), feet glued flat!
  goblet_squat: (t) => {
    const pelvY = lr(0.94, 0.56, t);
    const pelvZ = lr(-0.04, -0.24, t);
    const dbY = pelvY + lr(0.41, 0.35, t);
    const dbZ = pelvZ + lr(0.27, 0.37, t);
    return {
      pelvisPos: [0, pelvY, pelvZ],
      pelvisRot: [lr(0, 0.14, t), 0, 0],
      spineBend: [lr(0.02, 0.24, t), 0, 0],
      headPitch: lr(0, -0.18, t),
      leftHand: {
        palmPos: [0.066, dbY + 0.074, dbZ],
        elbowPole: [0.22, dbY - 0.3, dbZ - 0.06],
        palmNormal: [-0.86, 0.5, 0],
        fingerDir: [0, 0.42, 0.91],
        grip: 0.68,
      },
      rightHand: {
        palmPos: [-0.066, dbY + 0.074, dbZ],
        elbowPole: [-0.22, dbY - 0.3, dbZ - 0.06],
        palmNormal: [0.86, 0.5, 0],
        fingerDir: [0, 0.42, 0.91],
        grip: 0.68,
      },
      leftLeg: {
        anklePos: [0.2, 0.086, 0.0],
        kneePole: [0.34, 0.52, 0.64],
        footPitch: 0,
        footYaw: 0.22,
      },
      rightLeg: {
        anklePos: [-0.2, 0.086, 0.0],
        kneePole: [-0.34, 0.52, 0.64],
        footPitch: 0,
        footYaw: -0.22,
      },
      prop: { type: "dumbbell_center", pos: [0, dbY, dbZ], axis: [0, 1, 0] },
    };
  },

  split_squat: (t) => {
    const pelvY = lr(0.88, 0.54, t);
    return {
      pelvisPos: [0, pelvY, -0.02],
      pelvisRot: [0.04, 0, 0],
      spineBend: [0.04, 0, 0],
      leftHand: {
        palmPos: [0.28, pelvY - 0.05, 0.05],
        elbowPole: [0.38, pelvY + 0.22, -0.22],
        palmNormal: [-1, 0, 0],
        grip: 0.22,
      },
      rightHand: {
        palmPos: [-0.28, pelvY - 0.05, 0.05],
        elbowPole: [-0.38, pelvY + 0.22, -0.22],
        palmNormal: [1, 0, 0],
        grip: 0.22,
      },
      leftLeg: {
        anklePos: [0.14, 0.086, 0.38],
        kneePole: [0.16, 0.5, 0.68],
        footPitch: 0,
        footYaw: 0.06,
      },
      rightLeg: {
        anklePos: [-0.14, 0.13, -0.46],
        kneePole: [-0.16, lr(0.44, 0.14, t), -0.04],
        footPitch: 0.95,
      },
      prop: { type: "none" },
    };
  },

  // DB RDL: hips hinge cleanly backward while dumbbells glide vertically right in front of thighs/shins with clean knee clearance!
  db_rdl: (t) => ({
    pelvisPos: [0, lr(0.94, 0.8, t), lr(-0.04, -0.28, t)],
    pelvisRot: [lr(0.04, 0.4, t), 0, 0],
    spineBend: [lr(0.04, 0.88, t), 0, 0],
    headPitch: lr(0, -0.5, t),
    leftHand: {
      palmPos: [0.24, lr(0.88, 0.61, t), lr(0.12, 0.19, t)],
      elbowPole: [0.32, lr(1.18, 0.9, t), lr(-0.06, 0.05, t)],
      palmNormal: [0, 0, -1],
      grip: 1,
    },
    rightHand: {
      palmPos: [-0.24, lr(0.88, 0.61, t), lr(0.12, 0.19, t)],
      elbowPole: [-0.32, lr(1.18, 0.9, t), lr(-0.06, 0.05, t)],
      palmNormal: [0, 0, -1],
      grip: 1,
    },
    leftLeg: STAND_L_LEG,
    rightLeg: STAND_R_LEG,
    prop: { type: "dumbbell_pair" },
  }),

  short_barbell_rdl: (t) => {
    const barY = lr(0.88, 0.61, t);
    const barZ = lr(0.12, 0.19, t);
    return {
      pelvisPos: [0, lr(0.94, 0.8, t), lr(-0.04, -0.28, t)],
      pelvisRot: [lr(0.04, 0.4, t), 0, 0],
      spineBend: [lr(0.04, 0.88, t), 0, 0],
      headPitch: lr(0, -0.5, t),
      leftHand: {
        palmPos: [0.25, barY, barZ],
        elbowPole: [0.33, lr(1.18, 0.9, t), lr(-0.06, 0.05, t)],
        palmNormal: [0, 0, -1],
        grip: 1,
      },
      rightHand: {
        palmPos: [-0.25, barY, barZ],
        elbowPole: [-0.33, lr(1.18, 0.9, t), lr(-0.06, 0.05, t)],
        palmNormal: [0, 0, -1],
        grip: 1,
      },
      leftLeg: STAND_L_LEG,
      rightLeg: STAND_R_LEG,
      prop: { type: "short_barbell", pos: [0, barY, barZ], axis: [1, 0, 0] },
    };
  },
};

export const IK_EXERCISES: Record<string, IKEvaluator> = {
  ...IK_EXERCISES_A,
  ...IK_EXERCISES_B,
};

export function evaluateExerciseIK(presetId: string, t01: number): IKPoseSpec {
  const fn = IK_EXERCISES[presetId] ?? IK_EXERCISES.idle_vtaper;
  return fn(t01);
}
