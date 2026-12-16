import { useMemo, useState } from "react";
import { Bell, Calendar, CalendarPlus, Check, ChevronDown, Trash2 } from "lucide-react";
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
import { localIso, nextSundayInfo, offsetLocalIso } from "@/lib/date";
import {
  DotMatrixBar,
  MonochromeChart,
  MonochromeHeatmap,
} from "@/components/MonochromeChart";
import { ProgressPhotosSection } from "@/components/ProgressPhotosSection";
import { scheduleWeeklyMeasureReminder, triggerHaptic } from "@/lib/platform";

interface ProgressScreenProps {
  settings: AppSettings;
  measurements: Measurement[];
  sessions: Session[];
  setLogs: SetLog[];
  photos: ProgressPhoto[];
  onAddMeasurement: (m: Measurement) => Promise<void>;
  onAddPhoto: (p: ProgressPhoto) => Promise<void>;
  onDeletePhoto: (id: string) => Promise<void>;
  onUpdateSettings: (next: AppSettings) => Promise<void>;
  onOpenCustomLog: () => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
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
  onUpdateSettings,
  onOpenCustomLog,
  onDeleteSession,
}: ProgressScreenProps) {
  const [subTab, setSubTab] = useState<"summary" | "measure" | "photos">("summary");
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const sortedM = useMemo(
    () => [...measurements].sort((a, b) => a.date.localeCompare(b.date)),
    [measurements],
  );
  const latestM = sortedM[sortedM.length - 1];

  const [measureDate, setMeasureDate] = useState(() => localIso());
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
      date: measureDate || localIso(),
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
    const ids = ["overhead_press", "staggered_row", "db_curl", "lateral_raise", "goblet_squat"];
    return ids
      .map((id) => {
        const logs = setLogs.filter((l) => l.exerciseId === id);
        if (logs.length === 0) return null;
        const best = logs.reduce(
          (acc, cur) => {
            const e1rm = calculateEpley1RM(cur.plateKg, cur.reps);
            return e1rm > acc.e1rm
              ? { plateKg: cur.plateKg, totalKg: cur.totalKg, reps: cur.reps, e1rm }
              : acc;
          },
          { plateKg: 0, totalKg: 0, reps: 0, e1rm: 0 },
        );
        return { name: EXERCISES_BY_ID[id]?.name ?? id, ...best };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [setLogs]);

  const milestones = useMemo(() => {
    const uniqueDates = Array.from(new Set(sessions.map((s) => s.date))).sort().reverse();
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 60; i++) {
      const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      if (uniqueDates.includes(iso)) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else if (i === 0) {
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    const cutoffIso = offsetLocalIso(-6);
    const last7Count = new Set(sessions.filter((s) => s.date >= cutoffIso).map((s) => s.date)).size;
    const gap = latestM
      ? Math.max(0, Math.round((latestM.waistCm - settings.profile.targetWaistCm) * 10) / 10)
      : null;
    return { streak, last7Count, gap };
  }, [sessions, latestM, settings.profile.targetWaistCm]);

  const upcomingSunday = useMemo(() => nextSundayInfo(), []);
  const reminderOn = Boolean(settings.weeklyMeasureReminder);

  const toggleMeasureReminder = async () => {
    const next = !reminderOn;
    await triggerHaptic("selection");
    await scheduleWeeklyMeasureReminder(next);
    await onUpdateSettings({ ...settings, weeklyMeasureReminder: next });
  };

  const formatDeltaHint = (raw: string, prevIn?: number, prevCm?: number, isWeight = false) => {
    const prev = isWeight ? prevCm : unit === "in" ? prevIn : prevCm;
    if (prev === undefined) return "Belum ada data sebelumnya";
    const unitLabel = isWeight ? "kg" : unit;
    const prevFmt = String(prev).replace(".", ",");
    const cur = Number.parseFloat(raw.replace(",", "."));
    if (!Number.isFinite(cur) || cur <= 0) return `Terakhir ${prevFmt} ${unitLabel}`;
    const diff = Math.round((cur - prev) * 10) / 10;
    const diffStr =
      diff === 0 ? "±0" : `${diff > 0 ? "+" : ""}${String(diff).replace(".", ",")}`;
    return `Terakhir ${prevFmt} ${unitLabel} · ${diffStr}`;
  };

  return (
    <div className="app-scroll-shell space-y-5">
      <header className="flex items-center justify-between gap-2">
        <h1 className="font-serif-hero text-[34px] leading-none text-white">Progres</h1>
        <button
          type="button"
          onClick={onOpenCustomLog}
          className="pill-machined hit-44 inline-flex h-10 items-center gap-1.5 rounded-[14px] px-3.5 text-xs font-semibold text-white"
        >
          <CalendarPlus size={14} className="text-white/75" />
          <span>Catat sesi</span>
        </button>
      </header>

      <div className="segmented-track grid-cols-3 text-xs">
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
            className={`segmented-btn hit-44 ${subTab === id ? "segmented-btn-active" : ""}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {subTab === "summary" && (
        <div className="space-y-1">
          {/* V-Taper Milestone & Streak Strip */}
          <div className="hairline-b grid grid-cols-3 gap-3 pb-4 pt-1">
            <div>
              <div className="font-serif-hero tabular-nums text-[30px] leading-none text-white">
                {milestones.streak} <span className="font-ui text-xs text-white/55">hr</span>
              </div>
              <div className="mt-1 text-xs text-white/55">Streak aktif</div>
            </div>
            <div>
              <div className="font-serif-hero tabular-nums text-[30px] leading-none text-white">
                {milestones.last7Count}/7
              </div>
              <div className="mt-1 text-xs text-white/55">7 hari terakhir</div>
            </div>
            <div className="text-right">
              <div className="font-serif-hero tabular-nums text-[30px] leading-none text-white">
                {milestones.gap !== null ? `−${String(milestones.gap).replace(".", ",")}` : "—"}
                <span className="font-ui text-xs text-white/55"> cm</span>
              </div>
              <div className="mt-1 text-xs text-white/55">Ke target 85</div>
            </div>
          </div>

          {plateau.plateaued && plateau.message && (
            <div className="pt-2 text-xs text-white/80">{plateau.message}</div>
          )}

          <MonochromeChart
            title="Lingkar Pinggang"
            subtitle="Target ±85 cm"
            unit="cm"
            points={sortedM.map((m) => ({ date: m.date, value: m.waistCm }))}
            targetValue={85}
            targetLabel="Target 85"
          />

          {/* When < 2 measurements: compact baseline + Sunday reminder card instead of 3 empty charts! */}
          {sortedM.length < 2 ? (
            <div className="hairline-b py-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <div className="text-xs text-white/55">Lebar Bahu</div>
                  <div className="font-serif-hero tabular-nums text-2xl text-white">
                    {latestM?.shoulderWidthCm
                      ? `${String(latestM.shoulderWidthCm).replace(".", ",")} cm`
                      : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-white/55">Lengan ({settings.protocol.armState ?? "rileks"})</div>
                  <div className="font-serif-hero tabular-nums text-2xl text-white">
                    {latestM?.armCm ? `${String(latestM.armCm).replace(".", ",")} cm` : "—"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-white/55">Berat</div>
                  <div className="font-serif-hero tabular-nums text-2xl text-white">
                    {latestM?.weightKg ? `${String(latestM.weightKg).replace(".", ",")} kg` : "—"}
                  </div>
                </div>
              </div>

              <div className="surface-ghost rounded-2xl p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-white">
                      Ukur ulang · {upcomingSunday.label}
                    </div>
                    <div className="mt-0.5 text-white/55">
                      Kurva bahu, lengan & berat aktif setelah catatan ke-2.
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={reminderOn}
                    aria-label="Aktifkan pengingat ukur Minggu 07:00"
                    onClick={() => void toggleMeasureReminder()}
                    className={`hit-44 relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                      reminderOn ? "bg-white" : "bg-white/15"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full transition-transform ${
                        reminderOn ? "translate-x-5 bg-black" : "translate-x-0 bg-white/80"
                      }`}
                    />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 text-white/55">
                    <Bell size={13} />
                    <span>Pengingat Minggu 07:00 {reminderOn ? "aktif" : "nonaktif"}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab("measure")}
                    className="hit-44 font-semibold text-white underline"
                  >
                    Catat sekarang
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <MonochromeChart
                title="Lebar Bahu"
                subtitle="Tren tersendiri · tanpa rasio pinggang"
                unit="cm"
                points={sortedM
                  .filter((m) => m.shoulderWidthCm)
                  .map((m) => ({ date: m.date, value: m.shoulderWidthCm! }))}
              />

              <MonochromeChart
                title="Lingkar Lengan"
                subtitle={`${settings.protocol.armState ?? "rileks"} · ${settings.protocol.armSide ?? "kanan"}`}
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
                title="Berat Badan"
                subtitle="Garis putus = rata-rata 7 hari"
                unit="kg"
                points={weightTrend}
              />
            </>
          )}

          {/* Dot-matrix weekly muscle volume (Ref #2 aesthetic) */}
          <div className="hairline-b py-4 space-y-1">
            <div className="pb-2 text-sm font-medium text-white">Set Mingguan</div>
            <DotMatrixBar label="Bahu Samping" value={weeklyVol.deltoid_lat} max={14} />
            <DotMatrixBar label="Lat / Punggung" value={weeklyVol.lats} max={12} />
            <DotMatrixBar label="Bisep" value={weeklyVol.biceps} max={12} />
            <DotMatrixBar label="Trisep" value={weeklyVol.triceps} max={10} />
            <DotMatrixBar label="Bahu Belakang" value={weeklyVol.deltoid_post} max={8} />
            <DotMatrixBar label="Kaki Ringan" value={weeklyVol.quads} max={6} />
          </div>

          {topE1rms.length > 0 && (
            <div className="hairline-b py-4 space-y-2.5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold text-white">Rekor Plat (PR)</span>
                <span className="text-xs text-white/55">Beban plat · e1RM</span>
              </div>
              {topE1rms.map((row) => (
                <div key={row.name} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-white/85">{row.name}</span>
                  <span className="shrink-0 tabular-nums text-white">
                    {formatWeightId(row.plateKg)}×{row.reps}{" "}
                    <span className="text-white/55">({formatWeightId(row.e1rm)})</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          <MonochromeHeatmap
            sessionDates={sessions.map((s) => s.date)}
            setCountsByDate={setCountsByDate}
          />

          {/* Interactive Session History (backfill, inspect, delete) */}
          <div className="pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Riwayat Sesi</span>
              <span className="text-xs tabular-nums text-white/55">
                {sessions.length} sesi tercatat
              </span>
            </div>
            {[...sessions]
              .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt.localeCompare(a.startedAt))
              .slice(0, 14)
              .map((sess) => {
                const logsForSess = setLogs.filter((l) => l.sessionId === sess.id);
                const open = expandedSessionId === sess.id;
                return (
                  <div key={sess.id} className="hairline-b py-2 last:border-0">
                    <button
                      type="button"
                      onClick={() => setExpandedSessionId(open ? null : sess.id)}
                      className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-white">
                          {sess.dayTitle}
                        </div>
                        <div className="mt-0.5 text-xs tabular-nums text-white/55">
                          {sess.date} · {logsForSess.length > 0 ? `${logsForSess.length} set` : "Pemulihan"}
                        </div>
                      </div>
                      <ChevronDown
                        size={15}
                        className={`shrink-0 text-white/50 transition-transform ${open ? "rotate-180" : ""}`}
                      />
                    </button>

                    {open && (
                      <div className="mt-2 space-y-1.5 pl-1 text-xs">
                        {logsForSess.map((l) => (
                          <div key={l.id} className="flex items-center justify-between gap-2 text-white/75">
                            <span className="truncate">
                              {EXERCISES_BY_ID[l.exerciseId]?.name ?? l.exerciseId} · Set {l.setNumber}
                            </span>
                            <span className="shrink-0 tabular-nums text-white/90">
                              {l.equipmentMode === "bodyweight" ? "BW" : formatWeightId(l.totalKg)} × {l.reps}
                            </span>
                          </div>
                        ))}
                        {sess.notes && (
                          <div className="text-xs text-white/55">{sess.notes}</div>
                        )}
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => void onDeleteSession(sess.id)}
                            className="hit-44 inline-flex items-center gap-1.5 py-1 text-xs text-white/60 hover:text-white"
                          >
                            <Trash2 size={13} />
                            <span>Hapus sesi ini</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {subTab === "measure" && (
        <form onSubmit={(e) => void handleSaveMeasure(e)} className="space-y-5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label className="pill-machined hit-44 relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 font-medium text-white/90">
              <Calendar size={14} className="text-white/65" />
              <span className="tabular-nums">{measureDate}</span>
              <input
                type="date"
                aria-label="Tanggal pengukuran"
                value={measureDate}
                max={localIso()}
                onChange={(e) => e.target.value && setMeasureDate(e.target.value)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>
            <div className="segmented-track grid-cols-2 shrink-0 p-0.5 text-xs">
              {(["in", "cm"] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => switchUnit(u)}
                  className={`segmented-btn hit-44 px-3.5 py-1 ${unit === u ? "segmented-btn-active" : ""}`}
                >
                  {u === "in" ? "Inci" : "cm"}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs text-white/55">
            Protokol: {settings.protocol.armState ?? "rileks"} ({settings.protocol.armSide ?? "kanan"}) ·{" "}
            {settings.protocol.waistPoint ?? "pusar"}
          </div>

          <div className="text-xs">
            {(
              [
                [`Pinggang (${unit})`, waistVal, setWaistVal, "35", formatDeltaHint(waistVal, latestM?.waistIn, latestM?.waistCm)],
                [`Lengan atas (${unit})`, armVal, setArmVal, "13", formatDeltaHint(armVal, latestM?.armIn, latestM?.armCm)],
                [`Lebar bahu (${unit})`, shoulderVal, setShoulderVal, "16", formatDeltaHint(shoulderVal, latestM?.shoulderWidthIn, latestM?.shoulderWidthCm)],
                [`Lingkar dada (${unit})`, chestVal, setChestVal, "Opsional", formatDeltaHint(chestVal, latestM?.chestIn, latestM?.chestCm)],
                ["Berat badan (kg)", weightKg, setWeightKg, "65", formatDeltaHint(weightKg, undefined, latestM?.weightKg, true)],
              ] as const
            ).map(([label, val, setter, ph, hint]) => (
              <label key={label} className="hairline-b flex min-h-[52px] items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-[13px] text-white/85">{label}</div>
                  <div className="truncate text-xs tabular-nums text-white/50">{hint}</div>
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  value={val}
                  placeholder={ph}
                  onChange={(e) => setter(e.target.value)}
                  className="h-11 w-24 bg-transparent text-right text-base tabular-nums text-white placeholder:text-white/35 focus:outline-none"
                />
              </label>
            ))}
            <div className="hairline-b py-2">
              <input
                type="text"
                value={mNote}
                onChange={(e) => setMNote(e.target.value)}
                placeholder="Catatan singkat (pagi sebelum makan)..."
                className="h-11 w-full bg-transparent text-xs text-white placeholder:text-white/45 focus:outline-none"
              />
            </div>
          </div>

          <button type="submit" className="glass-btn-primary w-full">
            <Check size={16} />
            <span>{savedNotice ? "Tersimpan" : "Catat ukuran"}</span>
          </button>

          <div className="pt-2">
            {[...sortedM].reverse().map((m) => (
              <div
                key={m.id}
                className="hairline-b flex items-center justify-between gap-2 py-2.5 text-xs last:border-0"
              >
                <span className="tabular-nums text-white/50">{m.date}</span>
                <span className="truncate tabular-nums text-white/85">
                  P {m.waistCm} · B {m.shoulderWidthCm ?? "-"} · L {m.armCm ?? "-"} cm
                </span>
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
