import { useMemo, useState } from "react";
import { Check, Scale, Ruler, ArrowRight } from "lucide-react";
import type { AppSettings } from "@/types/domain";
import { formatWeightId, getPlateLadder } from "@/lib/engine/plates";
import { cmToInches, inchesToCm } from "@/lib/engine/metrics";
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
      const chestCm = Number.isFinite(parsedChest) && parsedChest > 20 ? inchesToCm(parsedChest) : undefined;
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
      <div>
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/icon-192.png"
              alt="Logo Batman"
              className="h-10 w-10 rounded-2xl border border-white/20 object-cover"
            />
            <div>
              <div className="text-[11px] uppercase tracking-[0.2em] text-white/50">
                Setup Awal · {step} / 3
              </div>
              <h1 className="font-serif-hero text-[28px] leading-none text-white">
                Batman
              </h1>
            </div>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-1.5 rounded-full transition-all ${
                  n === step ? "w-6 bg-white" : n < step ? "w-2 bg-white/55" : "w-2 bg-white/20"
                }`}
              />
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="liquid-glass rounded-[26px] p-5 space-y-5">
            <div className="flex items-start gap-3">
              <div className="liquid-glass-subtle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl">
                <Scale size={18} />
              </div>
              <div>
                <h2 className="font-serif-hero text-[26px] leading-tight">
                  Berat 1 handle + 2 mur
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-white/65">
                  Plat &amp; handle disimpan terpisah. Tangga progresi tetap dihitung dari berat
                  plat murni (4×2 / 4×1,5 / 4×1,25 kg), lalu layar menampilkan totalnya.
                </p>
              </div>
            </div>

            <div className="liquid-glass-subtle rounded-2xl p-4 text-center">
              <div className="text-[11px] uppercase tracking-widest text-white/50">
                1 bar halter 40 cm + 2 mur
              </div>
              <div className="mt-2 flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setEstimated(false);
                    setHandleKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100));
                  }}
                  className="glass-btn-quiet h-11 w-11 px-0 text-lg"
                >
                  −
                </button>
                <div className="font-serif-hero tabular-nums text-[44px] leading-none text-white">
                  {formatWeightId(handleKg)}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEstimated(false);
                    setHandleKg((v) => Math.min(3, Math.round((v + 0.05) * 100) / 100));
                  }}
                  className="glass-btn-quiet h-11 w-11 px-0 text-lg"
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
                className={`mt-3 rounded-full border px-3.5 py-1.5 text-xs transition ${
                  estimated
                    ? "border-white/50 bg-white/15 text-white"
                    : "border-white/15 text-white/65"
                }`}
              >
                {estimated ? "✓ " : ""}Belum ditimbang (pakai estimasi 0,5 kg)
              </button>
            </div>

            <div className="liquid-glass-subtle flex items-center justify-between rounded-2xl px-4 py-3 text-xs">
              <span className="text-white/70">Batang penghubung (40 cm)</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRodKg((v) => Math.max(0, Math.round((v - 0.05) * 100) / 100))}
                  className="rounded-full border border-white/20 px-2.5 py-1"
                >
                  −
                </button>
                <span className="tabular-nums font-medium text-white">{formatWeightId(rodKg)}</span>
                <button
                  type="button"
                  onClick={() => setRodKg((v) => Math.min(2, Math.round((v + 0.05) * 100) / 100))}
                  className="rounded-full border border-white/20 px-2.5 py-1"
                >
                  +
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-white/50">
                Contoh tangga sepasang (plat → total)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {previewLadder.slice(4).map((s) => (
                  <span
                    key={s.plateKg}
                    className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] tabular-nums text-white/85"
                  >
                    Plat {formatWeightId(s.plateKg)} → {formatWeightId(s.totalKg)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="liquid-glass rounded-[26px] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="liquid-glass-subtle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl">
                <Ruler size={18} />
              </div>
              <div>
                <h2 className="font-serif-hero text-[26px] leading-tight">
                  Kunci cara pengukuran
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-white/65">
                  Dipakai konsisten setiap Minggu pagi sebelum makan agar tren pinggang, lengan, dan
                  bahu akurat.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-white/60">Posisi lengan atas (dekat ketiak)</div>
              <div className="grid grid-cols-2 gap-2">
                {(["rileks", "menekuk"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setArmState(opt)}
                    className={`rounded-2xl border py-3 text-sm font-medium capitalize ${
                      armState === opt
                        ? "border-white bg-white/15 text-white"
                        : "border-white/15 text-white/60"
                    }`}
                  >
                    {opt === "rileks" ? "Rileks lurus" : "Menekuk (flex)"}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-white/60">Sisi lengan yang diukur</div>
              <div className="grid grid-cols-2 gap-2">
                {(["kanan", "kiri"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setArmSide(opt)}
                    className={`rounded-2xl border py-2.5 text-sm font-medium capitalize ${
                      armSide === opt
                        ? "border-white bg-white/15 text-white"
                        : "border-white/15 text-white/60"
                    }`}
                  >
                    Lengan {opt}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-white/60">Titik lingkar pinggang</div>
              <div className="grid grid-cols-2 gap-2">
                {(["pusar", "tersempit"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setWaistPoint(opt)}
                    className={`rounded-2xl border py-2.5 text-sm font-medium ${
                      waistPoint === opt
                        ? "border-white bg-white/15 text-white"
                        : "border-white/15 text-white/60"
                    }`}
                  >
                    {opt === "pusar" ? "Setinggi pusar" : "Bagian tersempit"}
                  </button>
                ))}
              </div>
            </div>

            <div className="liquid-glass-subtle rounded-2xl p-3.5">
              <label className="block text-xs text-white/65">
                Lingkar dada saat ini (inci, opsional — belum tercatat 12 Des)
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="mis. 36.5"
                  value={chestIn}
                  onChange={(e) => setChestIn(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-white/30"
                />
                <span className="shrink-0 whitespace-nowrap text-xs text-white/50">
                  {Number.parseFloat(chestIn.replace(",", ".")) > 20
                    ? `±${inchesToCm(Number.parseFloat(chestIn.replace(",", ".")))} cm`
                    : `${cmToInches(90)} in`}
                </span>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="liquid-glass rounded-[26px] p-5 space-y-4">
            <h2 className="font-serif-hero text-[26px] leading-tight">
              Siap mulai, Bruce.
            </h2>
            <p className="text-xs leading-relaxed text-white/65">
              Catatan awal sudah dimuat ke perangkat ini. Semua gerakan tanpa bangku dan bisa
              ditukar kapan saja ke opsi lain yang khasiatnya setara.
            </p>
            <div className="space-y-2 text-xs text-white/80">
              <div className="liquid-glass-subtle flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
                <span className="shrink-0 text-white/55">12 Des · Awal</span>
                <span className="tabular-nums text-right">Pinggang 35 in · Bahu 16 in · Lengan 13 in</span>
              </div>
              <div className="liquid-glass-subtle flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
                <span className="shrink-0 text-white/55">13 Des · Sesi 1</span>
                <span className="tabular-nums text-right">OHP 7kg 3×8 · Lat 3kg 3×10 · Goblet 7kg</span>
              </div>
              <div className="liquid-glass-subtle flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
                <span className="shrink-0 text-white/55">Protokol</span>
                <span className="text-right">Lengan {armState} ({armSide}) · {waistPoint}</span>
              </div>
              <div className="liquid-glass-subtle flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
                <span className="shrink-0 text-white/55">Alat Pull-up &amp; Bar</span>
                <span className="text-right">Pull-up bar ada · Penghubung 40 cm</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-6 flex items-center gap-3">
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
            <ArrowRight size={17} />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={handleFinish}
            className="glass-btn-primary flex-1"
          >
            <Check size={17} />
            <span>{saving ? "Menyimpan..." : "Masuk ke Batman"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
