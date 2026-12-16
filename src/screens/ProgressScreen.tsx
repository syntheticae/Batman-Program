import { useMemo, useState } from "react";
import { Check, Lock } from "lucide-react";
import type {
  AppSettings,
  Measurement,
  ProgressPhoto,
  Session,
  SetLog,
} from "@/types/domain";
import { EXERCISES_BY_ID } from "@/data/exercises";
import {
  cmToInches,
  computeMovingAverage,
  evaluateWaistPlateau,
  inchesToCm,
} from "@/lib/engine/metrics";
import {
  calculateEpley1RM,
  computeWeeklyMuscleVolume,
} from "@/lib/engine/progression";
import { formatWeightId } from "@/lib/engine/plates";
import { MonochromeChart, MonochromeHeatmap } from "@/components/MonochromeChart";
import { ProgressPhotosSection } from "@/components/ProgressPhotosSection";
import { triggerHaptic } from "@/lib/platform";

interface ProgressScreenProps {
  settings: AppSettings;
  measurements: Measurement[];
  sessions: Session[];
  setLogs: SetLog[];
  photos: ProgressPhoto[];
  onAddMeasurement: (m: Measurement) => Promise<void>;
  onAddPhoto: (p: ProgressPhoto) => Promise<void>;
  onDeletePhoto: (id: string) => Promise<void>;
}

