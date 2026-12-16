import * as THREE from "three";
import type { MuscleGroup } from "@/types/domain";

export const MUSCLE_ORDER: MuscleGroup[] = [
  "deltoid_ant",
  "deltoid_lat",
  "deltoid_post",
  "biceps",
  "brachialis",
  "triceps",
  "lats",
  "upper_back",
  "chest",
  "quads",
  "hamstrings",
  "glutes",
  "core",
];

// Calibrated to exact Sphere.005_Retopology.004 bind-pose vertex coordinates (Y-up, T-pose, mirrored by abs(x))
const MUSCLE_ZONES: { center: [number, number, number]; radius: [number, number, number] }[] = [
  { center: [0.205, 1.465, 0.032], radius: [0.068, 0.068, 0.06] }, // 0 deltoid_ant
  { center: [0.245, 1.475, -0.045], radius: [0.078, 0.068, 0.064] }, // 1 deltoid_lat
  { center: [0.205, 1.465, -0.105], radius: [0.068, 0.068, 0.06] }, // 2 deltoid_post
  { center: [0.36, 1.485, -0.015], radius: [0.098, 0.052, 0.052] }, // 3 biceps
  { center: [0.53, 1.46, -0.045], radius: [0.098, 0.052, 0.052] }, // 4 brachialis / forearm
  { center: [0.36, 1.42, -0.095], radius: [0.098, 0.052, 0.052] }, // 5 triceps
  { center: [0.145, 1.24, -0.075], radius: [0.09, 0.13, 0.08] }, // 6 lats
  { center: [0.075, 1.45, -0.10], radius: [0.12, 0.10, 0.072] }, // 7 upper_back
  { center: [0.095, 1.375, 0.06], radius: [0.102, 0.078, 0.075] }, // 8 chest
  { center: [0.115, 0.72, 0.03], radius: [0.082, 0.18, 0.078] }, // 9 quads
  { center: [0.115, 0.72, -0.095], radius: [0.078, 0.17, 0.072] }, // 10 hamstrings
  { center: [0.095, 0.96, -0.105], radius: [0.095, 0.10, 0.078] }, // 11 glutes
  { center: [0.05, 1.13, 0.065], radius: [0.09, 0.13, 0.062] }, // 12 core
];

export interface MuscleShaderUniforms {
  uPrimaryWeights: { value: Float32Array };
  uSecondaryWeights: { value: Float32Array };
  uPulse: { value: number };
}

