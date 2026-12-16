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
  { center: [0.20, 1.465, 0.035], radius: [0.075, 0.075, 0.065] }, // 0 deltoid_ant
  { center: [0.245, 1.475, -0.045], radius: [0.085, 0.075, 0.07] }, // 1 deltoid_lat
  { center: [0.20, 1.465, -0.11], radius: [0.075, 0.075, 0.065] }, // 2 deltoid_post
  { center: [0.36, 1.485, -0.015], radius: [0.105, 0.055, 0.055] }, // 3 biceps
  { center: [0.53, 1.46, -0.045], radius: [0.105, 0.055, 0.055] }, // 4 brachialis / forearm
  { center: [0.36, 1.42, -0.095], radius: [0.105, 0.055, 0.055] }, // 5 triceps
  { center: [0.145, 1.24, -0.075], radius: [0.095, 0.135, 0.085] }, // 6 lats
  { center: [0.075, 1.45, -0.10], radius: [0.125, 0.105, 0.075] }, // 7 upper_back
  { center: [0.095, 1.375, 0.06], radius: [0.11, 0.085, 0.08] }, // 8 chest
  { center: [0.115, 0.72, 0.03], radius: [0.085, 0.185, 0.08] }, // 9 quads
  { center: [0.115, 0.72, -0.095], radius: [0.08, 0.175, 0.075] }, // 10 hamstrings
  { center: [0.095, 0.96, -0.105], radius: [0.10, 0.105, 0.08] }, // 11 glutes
  { center: [0.05, 1.13, 0.065], radius: [0.095, 0.135, 0.065] }, // 12 core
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
    color: 0x6a6b72,
    roughness: 0.46,
    metalness: 0.1,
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
        vBindPos = position;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vBindPos;
        uniform float uPrimaryWeights[13];
        uniform float uSecondaryWeights[13];
        uniform float uPulse;
        vec2 computeMuscleWeights(vec3 bp) {
          vec3 tmpC[13] = vec3[13](${centersGLSL});
          vec3 tmpR[13] = vec3[13](${radiiGLSL});
          float pGlow = 0.0;
          float sGlow = 0.0;
          for (int i = 0; i < 13; i++) {
            vec3 d = (bp - tmpC[i]) / tmpR[i];
            float g = exp(-dot(d, d) * 1.15);
            pGlow = max(pGlow, g * uPrimaryWeights[i]);
            sGlow = max(sGlow, g * uSecondaryWeights[i]);
          }
          return vec2(pGlow, sGlow);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // Matte athletic charcoal shorts (Ref #1 aesthetic, smooth tailored fade)
        float shortsTop = smoothstep(1.035, 0.992, vBindPos.y);
        float shortsBot = smoothstep(0.745, 0.798, vBindPos.y);
        float inShorts = shortsTop * shortsBot * smoothstep(0.245, 0.195, abs(vBindPos.x));
        vec2 mWCol = computeMuscleWeights(vec3(abs(vBindPos.x), vBindPos.y, vBindPos.z));
        float pAlbedo = smoothstep(0.18, 0.85, mWCol.x);
        float sAlbedo = smoothstep(0.20, 0.85, mWCol.y);
        // Sculpted pearl-silver albedo boost preserves full 3D lighting & muscle relief
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.86, 0.89), clamp(pAlbedo * 0.74 + sAlbedo * 0.28, 0.0, 0.82));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.055, 0.062), inShorts * 0.94);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        vec2 mWEm = computeMuscleWeights(vec3(abs(vBindPos.x), vBindPos.y, vBindPos.z));
        float pGlow = mWEm.x;
        float sGlow = mWEm.y;
        // Soft anatomical contour rim + subtle glow (preserves 3D shadows & curvature)
        float contour = smoothstep(0.22, 0.36, pGlow) * (1.0 - smoothstep(0.42, 0.64, pGlow));
        float coreFill = smoothstep(0.24, 0.88, pGlow);
        float fresnel = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.5);
        vec3 rimGlow = vec3(0.24) * fresnel;
        vec3 muscleGlow = vec3(1.0) * (coreFill * (0.07 + 0.09 * uPulse) + contour * (0.20 + 0.12 * uPulse) + sGlow * 0.05);
        totalEmissiveRadiance += rimGlow + muscleGlow;`,
      );
  };

  material.customProgramCacheKey = () => "batman-sculpted-anatomy-v4";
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
