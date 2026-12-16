import { useState } from "react";
import { Camera, Trash2, Upload } from "lucide-react";
import type { PhotoPose, ProgressPhoto } from "@/types/domain";
import { PhotoCompareSlider, SelfieOverlayCameraModal } from "./PhotoCompareSlider";

interface ProgressPhotosSectionProps {
  photos: ProgressPhoto[];
  onAddPhoto: (photo: ProgressPhoto) => Promise<void>;
  onDeletePhoto: (id: string) => Promise<void>;
}

const POSES: { id: PhotoPose; label: string }[] = [
  { id: "depan", label: "Depan" },
  { id: "samping", label: "Samping" },
  { id: "belakang", label: "Belakang" },
];

async function compressImageDataUrl(
  rawUrl: string,
): Promise<{ dataUrl: string; thumbDataUrl: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const mk = (maxW: number, quality: number) => {
        const s = Math.min(1, maxW / img.width);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", quality);
      };
      resolve({ dataUrl: mk(1080, 0.84), thumbDataUrl: mk(320, 0.72) });
    };
    img.src = rawUrl;
  });
}

export function ProgressPhotosSection({
  photos,
  onAddPhoto,
  onDeletePhoto,
}: ProgressPhotosSectionProps) {
  const [pose, setPose] = useState<PhotoPose>("depan");
  const [camOpen, setCamOpen] = useState(false);

  const posePhotos = [...photos]
    .filter((p) => p.pose === pose)
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = posePhotos[posePhotos.length - 1];
  const oldest = posePhotos[0];

  const saveCaptured = async (rawDataUrl: string) => {
    const { dataUrl, thumbDataUrl } = await compressImageDataUrl(rawDataUrl);
    await onAddPhoto({
      id: `ph-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      pose,
      dataUrl,
      thumbDataUrl,
    });
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") void saveCaptured(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-4">
      <div className="surface-ghost grid grid-cols-3 rounded-full p-1 text-xs">
        {POSES.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPose(p.id)}
            className={`rounded-full py-2 font-medium transition ${
              pose === p.id ? "bg-white text-black" : "text-white/55"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={() => setCamOpen(true)}
          className="glass-btn-primary flex-1"
        >
          <Camera size={16} />
          <span>Foto + Timer 10 dtk</span>
        </button>
        <label className="glass-btn-quiet cursor-pointer px-4">
          <Upload size={15} />
          <span>Galeri</span>
          <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
        </label>
      </div>

      {posePhotos.length >= 2 && oldest && latest && (
        <PhotoCompareSlider before={oldest} after={latest} />
      )}

      {posePhotos.length === 0 ? (
        <div className="py-10 text-center text-xs text-white/45">
          Belum ada foto pose {pose}. Ambil tiap Minggu pagi di cahaya sama.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {[...posePhotos].reverse().map((ph) => (
            <div key={ph.id} className="space-y-1.5">
              <img
                src={ph.thumbDataUrl || ph.dataUrl}
                alt={`Foto ${ph.pose} ${ph.date}`}
                className="h-48 w-full rounded-2xl object-cover"
              />
              <div className="flex items-center justify-between px-1 text-[11px] text-white/60">
                <span className="tabular-nums">{ph.date}</span>
                <button
                  type="button"
                  aria-label="Hapus foto"
                  onClick={() => void onDeletePhoto(ph.id)}
                  className="text-white/40 hover:text-white"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SelfieOverlayCameraModal
        open={camOpen}
        ghostUrl={latest?.dataUrl}
        onCapture={(url) => void saveCaptured(url)}
        onClose={() => setCamOpen(false)}
      />
    </div>
  );
}
