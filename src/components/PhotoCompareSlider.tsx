import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Timer, X } from "lucide-react";
import type { ProgressPhoto } from "@/types/domain";
import { playToneChime, triggerHaptic } from "@/lib/platform";

export function PhotoCompareSlider({
  before,
  after,
}: {
  before: ProgressPhoto;
  after: ProgressPhoto;
}) {
  const [pos, setPos] = useState(50);

  return (
    <div className="liquid-glass rounded-[22px] p-3.5 space-y-2">
      <div className="flex items-center justify-between text-xs text-white/75">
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
  ghostUrl,
  onCapture,
  onClose,
}: {
  open: boolean;
  ghostUrl?: string;
  onCapture: (dataUrl: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [ghostOpacity, setGhostOpacity] = useState(0.28);
  const [countdown, setCountdown] = useState<number>(0);
  const [camError, setCamError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    setCamError(false);
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "user", width: { ideal: 1080 }, height: { ideal: 1440 } }, audio: false })
      .then((s) => {
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => setCamError(true));

    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open]);

  const snapNow = useCallback(() => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1080 / v.videoWidth);
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    void triggerHaptic("success");
    playToneChime(880, 160);
    onCapture(canvas.toDataURL("image/jpeg", 0.86));
    onClose();
  }, [onCapture, onClose]);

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

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-black p-4 pb-[calc(env(safe-area-inset-bottom,0px)+18px)]">
      <div className="flex items-center justify-between pt-[env(safe-area-inset-top,0px)]">
        <span className="text-xs text-white/75">Kamera Selfie · Timer 10 dtk</span>
        <button
          type="button"
          onClick={onClose}
          className="liquid-glass-subtle flex h-9 w-9 items-center justify-center rounded-full"
        >
          <X size={18} />
        </button>
      </div>

      <div className="relative my-3 flex-1 overflow-hidden rounded-[26px] bg-neutral-900">
        {camError ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-xs text-white/60">
            Izin kamera tidak tersedia di browser ini. Gunakan tombol unggah dari galeri.
          </div>
        ) : (
          <video ref={videoRef} autoPlay playsInline muted className="h-full w-full scale-x-[-1] object-cover" />
        )}
        {ghostUrl && (
          <img
            src={ghostUrl}
            alt="Bayangan foto sebelumnya"
            style={{ opacity: ghostOpacity }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        )}
        {countdown > 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/35">
            <span className="font-serif-hero text-[96px] text-white">{countdown}</span>
          </div>
        )}
      </div>

      <div className="space-y-3">
        {ghostUrl && (
          <div className="flex items-center gap-3 text-[11px] text-white/65">
            <span>Bayangan</span>
            <input
              type="range"
              min={0}
              max={60}
              value={Math.round(ghostOpacity * 100)}
              onChange={(e) => setGhostOpacity(Number(e.target.value) / 100)}
              className="flex-1 accent-white"
            />
          </div>
        )}
        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={camError}
            onClick={() => setCountdown(10)}
            className="glass-btn-quiet flex-1"
          >
            <Timer size={16} />
            <span>Timer 10 dtk</span>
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
    </div>
  );
}