export function createSculptedAnatomyMaterial(): {
  material: THREE.MeshStandardMaterial;
  uniforms: MuscleShaderUniforms;
} {
  const uniforms: MuscleShaderUniforms = {
    uPrimaryWeights: { value: new Float32Array(13) },
    uSecondaryWeights: { value: new Float32Array(13) },
    uPulse: { value: 0.75 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: 0x5c5e66,
    roughness: 0.42,
    metalness: 0.14,
    envMapIntensity: 1.05,
  });

  const centersGLSL = MUSCLE_ZONES.map(
    (z) => `vec3(${z.center[0].toFixed(3)}, ${z.center[1].toFixed(3)}, ${z.center[2].toFixed(3)})`,
  ).join(", ");
  const radiiGLSL = MUSCLE_ZONES.map(
    (z) => `vec3(${z.radius[0].toFixed(3)}, ${z.radius[1].toFixed(3)}, ${z.radius[2].toFixed(3)})`,
  ).join(", ");

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPrimaryWeights = uniforms.uPrimaryWeights;
    shader.uniforms.uSecondaryWeights = uniforms.uSecondaryWeights;
    shader.uniforms.uPulse = uniforms.uPulse;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vBindPos;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vBindPos = position;
        // Natural masculine athletic torso: widen pinched comic waist & fill 6.5 cm concave lumbar back scoop
        float waistBand = exp(-pow((position.y - 1.16) / 0.135, 2.0)) * smoothstep(0.24, 0.04, abs(position.x));
        float lowerHipTrim = exp(-pow((position.y - 0.945) / 0.085, 2.0)) * smoothstep(0.08, 0.19, abs(position.x));
        float backHollow = exp(-pow((position.y - 1.155) / 0.105, 2.0)) * smoothstep(0.22, 0.02, abs(position.x)) * smoothstep(0.01, -0.055, position.z);
        transformed.x += sign(position.x) * waistBand * 0.036;
        transformed.x *= 1.0 - lowerHipTrim * 0.065;
        transformed.z -= backHollow * 0.058;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vBindPos;
        uniform float uPrimaryWeights[13];
        uniform float uSecondaryWeights[13];
        uniform float uPulse;

        float computeShortsMask(vec3 p) {
          float topEdge = smoothstep(1.024, 1.015, p.y);
          float botEdge = smoothstep(0.764, 0.773, p.y);
          float hipWidth = smoothstep(0.245, 0.195, abs(p.x));
          return topEdge * botEdge * hipWidth;
        }

        float computeAnatomicalAO(vec3 p) {
          float ax = abs(p.x);
          float ao = 1.0;
          // Sternum & abdominal linea alba subtle depth
          float frontMask = smoothstep(-0.01, 0.05, p.z);
          float linea = exp(-pow(ax / 0.016, 2.0)) * smoothstep(1.04, 1.12, p.y) * smoothstep(1.42, 1.33, p.y) * frontMask;
          // Pec inferior curve
          float pecLine = exp(-pow((p.y - (1.305 + ax * 0.14)) / 0.015, 2.0)) * smoothstep(0.015, 0.04, ax) * smoothstep(0.18, 0.13, ax) * frontMask;
          // Oblique / V-taper lateral contour
          float oblique = exp(-pow((ax - 0.088) / 0.016, 2.0)) * smoothstep(1.03, 1.09, p.y) * smoothstep(1.29, 1.22, p.y) * frontMask;
          // Subtle ab transverse bands
          float ab1 = exp(-pow((p.y - 1.225) / 0.011, 2.0)) * smoothstep(0.085, 0.04, ax) * frontMask;
          float ab2 = exp(-pow((p.y - 1.145) / 0.011, 2.0)) * smoothstep(0.082, 0.04, ax) * frontMask;
          // Deltoid-chest separation groove
          float deltGroove = exp(-pow((ax - 0.178) / 0.014, 2.0)) * smoothstep(1.34, 1.40, p.y) * smoothstep(1.52, 1.46, p.y) * frontMask;
          // Posterior upper-thoracic spine groove only (keep lumbar clean & un-hollowed)
          float backMask = smoothstep(0.0, -0.05, p.z);
          float spineGroove = exp(-pow(ax / 0.018, 2.0)) * smoothstep(1.22, 1.32, p.y) * smoothstep(1.54, 1.42, p.y) * backMask;
          ao -= (linea * 0.14 + pecLine * 0.18 + oblique * 0.14 + (ab1 + ab2) * 0.09 + deltGroove * 0.16 + spineGroove * 0.12);
          return clamp(ao, 0.72, 1.0);
        }

        vec2 computeMuscleWeights(vec3 bp) {
          vec3 tmpC[13] = vec3[13](${centersGLSL});
          vec3 tmpR[13] = vec3[13](${radiiGLSL});
          float pGlow = 0.0;
          float sGlow = 0.0;
          for (int i = 0; i < 13; i++) {
            vec3 d = (bp - tmpC[i]) / tmpR[i];
            float g = exp(-dot(d, d) * 0.85);
            pGlow = max(pGlow, g * uPrimaryWeights[i]);
            sGlow = max(sGlow, g * uSecondaryWeights[i]);
          }
          return vec2(pGlow, sGlow);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float inShorts = computeShortsMask(vBindPos);
        float skinMask = 1.0 - inShorts;
        vec3 bpCol = vec3(abs(vBindPos.x), vBindPos.y, vBindPos.z);
        vec2 mWCol = computeMuscleWeights(bpCol);
        float pActive = smoothstep(0.15, 0.95, mWCol.x) * skinMask;
        float sActive = smoothstep(0.18, 0.95, mWCol.y) * skinMask;
        // Enhanced sculptural anatomical depth (pectorals, abs, obliques, deltoid groove, spine)
        float ao = computeAnatomicalAO(vBindPos);
        diffuseColor.rgb *= mix(1.0, ao, 1.15);
        // Ultra-organic tonal sheen on active muscles (ZERO white patches or sharp stickers)
        diffuseColor.rgb *= 1.0 + pActive * 0.22 + sActive * 0.08;
        // Tailored jet-black compression shorts with subtle elastic waistband seam
        float waistband = smoothstep(1.022, 1.016, vBindPos.y) * smoothstep(0.985, 0.992, vBindPos.y) * inShorts;
        vec3 shortsColor = mix(vec3(0.006, 0.006, 0.008), vec3(0.018, 0.018, 0.022), waistband);
        diffuseColor.rgb = mix(diffuseColor.rgb, shortsColor, inShorts);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        float inShortsR = computeShortsMask(vBindPos);
        vec2 mWR = computeMuscleWeights(vec3(abs(vBindPos.x), vBindPos.y, vBindPos.z));
        float pActR = smoothstep(0.15, 0.95, mWR.x) * (1.0 - inShortsR);
        // Subtle studio specular polish on engaged muscles; matte fabric on jet-black shorts
        roughnessFactor = mix(roughnessFactor, 0.22, pActR * 0.72);
        roughnessFactor = mix(roughnessFactor, 0.94, inShortsR);`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        float inShortsM = computeShortsMask(vBindPos);
        vec2 mWM = computeMuscleWeights(vec3(abs(vBindPos.x), vBindPos.y, vBindPos.z));
        float pActM = smoothstep(0.15, 0.95, mWM.x) * (1.0 - inShortsM);
        metalnessFactor = mix(metalnessFactor, 0.42, pActM * 0.65);
        metalnessFactor = mix(metalnessFactor, 0.0, inShortsM);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float inShortsE = computeShortsMask(vBindPos);
        float skinMaskE = 1.0 - inShortsE;
        vec3 bpEm = vec3(abs(vBindPos.x), vBindPos.y, vBindPos.z);
        vec2 mWEm = computeMuscleWeights(bpEm);
        float pGlow = smoothstep(0.22, 0.95, mWEm.x) * skinMaskE;
        float fresnel = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.7);
        // Pure sculptural rim illumination — stronger along silhouette edge of engaged muscles
        vec3 baseRim = vec3(0.14) * fresnel * skinMaskE;
        vec3 activeRim = vec3(0.88, 0.90, 0.95) * pGlow * (0.03 + 0.035 * uPulse + fresnel * (0.28 + 0.14 * uPulse));
        totalEmissiveRadiance += baseRim + activeRim;`,
      );
  };

  material.customProgramCacheKey = () => "batman-sculpted-anatomy-v8-flatback";
  return { material, uniforms };
}

export function updateMuscleUniforms(
  uniforms: MuscleShaderUniforms,
  primary: MuscleGroup[],
  secondary: MuscleGroup[],
  pulse01: number,
): void {
  const pSet = new Set(primary);
  const sSet = new Set(secondary);
  for (let i = 0; i < MUSCLE_ORDER.length; i++) {
    const m = MUSCLE_ORDER[i];
    uniforms.uPrimaryWeights.value[i] = pSet.has(m) ? 1 : 0;
    uniforms.uSecondaryWeights.value[i] = !pSet.has(m) && sSet.has(m) ? 1 : 0;
  }
  uniforms.uPulse.value = Math.max(0, Math.min(1, pulse01));
}
