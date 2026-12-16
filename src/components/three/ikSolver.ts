import * as THREE from "three";

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _u = new THREE.Vector3();
const _poleDir = new THREE.Vector3();
const _v = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _end = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _qWorld = new THREE.Quaternion();
const _qParent = new THREE.Quaternion();
const _qTwist = new THREE.Quaternion();

/** Local palm grip center offset inside hand_l / hand_r of athlete.glb */
export function getPalmLocalOffset(side: "l" | "r"): THREE.Vector3 {
  return new THREE.Vector3(side === "l" ? 0.036 : -0.036, 0.112, 0);
}

/**
 * Computes exact world quaternion for hand_l or hand_r given desired world-space
 * finger direction (+Y local) and palm facing normal (+X on left, -X on right).
 */
export function computeHandWorldQuat(
  side: "l" | "r",
  fingerDirWorld: THREE.Vector3,
  palmNormalWorld: THREE.Vector3,
  out = new THREE.Quaternion(),
): THREE.Quaternion {
  const y = fingerDirWorld.clone().normalize();
  // Project palm normal orthogonal to finger direction
  const p = palmNormalWorld.clone().addScaledVector(y, -palmNormalWorld.dot(y));
  if (p.lengthSq() < 1e-6) {
    p.set(side === "l" ? -1 : 1, 0, 0);
    p.addScaledVector(y, -p.dot(y));
  }
  p.normalize();
  // On athlete.glb: hand_l +X = palmNormal; hand_r +X = -palmNormal
  const x = side === "l" ? p : p.clone().negate();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  const xOrtho = new THREE.Vector3().crossVectors(y, z).normalize();
  const m = new THREE.Matrix4().makeBasis(xOrtho, y, z);
  return out.setFromRotationMatrix(m);
}

/**
 * Converts a desired world-space palm grip center into the exact wrist joint world target.
 */
export function palmToWristTarget(
  side: "l" | "r",
  palmWorldPos: THREE.Vector3,
  handWorldQuat: THREE.Quaternion,
): THREE.Vector3 {
  const offsetWorld = getPalmLocalOffset(side).applyQuaternion(handWorldQuat);
  return palmWorldPos.clone().sub(offsetWorld);
}

/**
 * Computes exact analytical 2-bone IK joint positions (mid & clamped end) in world space.
 */
export function computeTwoBonePositions(
  posA: THREE.Vector3,
  targetEnd: THREE.Vector3,
  poleWorldPos: THREE.Vector3,
  len1: number,
  len2: number,
): { mid: THREE.Vector3; end: THREE.Vector3; poleUnit: THREE.Vector3 } {
  const dir = _dir.subVectors(targetEnd, posA);
  const rawDist = dir.length();
  const minD = Math.abs(len1 - len2) + 0.015;
  const maxD = len1 + len2 - 0.004;
  const d = Math.max(minD, Math.min(maxD, rawDist));

  const u = rawDist > 1e-6 ? _u.copy(dir).divideScalar(rawDist) : _u.set(0, -1, 0);

  // Law of cosines for elbow / knee distance along u
  const along = (len1 * len1 + d * d - len2 * len2) / (2 * d);
  const perpSq = Math.max(0, len1 * len1 - along * along);
  const perp = Math.sqrt(perpSq);

  // Orthogonalize pole direction (direction elbow/knee tip should point)
  _poleDir.subVectors(poleWorldPos, posA);
  _v.copy(_poleDir).addScaledVector(u, -_poleDir.dot(u));
  if (_v.lengthSq() < 1e-6) {
    // Fallback perpendicular axis
    _v.set(0, 0, 1).addScaledVector(u, -u.z);
    if (_v.lengthSq() < 1e-6) _v.set(1, 0, 0);
  }
  _v.normalize();

  const mid = posA.clone().addScaledVector(u, along).addScaledVector(_v, perp);
  const end = posA.clone().addScaledVector(u, d);
  return { mid, end, poleUnit: _v.clone() };
}

/**
 * Applies analytical 2-bone IK directly onto bones A (upperarm/thigh) and B (lowerarm/calf)
 * so bone C (hand/foot) lands exactly at targetWorldPos with bend pole aimed at poleWorldPos.
 * Optional forearmTwistRad distributes smooth radius-over-ulna twist onto bone B.
 */
