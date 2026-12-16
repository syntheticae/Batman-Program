import { useMemo, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import type { AppSettings } from "@/types/domain";
import { formatWeightId, getPlateLadder } from "@/lib/engine/plates";
import { inchesToCm } from "@/lib/engine/metrics";
import { triggerHaptic } from "@/lib/platform";

interface OnboardingScreenProps {
  settings: AppSettings;
  onComplete: (updated: AppSettings, initialChestCm?: number) => Promise<void>;
}

export function OnboardingScreen({ settings, onComplete }: OnboardingScreenProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [handleKg, setHandleKg] = useState<number>(settings.equipment.handleWithCollarsKg);
  const [estimated, setEstimated] = useState<boolean>(settings.equipment.handleEstimated);
  const [rodKg, setRodKg] = useState<number>(settings.equipment.connectorRodKg);

  const [armState, setArmState] = useState<"rileks" | "menekuk">("rileks");
  const [armSide, setArmSide] = useState<"kanan" | "kiri">("kanan");
  const [waistPoint, setWaistPoint] = useState<"pusar" | "tersempit">("pusar");
  const [chestIn, setChestIn] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const previewLadder = useMemo(
    () =>
      getPlateLadder("adjustable_pair", {
        ...settings.equipment,
        handleWithCollarsKg: handleKg,
        handleEstimated: estimated,
        connectorRodKg: rodKg,
      }),
    [settings.equipment, handleKg, estimated, rodKg],
  );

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
            lockedAt: new Date().toISOString().slice(0, 10),
          },
        },
        chestCm,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-scroll-shell flex flex-col justify-between pb-8">
      <div className="space-y-8">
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
            {[1, 2, 3].map((n) => (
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
          <div className="space-y-7 pt-2">
            <div>
              <h1 className="font-serif-hero text-[36px] leading-tight text-white">
                Berat handle + 2 mur
              </h1>
              <p className="mt-1.5 text-xs text-white/50">
                Plat &amp; handle disimpan terpisah. Progresi tetap berbasis plat.
              </p>
            </div>

            <div className="flex flex-col items-center py-4">
              <div className="flex items-center gap-7">
                <button
                  type="button"
                  onClick={() => {
                    setEstimated(false);
                    setHandleKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
                  }}
                  className="glass-circle h-12 w-12 text-xl"
                >
                  −
                </button>
                <div className="font-serif-hero tabular-nums whitespace-nowrap text-[56px] leading-none text-white">
                  {formatWeightId(handleKg)}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEstimated(false);
                    setHandleKg((v) => Math.min(3, Math.round((v + 0.05) * 100) / 100));
                  }}
                  className="glass-circle h-12 w-12 text-xl"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setHandleKg(0.5);
                  setEstimated(true);
                }}
                className={`mt-5 rounded-full px-4 py-1.5 text-xs transition ${
                  estimated ? "bg-white/15 text-white" : "text-white/45"
                }`}
              >
                {estimated ? "✓ " : ""}Belum ditimbang · pakai estimasi 0,5 kg
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="hairline-b flex items-center justify-between py-3">
                <span className="text-white/60">Batang penghubung (40 cm)</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setRodKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100))}
                    className="glass-circle h-7 w-7 text-sm"
                  >
                    −
                  </button>
                  <span className="tabular-nums font-medium text-white">
                    {formatWeightId(rodKg)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRodKg((v) => Math.min(2, Math.round((v + 0.05) * 100) / 100))}
                    className="glass-circle h-7 w-7 text-sm"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between py-1 text-[11.5px] tabular-nums text-white/50">
                <span>Tangga total</span>
                <span className="text-white/80">
                  {previewLadder
                    .slice(4)
                    .map((s) => `${s.plateKg}→${String(s.totalKg).replace(".", ",")}`)
                    .join(" · ")}{" "}
                  kg
                </span>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6 pt-2">
            <div>
              <h1 className="font-serif-hero text-[36px] leading-tight text-white">
                Protokol pengukuran
              </h1>
              <p className="mt-1.5 text-xs text-white/50">
                Tetapkan satu posisi agar tren mingguan konsisten.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <div className="text-white/50">Posisi lengan atas</div>
                <div className="surface-ghost grid grid-cols-2 rounded-full p-1">
                  {(["rileks", "menekuk"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setArmState(opt)}
                      className={`rounded-full py-2.5 font-medium transition ${
                        armState === opt ? "bg-white text-black" : "text-white/60"
                      }`}
                    >
                      {opt === "rileks" ? "Rileks lurus" : "Menekuk (flex)"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-white/50">Sisi lengan</div>
                <div className="surface-ghost grid grid-cols-2 rounded-full p-1">
                  {(["kanan", "kiri"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setArmSide(opt)}
                      className={`rounded-full py-2.5 font-medium capitalize transition ${
                        armSide === opt ? "bg-white text-black" : "text-white/60"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-white/50">Titik lingkar pinggang</div>
                <div className="surface-ghost grid grid-cols-2 rounded-full p-1">
                  {(["pusar", "tersempit"] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setWaistPoint(opt)}
                      className={`rounded-full py-2.5 font-medium transition ${
                        waistPoint === opt ? "bg-white text-black" : "text-white/60"
                      }`}
                    >
                      {opt === "pusar" ? "Setinggi pusar" : "Bagian tersempit"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="hairline-b flex items-center justify-between gap-3 pt-2 pb-2">
                <span className="shrink-0 text-white/55">Lingkar dada (inci, opsional)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="36.5"
                  value={chestIn}
                  onChange={(e) => setChestIn(e.target.value)}
                  className="w-24 bg-transparent text-right text-sm tabular-nums text-white placeholder:text-white/25 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6 pt-2">
            <div>
              <h1 className="font-serif-hero text-[36px] leading-tight text-white">
                Semua siap.
              </h1>
              <p className="mt-1.5 text-xs text-white/50">
                Riwayat awal 12–13 Des &amp; perangkat lokal sudah aktif.
              </p>
            </div>

            <div className="text-xs">
              <div className="hairline-b flex items-center justify-between py-3.5">
                <span className="text-white/50">Ukuran 12 Des</span>
                <span className="tabular-nums text-white">35 in · Bahu 16 in · Lengan 13 in</span>
              </div>
              <div className="hairline-b flex items-center justify-between py-3.5">
                <span className="text-white/50">Sesi 13 Des</span>
                <span className="tabular-nums text-white">OHP 7 kg · Lat 3 kg · Squat 7 kg</span>
              </div>
              <div className="hairline-b flex items-center justify-between py-3.5">
                <span className="text-white/50">Protokol</span>
                <span className="capitalize text-white">
                  {armState} ({armSide}) · {waistPoint}
                </span>
              </div>
              <div className="flex items-center justify-between py-3.5">
                <span className="text-white/50">Alat rumah</span>
                <span className="text-white">Set 20 kg · 3 kg · Pull-up bar</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-8 flex items-center gap-3">
        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            className="glass-btn-quiet px-5"
          >
            Kembali
          </button>
        )}
        {step < 3 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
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
