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
