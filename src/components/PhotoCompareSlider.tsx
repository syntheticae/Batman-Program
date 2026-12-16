import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Eye, EyeOff, Grid, RefreshCw, Timer, X } from "lucide-react";
import type { PhotoPose, ProgressPhoto } from "@/types/domain";
import { playToneChime, triggerHaptic } from "@/lib/platform";

const POSE_LABEL: Record<PhotoPose, string> = {
  depan: "Depan",
  samping: "Samping",
  belakang: "Belakang",
};

export function PhotoCompareSlider({
  before,
  after,
}: {
  before: ProgressPhoto;
  after: ProgressPhoto;
}) {
  const [pos, setPos] = useState(50);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-white/55">
        <span>Perbandingan · {before.date}</span>
        <span>{after.date}</span>
      </div>
      <div className="relative h-72 w-full overflow-hidden rounded-2xl bg-black">
        <img
          src={after.dataUrl}
          alt={`Sesudah ${after.date}`}
          className="h-full w-full object-cover"
        />
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        >
          <img
            src={before.dataUrl}
            alt={`Sebelum ${before.date}`}
            className="h-full w-full object-cover"
          />
        </div>
        <div
          className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow"
          style={{ left: `${pos}%` }}
        />
      </div>
      <input
        type="range"
        min={5}
        max={95}
        value={pos}
        aria-label="Geser perbandingan foto"
        onChange={(e) => setPos(Number(e.target.value))}
        className="w-full accent-white"
      />
    </div>
  );
}

export function SelfieOverlayCameraModal({
  open,
  pose = "depan",
  ghostUrl,
  ghostDate,
  onCapture,
  onClose,
}: {
  open: boolean;
  pose?: PhotoPose;
  ghostUrl?: string;
  ghostDate?: string;
  onCapture: (dataUrl: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [showGhost, setShowGhost] = useState(true);
  const [showGuide, setShowGuide] = useState(true);
  const [ghostOpacity, setGhostOpacity] = useState(0.32);
  const [timerSec, setTimerSec] = useState<3 | 10>(10);
  const [countdown, setCountdown] = useState<number>(0);
  const [camError, setCamError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    setCamError(false);
    navigator.mediaDevices
      ?.getUserMedia({
        video: { facingMode, width: { ideal: 1080 }, height: { ideal: 1440 } },
        audio: false,
      })
      .then((s) => {
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => setCamError(true));

    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, facingMode]);

  const snapNow = useCallback(() => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1080 / v.videoWidth);
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    void triggerHaptic("success");
    playToneChime(880, 160);
    onCapture(canvas.toDataURL("image/jpeg", 0.86));
    onClose();
  }, [facingMode, onCapture, onClose]);

  useEffect(() => {
    if (countdown <= 0) return;
    const id = setTimeout(() => {
      if (countdown === 1) {
        setCountdown(0);
        snapNow();
      } else {
        playToneChime(520, 70);
        setCountdown((c) => c - 1);
      }
    }, 1000);
    return () => clearTimeout(id);
  }, [countdown, snapNow]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col justify-between bg-black p-4 pb-[calc(env(safe-area-inset-bottom,0px)+18px)]">
      <div className="flex items-center justify-between gap-2 pt-[env(safe-area-inset-top,0px)]">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-white">
            Pose {POSE_LABEL[pose]}
          </div>
          <div className="truncate text-xs text-white/55">
            {ghostUrl
              ? `Bayangan ${ghostDate ?? "foto terakhir"} · samakan posisi bahu`
              : "Sejajarkan bahu & pinggang di garis bantu"}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-label="Balik kamera depan/belakang"
            onClick={() => setFacingMode((m) => (m === "user" ? "environment" : "user"))}
            className="glass-circle hit-44 h-10 w-10 text-white/85"
          >
            <RefreshCw size={16} />
          </button>
          <button
            type="button"
            aria-label="Tutup kamera"
            onClick={onClose}
            className="glass-circle hit-44 h-10 w-10 text-white"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="relative my-3 flex-1 overflow-hidden rounded-[26px] bg-neutral-950">
        {camError ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-xs leading-relaxed text-white/60">
            Izin kamera tidak tersedia di browser ini. Gunakan tombol Galeri untuk unggah foto progres.
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-cover ${facingMode === "user" ? "scale-x-[-1]" : ""}`}
          />
        )}

        {/* Ghost overlay of previous photo */}
        {ghostUrl && showGhost && (
          <img
            src={ghostUrl}
            alt="Bayangan foto sebelumnya"
            style={{ opacity: ghostOpacity }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        )}

        {/* Minimalist monochrome V-taper alignment guide (center spine, shoulder & waist ticks) */}
        {showGuide && (
          <svg
            aria-hidden="true"
            viewBox="0 0 100 140"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <line
              x1="50"
              y1="10"
              x2="50"
              y2="130"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.35"
              strokeDasharray="2 2.5"
            />
            <line
              x1="20"
              y1="38"
              x2="80"
              y2="38"
              stroke="rgba(255,255,255,0.34)"
              strokeWidth="0.4"
            />
            <line
              x1="32"
              y1="74"
              x2="68"
              y2="74"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="0.35"
              strokeDasharray="1.8 2"
            />
          </svg>
        )}

        {countdown > 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <span className="font-serif-hero tabular-nums text-[96px] text-white">{countdown}</span>
          </div>
        )}
      </div>

      <div className="space-y-3">
        {/* Overlay controls: Ghost toggle, Guide toggle, Timer length + Ghost opacity */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {ghostUrl && (
              <button
                type="button"
                onClick={() => setShowGhost((v) => !v)}
                className={`hit-44 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition ${
                  showGhost ? "segmented-btn-active" : "pill-machined text-white/75"
                }`}
              >
                {showGhost ? <Eye size={13} /> : <EyeOff size={13} />}
                <span>Bayangan</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className={`hit-44 inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition ${
                showGuide ? "segmented-btn-active" : "pill-machined text-white/75"
              }`}
            >
              <Grid size={13} />
              <span>Garis</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setTimerSec((s) => (s === 10 ? 3 : 10))}
            className="pill-machined hit-44 rounded-xl px-3 py-1.5 font-semibold tabular-nums text-white/85"
          >
            Timer {timerSec} dtk
          </button>
        </div>

        {ghostUrl && showGhost && (
          <div className="flex items-center gap-3 text-xs text-white/65">
            <span className="shrink-0">Opasitas</span>
            <input
              type="range"
              min={10}
              max={70}
              value={Math.round(ghostOpacity * 100)}
              aria-label="Atur transparansi bayangan foto"
              onChange={(e) => setGhostOpacity(Number(e.target.value) / 100)}
              className="flex-1 accent-white"
            />
            <span className="w-9 text-right tabular-nums text-white/75">
              {Math.round(ghostOpacity * 100)}%
            </span>
          </div>
        )}

        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={camError}
            onClick={() => setCountdown(timerSec)}
            className="glass-btn-quiet flex-1"
          >
            <Timer size={16} />
            <span>Mulai {timerSec} dtk</span>
          </button>
          <button
            type="button"
            disabled={camError}
            onClick={snapNow}
            className="glass-btn-primary flex-1"
          >
            <Camera size={16} />
            <span>Ambil foto</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