export function ProgressScreen({
  settings,
  measurements,
  sessions,
  setLogs,
  photos,
  onAddMeasurement,
  onAddPhoto,
  onDeletePhoto,
}: ProgressScreenProps) {
  const [subTab, setSubTab] = useState<"summary" | "measure" | "photos">("summary");
  const sortedM = useMemo(
    () => [...measurements].sort((a, b) => a.date.localeCompare(b.date)),
    [measurements],
  );
  const latestM = sortedM[sortedM.length - 1];

  const [unit, setUnit] = useState<"in" | "cm">("in");
  const [waistVal, setWaistVal] = useState(() => String(latestM?.waistIn ?? 35));
  const [armVal, setArmVal] = useState(() => String(latestM?.armIn ?? 13));
  const [shoulderVal, setShoulderVal] = useState(() => String(latestM?.shoulderWidthIn ?? 16));
  const [chestVal, setChestVal] = useState(() => (latestM?.chestIn ? String(latestM.chestIn) : ""));
  const [weightKg, setWeightKg] = useState(() => String(latestM?.weightKg ?? 65));
  const [mNote, setMNote] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

  const switchUnit = (next: "in" | "cm") => {
    if (next === unit) return;
    const conv = (raw: string) => {
      const n = Number.parseFloat(raw.replace(",", "."));
      if (!Number.isFinite(n) || n <= 0) return "";
      return String(next === "cm" ? inchesToCm(n) : cmToInches(n));
    };
    setWaistVal(conv(waistVal));
    setArmVal(conv(armVal));
    setShoulderVal(conv(shoulderVal));
    setChestVal(conv(chestVal));
    setUnit(next);
  };

  const handleSaveMeasure = async (e: React.FormEvent) => {
    e.preventDefault();
    const parse = (s: string) => Number.parseFloat(s.replace(",", "."));
    const toPair = (raw: string) => {
      const n = parse(raw);
      if (!Number.isFinite(n) || n <= 0) return { cm: undefined, ins: undefined };
      return unit === "in"
        ? { cm: inchesToCm(n), ins: Math.round(n * 100) / 100 }
        : { cm: Math.round(n * 10) / 10, ins: cmToInches(n) };
    };

    const w = toPair(waistVal);
    if (!w.cm || !w.ins) return;
    const arm = toPair(armVal);
    const sh = toPair(shoulderVal);
    const ch = toPair(chestVal);
    const wt = parse(weightKg);

    await triggerHaptic("success");
    await onAddMeasurement({
      id: `m-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      waistCm: w.cm,
      waistIn: w.ins,
      armCm: arm.cm,
      armIn: arm.ins,
      shoulderWidthCm: sh.cm,
      shoulderWidthIn: sh.ins,
      chestCm: ch.cm,
      chestIn: ch.ins,
      weightKg: Number.isFinite(wt) && wt > 30 ? Math.round(wt * 10) / 10 : undefined,
      note: mNote.trim() || undefined,
    });
    setMNote("");
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const plateau = useMemo(() => evaluateWaistPlateau(sortedM), [sortedM]);
  const weightTrend = useMemo(
    () =>
      computeMovingAverage(
        sortedM.filter((m) => m.weightKg).map((m) => ({ date: m.date, value: m.weightKg! })),
      ),
    [sortedM],
  );
  const weeklyVol = useMemo(
    () => computeWeeklyMuscleVolume(setLogs, EXERCISES_BY_ID, 7),
    [setLogs],
  );

  const setCountsByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const l of setLogs) map[l.date] = (map[l.date] ?? 0) + 1;
    return map;
  }, [setLogs]);

  const topE1rms = useMemo(() => {
    const ids = ["overhead_press", "staggered_row", "db_curl", "lateral_raise"];
    return ids
      .map((id) => {
        const logs = setLogs.filter((l) => l.exerciseId === id);
        if (logs.length === 0) return null;
        const best = logs.reduce(
          (acc, cur) => {
            const e1rm = calculateEpley1RM(cur.plateKg, cur.reps);
            return e1rm > acc.e1rm ? { plateKg: cur.plateKg, reps: cur.reps, e1rm } : acc;
          },
          { plateKg: 0, reps: 0, e1rm: 0 },
        );
        return { name: EXERCISES_BY_ID[id]?.name ?? id, ...best };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [setLogs]);

  return (
    <div className="app-scroll-shell space-y-4">
      <header>
        <div className="text-[11px] uppercase tracking-[0.2em] text-white/50">
          Metrik &amp; Proporsi Tubuh
        </div>
        <h1 className="font-serif-hero text-[34px] leading-none text-white">Progres</h1>
      </header>

      {/* Sub-navigation pill */}
      <div className="liquid-glass grid grid-cols-3 rounded-full p-1 text-xs">
        {(
          [
            ["summary", "Ringkasan"],
            ["measure", "Ukuran"],
            ["photos", "Foto"],
          ] as const
        ).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`rounded-full py-2 font-medium transition ${
              subTab === id ? "bg-white text-black font-semibold" : "text-white/65"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {subTab === "summary" && (
        <div className="space-y-3.5">
          {plateau.plateaued && plateau.message && (
            <div className="liquid-glass-subtle rounded-2xl border-white/30 p-3.5 text-xs text-white/85">
              {plateau.message}
            </div>
          )}

          <MonochromeChart
            title="Lingkar Pinggang"
            subtitle="Target ±85 cm (setengah tinggi badan)"
            unit="cm"
            points={sortedM.map((m) => ({ date: m.date, value: m.waistCm }))}
            targetValue={85}
            targetLabel="Target 85 cm"
          />

          <MonochromeChart
            title="Lebar Bahu (Ujung ke Ujung)"
            subtitle="Tren tersendiri · tidak dijadikan rasio dengan lingkar pinggang"
            unit="cm"
            points={sortedM
              .filter((m) => m.shoulderWidthCm)
              .map((m) => ({ date: m.date, value: m.shoulderWidthCm! }))}
          />

          <MonochromeChart
            title="Lingkar Lengan Atas"
            subtitle={`Protokol: ${settings.protocol.armState ?? "rileks"} (${settings.protocol.armSide ?? "kanan"})`}
            unit="cm"
            points={sortedM.filter((m) => m.armCm).map((m) => ({ date: m.date, value: m.armCm! }))}
          />

          {sortedM.some((m) => m.chestCm) && (
            <MonochromeChart
              title="Lingkar Dada"
              unit="cm"
              points={sortedM.filter((m) => m.chestCm).map((m) => ({ date: m.date, value: m.chestCm! }))}
            />
          )}

          <MonochromeChart
            title="Berat Badan (Garis putus = Rata-rata 7 hari)"
            unit="kg"
            points={weightTrend}
          />

          {/* Weekly Volume Bars */}
          <div className="liquid-glass rounded-[22px] p-4 space-y-2.5">
            <div className="text-xs font-semibold text-white">Set Efektif (7 Hari Terakhir)</div>
            {(
              [
                ["Bahu Samping", weeklyVol.deltoid_lat, 14],
                ["Lat / Punggung Lebar", weeklyVol.lats, 12],
                ["Bisep", weeklyVol.biceps, 12],
                ["Trisep", weeklyVol.triceps, 10],
                ["Bahu Belakang", weeklyVol.deltoid_post, 8],
                ["Kaki (Dijaga Ringan)", weeklyVol.quads, 6],
              ] as const
            ).map(([label, val, cap]) => (
              <div key={label} className="space-y-1 text-[11px]">
                <div className="flex justify-between text-white/75">
                  <span>{label}</span>
                  <span className="tabular-nums">{val} set</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-white/85"
                    style={{ width: `${Math.min(100, (val / cap) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {topE1rms.length > 0 && (
            <div className="liquid-glass rounded-[22px] p-4 space-y-2">
              <div className="text-xs font-semibold text-white">Estimasi 1RM Berbasis Plat</div>
              <div className="space-y-1.5 text-xs">
                {topE1rms.map((row) => (
                  <div key={row.name} className="flex justify-between text-white/80">
                    <span className="truncate pr-2">{row.name}</span>
                    <span className="shrink-0 tabular-nums font-medium text-white">
                      {formatWeightId(row.e1rm)} (plat {formatWeightId(row.plateKg)}×{row.reps})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <MonochromeHeatmap
            sessionDates={sessions.map((s) => s.date)}
            setCountsByDate={setCountsByDate}
          />
        </div>
      )}

      {subTab === "measure" && (
        <form onSubmit={(e) => void handleSaveMeasure(e)} className="space-y-4">
          <div className="liquid-glass-subtle flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[11px] text-white/75">
            <Lock size={13} className="shrink-0 text-white" />
            <span>
              Protokol terkunci: lengan {settings.protocol.armState ?? "rileks"} (
              {settings.protocol.armSide ?? "kanan"}) · pinggang{" "}
              {settings.protocol.waistPoint ?? "pusar"}.
            </span>
          </div>

          <div className="liquid-glass rounded-[24px] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Input Ukuran Tubuh</span>
              <div className="flex rounded-full border border-white/15 p-0.5 text-[11px]">
                {(["in", "cm"] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => switchUnit(u)}
                    className={`rounded-full px-3 py-1 ${
                      unit === u ? "bg-white text-black font-semibold" : "text-white/65"
                    }`}
                  >
                    {u === "in" ? "Inci (0,25)" : "cm"}
                  </button>
                ))}
              </div>
            </div>

            {(
              [
                ["Pinggang", waistVal, setWaistVal, "35"],
                ["Lengan atas (dekat ketiak)", armVal, setArmVal, "13"],
                ["Lebar bahu (ujung ke ujung)", shoulderVal, setShoulderVal, "16"],
                ["Lingkar dada (opsional)", chestVal, setChestVal, "Belum diukur"],
              ] as const
            ).map(([label, val, setter, ph]) => (
              <div key={label} className="space-y-1">
                <label className="block text-[11px] text-white/60">
                  {label} ({unit})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={val}
                  placeholder={ph}
                  onChange={(e) => setter(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm tabular-nums text-white placeholder:text-white/30"
                />
              </div>
            ))}

            <div className="space-y-1">
              <label className="block text-[11px] text-white/60">Berat badan (kg)</label>
              <input
                type="text"
                inputMode="decimal"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm tabular-nums text-white"
              />
            </div>

            <input
              type="text"
              value={mNote}
              onChange={(e) => setMNote(e.target.value)}
              placeholder="Catatan kondisi (mis. pagi sebelum makan)"
              className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/30"
            />
          </div>

          <button type="submit" className="glass-btn-primary w-full">
            <Check size={17} />
            <span>{savedNotice ? "Ukuran tersimpan!" : "Catat ukuran"}</span>
          </button>

          <div className="space-y-2">
            {[...sortedM].reverse().map((m) => (
              <div key={m.id} className="liquid-glass-subtle rounded-2xl p-3 text-xs space-y-1">
                <div className="flex justify-between font-medium text-white">
                  <span className="tabular-nums">{m.date}</span>
                  <span className="tabular-nums">{m.weightKg ? `${m.weightKg} kg` : ""}</span>
                </div>
                <div className="text-[11px] tabular-nums text-white/70">
                  Pinggang {m.waistCm} cm ({m.waistIn} in) · Lengan {m.armCm ?? "-"} cm · Bahu{" "}
                  {m.shoulderWidthCm ?? "-"} cm · Dada {m.chestCm ?? "-"} cm
                </div>
                {m.note && <div className="text-[10.5px] text-white/50">{m.note}</div>}
              </div>
            ))}
          </div>
        </form>
      )}

      {subTab === "photos" && (
        <ProgressPhotosSection
          photos={photos}
          onAddPhoto={onAddPhoto}
          onDeletePhoto={onDeletePhoto}
        />
      )}
    </div>
  );
}