export function solveTwoBoneIK(
  boneA: THREE.Object3D,
  boneB: THREE.Object3D,
  boneC: THREE.Object3D,
  targetWorldPos: THREE.Vector3,
  poleWorldPos: THREE.Vector3,
  forearmTwistRad = 0,
): { midPos: THREE.Vector3; endPos: THREE.Vector3 } {
  boneA.parent?.updateMatrixWorld(true);
  boneA.getWorldPosition(_vA);
  boneB.getWorldPosition(_vB);
  boneC.getWorldPosition(_vC);

  const len1 = _vA.distanceTo(_vB);
  const len2 = _vB.distanceTo(_vC);
  const { mid, end, poleUnit } = computeTwoBonePositions(
    _vA,
    targetWorldPos,
    poleWorldPos,
    len1,
    len2,
  );
  _mid.copy(mid);
  _end.copy(end);

  // Bone A basis: +Y = along bone to mid; +Z = -poleUnit (exact anatomical fold side on all 4 limbs of athlete.glb)
  _yAxis.subVectors(_mid, _vA).normalize();
  _zAxis.copy(poleUnit).negate();
  _zAxis.addScaledVector(_yAxis, -_zAxis.dot(_yAxis));
  if (_zAxis.lengthSq() < 1e-6) _zAxis.set(0, 0, 1);
  _zAxis.normalize();
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();

  _mat.makeBasis(_xAxis, _yAxis, _zAxis);
  _qWorld.setFromRotationMatrix(_mat);

  if (boneA.parent) {
    boneA.parent.getWorldQuaternion(_qParent);
    boneA.quaternion.copy(_qParent.invert().multiply(_qWorld));
  } else {
    boneA.quaternion.copy(_qWorld);
  }
  boneA.updateMatrixWorld(true);

  // Bone B basis: +Y = along bone to end; share hinge axis _xAxis with Bone A (zero unnatural sideways bend!)
  _yAxis.subVectors(_end, _mid).normalize();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();
  const xB = new THREE.Vector3().crossVectors(_yAxis, _zAxis).normalize();
  _mat.makeBasis(xB, _yAxis, _zAxis);
  _qWorld.setFromRotationMatrix(_mat);

  if (Math.abs(forearmTwistRad) > 1e-4) {
    _qTwist.setFromAxisAngle(_yAxis, forearmTwistRad);
    _qWorld.premultiply(_qTwist);
  }

  boneA.getWorldQuaternion(_qParent);
  boneB.quaternion.copy(_qParent.invert().multiply(_qWorld));
  boneB.updateMatrixWorld(true);

  return { midPos: mid, endPos: end };
}

/**
 * Sets a bone's local quaternion to achieve an exact target world quaternion.
 */
export function setBoneWorldQuat(bone: THREE.Object3D, worldQuat: THREE.Quaternion): void {
  if (bone.parent) {
    bone.parent.updateMatrixWorld(true);
    bone.parent.getWorldQuaternion(_qParent);
    bone.quaternion.copy(_qParent.invert().multiply(worldQuat));
  } else {
    bone.quaternion.copy(worldQuat);
  }
  bone.updateMatrixWorld(true);
}

/**
 * Levels foot_l / foot_r flat parallel to floor (or tilted on toes for planks/push-ups)
 * using athlete.glb's exact foot rest orientation.
 */
export function setFootWorldFlat(
  footBone: THREE.Object3D,
  footRestWorldQuat: THREE.Quaternion,
  yawRad = 0,
  pitchRad = 0,
): void {
  const qTarget = new THREE.Quaternion()
    .setFromEuler(new THREE.Euler(pitchRad, yawRad, 0, "YXZ"))
    .multiply(footRestWorldQuat);
  setBoneWorldQuat(footBone, qTarget);
}

export interface ArmChainBoneRecord {
  bone: THREE.Object3D;
  restLocalQuat: THREE.Quaternion;
  restWorldQuat: THREE.Quaternion;
  restWorldQuatInv: THREE.Quaternion;
}

/**
 * Shared 3-bone arm solver with automatic scapulohumeral clavicle elevation/twist sharing,
 * forearm alignment, radius-over-ulna twist distribution, and exact palm world locking.
 */
