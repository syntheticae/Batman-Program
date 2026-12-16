import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Pause, Play } from "lucide-react";
import type { MuscleGroup } from "@/types/domain";
import { AnatomyRig, type RigPropType } from "./AnatomyRig";
import { SculptedAthleteRig } from "./SculptedAthleteRig";
import { applyPoseFrame } from "./poseSequences";
import { POSE_SEQUENCES } from "./posePresetsExtra";

interface ExerciseStage3DProps {
  posePresetId: string;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  height?: number;
  compact?: boolean;
  propOverride?: RigPropType;
  tempoText?: string;
}

export function ExerciseStage3D({
  posePresetId,
  primaryMuscles,
  secondaryMuscles,
  height = 320,
  compact = false,
  propOverride,
  tempoText,
}: ExerciseStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tempoPhaseRef = useRef<HTMLSpanElement | null>(null);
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
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const scene = new THREE.Scene();

    // Procedural offline monochrome studio softbox environment (adds gallery-grade specular relief)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x050507);
    const addPanel = (
      pos: [number, number, number],
      look: [number, number, number],
      size: [number, number],
      color: number,
    ) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(size[0], size[1]),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.lookAt(look[0], look[1], look[2]);
      envScene.add(m);
    };
    addPanel([0, 6, 2], [0, 1, 0], [5, 3], 0xffffff);
    addPanel([-5, 3, -1], [0, 1.2, 0], [3, 5], 0xd8dce6);
    addPanel([5, 2.4, 2.5], [0, 1.1, 0], [3, 4], 0xa8acb6);
    addPanel([0, 2.5, -5.5], [0, 1.2, 0], [6, 3.5], 0xc4c8d2);
    const envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    envScene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    });
    pmrem.dispose();

    const w = Math.max(el.clientWidth, 320);
    const h = height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 20);

    // Sculptural 3-point monochrome studio lighting
    scene.add(new THREE.HemisphereLight(0xeef0f6, 0x060608, 0.42));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
    keyLight.position.set(2.2, 4.0, 2.8);
    scene.add(keyLight);
    const rimLeft = new THREE.DirectionalLight(0xe4e8f2, 2.4);
    rimLeft.position.set(-3.2, 2.6, -2.5);
    scene.add(rimLeft);
    const rimRight = new THREE.DirectionalLight(0xd2d6e0, 1.45);
    rimRight.position.set(3.2, 1.8, -2.4);
    scene.add(rimRight);

    let activeSculpted: SculptedAthleteRig | null = null;
    let fallbackRig: AnatomyRig | null = null;
    let disposed = false;

    SculptedAthleteRig.create()
      .then((rig) => {
        if (disposed) {
          rig.dispose();
          return;
        }
        activeSculpted = rig;
        scene.add(rig.createFloorStage());
        scene.add(rig.root);
      })
      .catch(() => {
        if (disposed) return;
        fallbackRig = new AnatomyRig();
        scene.add(fallbackRig.createFloorRings());
        scene.add(fallbackRig.joints.root);
      });

    let rafId = 0;
    let simTime = 0;
    let lastTs = performance.now();

    const renderFrame = (ts: number) => {
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;
      const s = stateRef.current;
      let t01: number = s.staticPhase;

      if (!s.reducedMotion) {
        if (s.playing) simTime += dt * (s.slowMo ? 0.5 : 1);
        const p = (simTime % effectiveSeq.cycleSec) / effectiveSeq.cycleSec;
        if (effectiveSeq.circleMode) {
          t01 = p;
        } else if (p < 0.35) {
          t01 = 0.5 - 0.5 * Math.cos(Math.PI * (p / 0.35));
        } else if (p < 0.5) {
          t01 = 1;
        } else {
          t01 = 0.5 + 0.5 * Math.cos(Math.PI * ((p - 0.5) / 0.5));
        }

        if (tempoPhaseRef.current) {
          const nextLabel = effectiveSeq.circleMode
            ? "Putar stabil"
            : p < 0.35
              ? "Angkat"
              : p < 0.5
                ? "Tahan"
                : "Turun pelan";
          if (tempoPhaseRef.current.textContent !== nextLabel) {
            tempoPhaseRef.current.textContent = nextLabel;
          }
        }
      }

      const pulse = effectiveSeq.circleMode ? 0.72 : t01;
      if (activeSculpted) {
        activeSculpted.applyIKPose(posePresetId, t01, propOverride);
        activeSculpted.setHighlightedMuscles(primaryMuscles, secondaryMuscles, pulse);
      } else if (fallbackRig) {
        applyPoseFrame(fallbackRig, effectiveSeq, t01);
        fallbackRig.setHighlightedMuscles(primaryMuscles, secondaryMuscles, pulse);
      }

      const dist = effectiveSeq.camDist ?? (compact ? 3.2 : 3.35);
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
      const nw = Math.max(el.clientWidth, 320);
      camera.aspect = nw / h;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      activeSculpted?.dispose();
      fallbackRig?.dispose();
      envRT.dispose();
      renderer.dispose();
    };
  }, [effectiveSeq, primaryMuscles, secondaryMuscles, height, compact]);

  const dragRef = useRef<{ x: number; y: number } | null>(null);

  return (
    <div className="relative -mx-5 overflow-hidden bg-[radial-gradient(65%_55%_at_50%_46%,rgba(255,255,255,0.08),transparent_72%)]">
      {webglFallback ? (
        <div
          style={{ height }}
          className="flex items-center justify-center text-xs text-white/45"
        >
          Pratinjau 3D tidak tersedia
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

      {/* Seamless dark gradient fade into #000000 canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-black to-transparent"
      />

      {!compact && tempoText && !reducedMotion && (
        <div className="pill-machined pointer-events-none absolute bottom-3 left-5 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs tabular-nums">
          <span ref={tempoPhaseRef} className="font-semibold text-white">
            Angkat
          </span>
          <span className="text-white/55">· {tempoText}</span>
        </div>
      )}

      {!compact && (
        <div className="absolute bottom-3 right-5 flex items-center gap-2">
          {reducedMotion ? (
            ([0, 1] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setStaticPhase(p)}
                className={`hit-44 rounded-full px-3 py-1.5 text-xs ${
                  staticPhase === p
                    ? "bg-white font-semibold text-black"
                    : "bg-white/10 text-white/80"
                }`}
              >
                {p === 0 ? "Awal" : "Puncak"}
              </button>
            ))
          ) : (
            <>
              <button
                type="button"
                aria-label={playing ? "Jeda animasi" : "Putar animasi"}
                onClick={() => setPlaying((v) => !v)}
                className="glass-circle hit-44 h-9 w-9 text-white/85"
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
              </button>
              <button
                type="button"
                onClick={() => setSlowMo((v) => !v)}
                className={`hit-44 h-9 rounded-full px-3 text-xs tabular-nums transition ${
                  slowMo
                    ? "bg-white font-semibold text-black"
                    : "bg-white/12 text-white/80 backdrop-blur-md"
                }`}
              >
                0,5×
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
