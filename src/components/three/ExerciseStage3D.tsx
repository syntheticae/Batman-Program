import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { MuscleGroup } from "@/types/domain";
import { AnatomyRig, type RigPropType } from "./AnatomyRig";
import { applyPoseFrame } from "./poseSequences";
import { POSE_SEQUENCES } from "./posePresetsExtra";

interface ExerciseStage3DProps {
  posePresetId: string;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  height?: number;
  compact?: boolean;
  propOverride?: RigPropType;
  label?: string;
}

const MUSCLE_LABEL_ID: Record<MuscleGroup, string> = {
  deltoid_ant: "Delt Depan",
  deltoid_lat: "Delt Samping",
  deltoid_post: "Delt Belakang",
  biceps: "Bisep",
  brachialis: "Brachialis",
  triceps: "Trisep",
  lats: "Lat (Sayap)",
  upper_back: "Punggung Atas",
  chest: "Dada",
  quads: "Paha Depan",
  hamstrings: "Paha Belakang",
  glutes: "Bokong",
  core: "Core",
};

export function ExerciseStage3D({
  posePresetId,
  primaryMuscles,
  secondaryMuscles,
  height = 240,
  compact = false,
  propOverride,
  label,
}: ExerciseStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const seq = useMemo(
    () => POSE_SEQUENCES[posePresetId] ?? POSE_SEQUENCES.idle_vtaper,
    [posePresetId],
  );
  const effectiveSeq = useMemo(
    () => (propOverride ? { ...seq, prop: propOverride } : seq),
    [seq, propOverride],
  );

  const [reducedMotion, setReducedMotion] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [slowMo, setSlowMo] = useState(false);
  const [staticPhase, setStaticPhase] = useState<0 | 1>(1);
  const [phaseLabel, setPhaseLabel] = useState("Kontraksi");
  const [webglFallback, setWebglFallback] = useState(false);

  const stateRef = useRef({
    playing: true,
    slowMo: false,
    reducedMotion: false,
    staticPhase: 1 as 0 | 1,
    azimuth: effectiveSeq.defaultAzimuth,
    polar: effectiveSeq.defaultPolar,
  });

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => {
      const rm = Boolean(mq?.matches);
      setReducedMotion(rm);
      stateRef.current.reducedMotion = rm;
      if (rm) setPlaying(false);
    };
    update();
    mq?.addEventListener?.("change", update);
    return () => mq?.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    stateRef.current.playing = playing;
    stateRef.current.slowMo = slowMo;
    stateRef.current.staticPhase = staticPhase;
  }, [playing, slowMo, staticPhase]);

  useEffect(() => {
    stateRef.current.azimuth = effectiveSeq.defaultAzimuth;
    stateRef.current.polar = effectiveSeq.defaultPolar;
  }, [effectiveSeq]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      setWebglFallback(true);
      return;
    }

    const scene = new THREE.Scene();
    const w = Math.max(el.clientWidth, 280);
    const h = height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 20);

    // Monochrome 3-point studio lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(2.4, 3.8, 3.2);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xe5e5ea, 1.9);
    rimLight.position.set(-2.8, 2.2, -2.5);
    scene.add(rimLight);

    const rig = new AnatomyRig();
    const rings = rig.createFloorRings();
    scene.add(rings);
    scene.add(rig.joints.root);

    let rafId = 0;
    let simTime = 0;
    let lastTs = performance.now();
    let lastPhaseText = "";

    const renderFrame = (ts: number) => {
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;

      const s = stateRef.current;
      let t01: number = s.staticPhase;
      let labelText = s.staticPhase ? "Puncak" : "Awal";

      if (!s.reducedMotion) {
        if (s.playing) {
          simTime += dt * (s.slowMo ? 0.5 : 1);
        }
        const cycle = effectiveSeq.cycleSec;
        const p = (simTime % cycle) / cycle;
        if (effectiveSeq.circleMode) {
          t01 = p;
          labelText = "Putaran";
        } else if (p < 0.35) {
          const u = p / 0.35;
          t01 = 0.5 - 0.5 * Math.cos(Math.PI * u);
          labelText = "Angkat";
        } else if (p < 0.5) {
          t01 = 1;
          labelText = "Tahan";
        } else {
          const u = (p - 0.5) / 0.5;
          t01 = 0.5 + 0.5 * Math.cos(Math.PI * u);
          labelText = "Turun terkendali";
        }
      }

      if (labelText !== lastPhaseText) {
        lastPhaseText = labelText;
        setPhaseLabel(labelText);
      }

      applyPoseFrame(rig, effectiveSeq, t01);
      rig.setHighlightedMuscles(
        primaryMuscles,
        secondaryMuscles,
        effectiveSeq.circleMode ? 0.7 : t01,
      );

      const dist = effectiveSeq.camDist ?? (compact ? 3.05 : 3.25);
      camera.position.set(
        dist * Math.sin(s.polar) * Math.sin(s.azimuth),
        effectiveSeq.targetY + dist * Math.cos(s.polar),
        dist * Math.sin(s.polar) * Math.cos(s.azimuth),
      );
      camera.lookAt(0, effectiveSeq.targetY, 0);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    const onResize = () => {
      if (!el) return;
      const nw = Math.max(el.clientWidth, 280);
      camera.aspect = nw / h;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      rig.dispose();
      renderer.dispose();
    };
  }, [effectiveSeq, primaryMuscles, secondaryMuscles, height, compact]);

  // Pointer drag orbit
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  return (
    <div className="liquid-glass relative overflow-hidden rounded-[24px]">
      {webglFallback ? (
        <div
          style={{ height }}
          className="flex flex-col items-center justify-center gap-2 px-6 text-center text-xs text-white/60"
        >
          <span className="font-serif-hero text-xl text-white">Pratinjau 3D</span>
          <span>Otot target: {primaryMuscles.map((m) => MUSCLE_LABEL_ID[m]).join(", ")}</span>
        </div>
      ) : (
        <div
          ref={containerRef}
          style={{ height }}
          className="w-full cursor-grab touch-pan-y active:cursor-grabbing"
          onPointerDown={(e) => {
            dragRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            dragRef.current = { x: e.clientX, y: e.clientY };
            stateRef.current.azimuth -= dx * 0.01;
            stateRef.current.polar = Math.max(0.55, Math.min(2.1, stateRef.current.polar - dy * 0.008));
          }}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
        />
      )}

      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
        <div className="liquid-glass-subtle shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[10.5px] font-medium text-white/85">
          {compact && label ? label : `${label ? `${label} · ` : ""}${phaseLabel}`}
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {primaryMuscles.slice(0, 2).map((m) => (
            <span
              key={m}
              className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-black"
            >
              {MUSCLE_LABEL_ID[m]}
            </span>
          ))}
        </div>
      </div>

      {!compact && (
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
          {reducedMotion ? (
            <div className="flex gap-1.5">
              {([0, 1] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setStaticPhase(p)}
                  className={`rounded-full border px-3 py-1 text-[11px] ${
                    staticPhase === p
                      ? "border-white bg-white text-black font-semibold"
                      : "border-white/20 bg-black/50 text-white/80"
                  }`}
                >
                  {p === 0 ? "Pose Awal" : "Pose Puncak"}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex gap-1.5">
              <button
                type="button"
                aria-label={playing ? "Jeda animasi" : "Putar animasi"}
                onClick={() => setPlaying((v) => !v)}
                className="liquid-glass-subtle flex h-8 w-8 items-center justify-center rounded-full text-white"
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
              </button>
              <button
                type="button"
                onClick={() => setSlowMo((v) => !v)}
                className={`rounded-full border px-2.5 py-1 text-[11px] tabular-nums ${
                  slowMo
                    ? "border-white bg-white text-black font-semibold"
                    : "border-white/20 bg-black/40 text-white/80"
                }`}
              >
                0,5×
              </button>
            </div>
          )}

          <button
            type="button"
            aria-label="Reset kamera"
            onClick={() => {
              stateRef.current.azimuth = effectiveSeq.defaultAzimuth;
              stateRef.current.polar = effectiveSeq.defaultPolar;
            }}
            className="liquid-glass-subtle flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] text-white/75"
          >
            <RotateCcw size={12} />
            <span>Putar ulang</span>
          </button>
        </div>
      )}
    </div>
  );
}