export function solveArmChain(params: {
  side: "l" | "r";
  clavicle?: ArmChainBoneRecord;
  upperarm: ArmChainBoneRecord;
  lowerarm: ArmChainBoneRecord;
  hand: ArmChainBoneRecord;
  palmTarget: THREE.Vector3;
  polePos: THREE.Vector3;
  desiredPalmNorm: THREE.Vector3;
  fingerDir?: THREE.Vector3;
  baseClavicleLift?: number;
}): { midPos: THREE.Vector3; endPos: THREE.Vector3; qHand: THREE.Quaternion } {
  const {
    side,
    clavicle,
    upperarm,
    lowerarm,
    hand,
    palmTarget,
    polePos,
    desiredPalmNorm,
    fingerDir,
    baseClavicleLift = 0,
  } = params;
  const s = side === "l" ? 1 : -1;
  const pNorm = desiredPalmNorm.clone().normalize();

  if (clavicle) {
    clavicle.bone.quaternion.copy(clavicle.restLocalQuat);
    if (baseClavicleLift) {
      const qLift = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, s * baseClavicleLift));
      const localLift = clavicle.restWorldQuatInv.clone().multiply(qLift).multiply(clavicle.restWorldQuat);
      clavicle.bone.quaternion.multiply(localLift);
    }
    clavicle.bone.updateMatrixWorld(true);
  }

  const shPos = new THREE.Vector3();
  upperarm.bone.getWorldPosition(shPos);

  let fDir = fingerDir ? fingerDir.clone().normalize() : palmTarget.clone().sub(shPos).normalize();
  let qHand = computeHandWorldQuat(side, fDir, pNorm);
  let wristTarget = palmToWristTarget(side, palmTarget, qHand);
  let solved = solveTwoBoneIK(upperarm.bone, lowerarm.bone, hand.bone, wristTarget, polePos, 0);

  if (clavicle) {
    const uaWorldQ = new THREE.Quaternion();
    upperarm.bone.getWorldQuaternion(uaWorldQ);
    const uaWorldY = new THREE.Vector3(0, 1, 0).applyQuaternion(uaWorldQ);
    const elev = Math.max(0, Math.min(1, uaWorldY.y));

    const uaDelta = upperarm.restLocalQuat.clone().invert().multiply(upperarm.bone.quaternion);
    const twQ = new THREE.Quaternion(0, uaDelta.y, 0, uaDelta.w);
    let signedTw = 0;
    if (twQ.lengthSq() > 1e-8) {
      twQ.normalize();
      signedTw = 2 * Math.atan2(twQ.y, twQ.w);
      if (signedTw > Math.PI) signedTw -= 2 * Math.PI;
      if (signedTw < -Math.PI) signedTw += 2 * Math.PI;
    }

    const totalLift = baseClavicleLift + elev * 0.34;
    const clElev = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, s * totalLift));
    const clLocalElev = clavicle.restWorldQuatInv.clone().multiply(clElev).multiply(clavicle.restWorldQuat);
    const clTwist = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), signedTw * 0.42);
    clavicle.bone.quaternion.copy(clavicle.restLocalQuat).multiply(clLocalElev).multiply(clTwist);
    clavicle.bone.updateMatrixWorld(true);

    solved = solveTwoBoneIK(upperarm.bone, lowerarm.bone, hand.bone, wristTarget, polePos, 0);
  }

  if (!fingerDir) {
    // Closed-form virtual-forearm solve (0.0° wrist bend & 0.000mm palm contact without iteration oscillation):
    // In athlete.glb, getPalmLocalOffset(side) = (side*0.036, +0.112, 0). Extending forearm by 0.112m
    // cleanly places wrist along the straight elbow -> grip line while shifting perpendicular palm thickness (0.036m).
    const palmOff = getPalmLocalOffset(side);
    const localForwardLen = palmOff.y;
    const localNormThickness = Math.abs(palmOff.x);
    let gripPoint = palmTarget.clone();
    let solvedMid = solved.midPos.clone();

    upperarm.bone.parent?.updateMatrixWorld(true);
    const curShPos = new THREE.Vector3();
    upperarm.bone.getWorldPosition(curShPos);
    const uaBoneWorld = new THREE.Vector3();
    const laBoneWorld = new THREE.Vector3();
    const hdBoneWorld = new THREE.Vector3();
    upperarm.bone.getWorldPosition(uaBoneWorld);
    lowerarm.bone.getWorldPosition(laBoneWorld);
    hand.bone.getWorldPosition(hdBoneWorld);
    const len1 = uaBoneWorld.distanceTo(laBoneWorld);
    const len2 = laBoneWorld.distanceTo(hdBoneWorld);

    for (let pass = 0; pass < 2; pass++) {
      const virtualSolve = computeTwoBonePositions(
        curShPos,
        gripPoint,
        polePos,
        len1,
        len2 + localForwardLen,
      );
      solvedMid = virtualSolve.mid;
      const straightDir = virtualSolve.end.clone().sub(solvedMid).normalize();
      const pOrtho = pNorm.clone().addScaledVector(straightDir, -pNorm.dot(straightDir));
      if (pOrtho.lengthSq() > 1e-6) pOrtho.normalize();
      gripPoint = palmTarget.clone().addScaledVector(pOrtho, -localNormThickness);
    }

    const finalVirtual = computeTwoBonePositions(
      curShPos,
      gripPoint,
      polePos,
      len1,
      len2 + localForwardLen,
    );
    fDir = finalVirtual.end.clone().sub(finalVirtual.mid).normalize();
    qHand = computeHandWorldQuat(side, fDir, pNorm);
    wristTarget = palmToWristTarget(side, palmTarget, qHand);
    solved = solveTwoBoneIK(upperarm.bone, lowerarm.bone, hand.bone, wristTarget, polePos, 0);
  }

  const forearmDir = solved.endPos.clone().sub(solved.midPos).normalize();
  const laWorldQ = new THREE.Quaternion();
  lowerarm.bone.getWorldQuaternion(laWorldQ);
  const naturalPalm = new THREE.Vector3(s, 0, 0).applyQuaternion(laWorldQ);
  const curProj = naturalPalm.clone().addScaledVector(forearmDir, -naturalPalm.dot(forearmDir));
  const tgtProj = pNorm.clone().addScaledVector(forearmDir, -pNorm.dot(forearmDir));

  if (curProj.lengthSq() > 1e-4 && tgtProj.lengthSq() > 1e-4) {
    curProj.normalize();
    tgtProj.normalize();
    const sinA = new THREE.Vector3().crossVectors(curProj, tgtProj).dot(forearmDir);
    const cosA = curProj.dot(tgtProj);
    const twistAngle = Math.atan2(sinA, cosA);
    const forearmTwist = Math.max(-1.35, Math.min(1.35, twistAngle * 0.55));
    solved = solveTwoBoneIK(upperarm.bone, lowerarm.bone, hand.bone, wristTarget, polePos, forearmTwist);
  }

  if (!fingerDir) {
    fDir = solved.endPos.clone().sub(solved.midPos).normalize();
    qHand = computeHandWorldQuat(side, fDir, pNorm);
  }

  setBoneWorldQuat(hand.bone, qHand);
  return { midPos: solved.midPos, endPos: solved.endPos, qHand };
}

/** Measures axial twist (degrees) around the bone's local +Y axis relative to rest pose. */
export function measureLocalTwistDeg(
  curLocal: THREE.Quaternion,
  restLocal: THREE.Quaternion,
): number {
  const dq = restLocal.clone().invert().multiply(curLocal);
  const tw = new THREE.Quaternion(0, dq.y, 0, dq.w);
  if (tw.lengthSq() < 1e-8) return 180;
  tw.normalize();
  return (2 * Math.acos(Math.min(1, Math.abs(tw.w))) * 180) / Math.PI;
}

/** Measures wrist deviation angle (degrees) relative to aligned forearm axis (+Y). */
export function measureWristBendDeg(handLocalQuat: THREE.Quaternion): number {
  const handLocalY = new THREE.Vector3(0, 1, 0).applyQuaternion(handLocalQuat);
  return (Math.acos(Math.max(-1, Math.min(1, handLocalY.y))) * 180) / Math.PI;
}
