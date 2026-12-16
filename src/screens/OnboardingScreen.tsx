import { useState } from "react";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import type { AppSettings } from "@/types/domain";
import { formatWeightId } from "@/lib/engine/plates";
import { inchesToCm } from "@/lib/engine/metrics";
import { localIso } from "@/lib/date";
import { triggerHaptic } from "@/lib/platform";

interface OnboardingScreenProps {
  settings: AppSettings;
  onComplete: (updated: AppSettings, initialChestCm?: number) => Promise<void>;
}

export function OnboardingScreen({ settings, onComplete }: OnboardingScreenProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [handleKg, setHandleKg] = useState<number>(settings.equipment.handleWithCollarsKg);
  const [estimated, setEstimated] = useState<boolean>(settings.equipment.handleEstimated);
  const [rodKg, setRodKg] = useState<number>(settings.equipment.connectorRodKg);
  const [showManualWeight, setShowManualWeight] = useState(false);

  const [armState, setArmState] = useState<"rileks" | "menekuk">("rileks");
  const [armSide, setArmSide] = useState<"kanan" | "kiri">("kanan");
  const [waistPoint, setWaistPoint] = useState<"pusar" | "tersempit">("pusar");
  const [chestIn, setChestIn] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const handleFinish = async () => {
    setSaving(true);
    try {
      await triggerHaptic("success");
      const parsedChest = Number.parseFloat(chestIn.replace(",", "."));
      const chestCm =
        Number.isFinite(parsedChest) && parsedChest > 20 ? inchesToCm(parsedChest) : undefined;
      await onComplete(
        {
          ...settings,
          onboarded: true,
          equipment: {
            ...settings.equipment,
            handleWithCollarsKg: Math.max(0, Math.round(handleKg * 100) / 100),
            handleEstimated: estimated,
            connectorRodKg: Math.max(0, Math.round(rodKg * 100) / 100),
          },
          protocol: {
            locked: true,
            armState,
            armSide,
            waistPoint,
            lockedAt: localIso(),
          },
        },
        chestCm,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-scroll-shell flex flex-col justify-between pb-6">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/icon-192.png"
              alt="Batman"
              className="h-9 w-9 rounded-full object-cover"
            />
            <span className="font-serif-hero text-2xl text-white">Batman</span>
          </div>
          <div className="flex gap-1.5">
            {[1, 2].map((n) => (
              <span
                key={n}
                className={`h-1 rounded-full transition-all ${
                  n === step ? "w-6 bg-white" : n < step ? "w-2 bg-white/50" : "w-2 bg-white/20"
                }`}
              />
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-5 pt-1">
            <div>
              <h1 className="font-serif-hero text-[36px] leading-tight text-white">
                Alat lo sudah siap
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-white/60">
                Semua berat sudah dihitung otomatis dari set 20 kg lo. Tiap sesi app tinggal kasih
                tahu plat yang dipasang.
              </p>
            </div>

            <div className="text-xs">
              <div className="hairline-b flex items-center justify-between gap-3 py-3">
                <span className="text-white/55">Set Dumbbell 20 kg</span>
                <span className="tabular-nums text-right text-white">
                  19 kg plat (4×2 · 4×1,5 · 4×1,25)
                </span>
              </div>
              <div className="hairline-b flex items-center justify-between gap-3 py-3">
                <span className="text-white/55">1 gagang + 2 mur</span>
                <span className="tabular-nums text-right text-white">
                  <strong>{formatWeightId(handleKg)}</strong>{" "}
                  <span className="text-white/50">
                    ({estimated ? "otomatis · sisa 1 kg ÷ 2" : "diukur"})
                  </span>
                </span>
              </div>
              <div className="hairline-b flex items-center justify-between gap-3 py-3">
                <span className="text-white/55">Batang penghubung</span>
                <span className="tabular-nums text-right text-white">
                  <strong>{formatWeightId(rodKg)}</strong>{" "}
                  <span className="text-white/50">
                    ({rodKg === 0.4 ? "estimasi 40 cm" : "disesuaikan"})
                  </span>
                </span>
              </div>
              <div className="hairline-b flex items-center justify-between gap-3 py-3">
                <span className="text-white/55">Alat lain</span>
                <span className="text-right text-white">Sepasang 3 kg · Pull-up bar</span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-white/55">Catatan awal 12–13 Des</span>
                <span className="tabular-nums text-right text-white">
                  OHP 7 · Lat 3 · Squat 7 kg
                </span>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                aria-expanded={showManualWeight}
                onClick={() => setShowManualWeight((v) => !v)}
                className="hit-44 inline-flex items-center gap-1.5 text-xs font-medium text-white/60 hover:text-white"
              >
                <span>Punya timbangan? Ubah berat gagang</span>
                <ChevronDown
                  size={13}
                  className={`transition-transform ${showManualWeight ? "rotate-180" : ""}`}
                />
              </button>

              {showManualWeight && (
                <div className="surface-ghost space-y-3 rounded-2xl p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-white/75">1 gagang + 2 mur</span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEstimated(false);
                          setHandleKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
                        }}
                        className="glass-circle hit-44 h-8 w-8 text-sm"
                      >
                        −
                      </button>
                      <span className="w-12 text-center tabular-nums font-semibold text-white">
                        {formatWeightId(handleKg)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEstimated(false);
                          setHandleKg((v) => Math.min(3, Math.round((v + 0.05) * 100) / 100));
                        }}
                        className="glass-circle hit-44 h-8 w-8 text-sm"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/75">Batang penghubung (40 cm)</span>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setRodKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100))
                        }
                        className="glass-circle hit-44 h-8 w-8 text-sm"
                      >
                        −
                      </button>
                      <span className="w-12 text-center tabular-nums font-semibold text-white">
                        {formatWeightId(rodKg)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRodKg((v) => Math.min(2, Math.round((v + 0.05) * 100) / 100))
                        }
                        className="glass-circle hit-44 h-8 w-8 text-sm"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5 pt-1">
            <div>
              <h1 className="font-serif-hero text-[36px] leading-tight text-white">
                Cara ukur mingguan
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-white/60">
                Pilihan paling gampang untuk pemula sudah aktif. Tinggal konfirmasi.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <div className="text-white/55">Posisi lengan atas</div>
                <div className="segmented-track grid-cols-2">
                  {(["rileks", "menekuk"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setArmState(opt)}
                      className={`segmented-btn hit-44 ${armState === opt ? "segmented-btn-active" : ""}`}
                    >
                      {opt === "rileks" ? "Rileks lurus" : "Menekuk (flex)"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-white/55">Sisi lengan</div>
                <div className="segmented-track grid-cols-2">
                  {(["kanan", "kiri"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setArmSide(opt)}
                      className={`segmented-btn hit-44 capitalize ${armSide === opt ? "segmented-btn-active" : ""}`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-white/55">Titik lingkar pinggang</div>
                <div className="segmented-track grid-cols-2">
                  {(["pusar", "tersempit"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setWaistPoint(opt)}
                      className={`segmented-btn hit-44 ${waistPoint === opt ? "segmented-btn-active" : ""}`}
                    >
                      {opt === "pusar" ? "Setinggi pusar" : "Bagian tersempit"}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-xs text-white/50">
                Rileks lurus &amp; setinggi pusar paling konsisten untuk pemula.
              </p>

              <div className="hairline-b flex items-center justify-between gap-3 pt-1 pb-2.5">
                <span className="shrink-0 text-white/60">Lingkar dada (inci)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Lewati dulu jika belum diukur"
                  value={chestIn}
                  onChange={(e) => setChestIn(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-right text-xs tabular-nums text-white placeholder:text-white/35 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 flex items-center gap-3">
        {step === 2 && (
          <button
            type="button"
            onClick={() => setStep(1)}
            className="glass-btn-quiet px-5"
          >
            Kembali
          </button>
        )}
        {step === 1 ? (
          <button
            type="button"
            onClick={() => setStep(2)}
            className="glass-btn-primary flex-1"
          >
            <span>Lanjut</span>
            <ArrowRight size={16} />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={handleFinish}
            className="glass-btn-primary flex-1"
          >
            <Check size={16} />
            <span>{saving ? "Menyimpan..." : "Masuk ke Batman"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
