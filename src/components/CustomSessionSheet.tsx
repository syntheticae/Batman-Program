import { useEffect, useMemo, useState } from "react";
import { Calendar, Check, ChevronDown, Play, Plus, Trash2 } from "lucide-react";
import type {
  AppSettings,
  EquipmentMode,
  ExerciseSwap,
  Session,
  SetLog,
} from "@/types/domain";
import { EXERCISES, EXERCISES_BY_ID } from "@/data/exercises";
import {
  BASE_PROGRAM_DAYS,
  getProgramDayWithBlock,
  resolveSlotExerciseId,
} from "@/data/program";
import {
  findClosestPlateStep,
  formatWeightId,
  getPlateLadder,
} from "@/lib/engine/plates";
import { detectPR } from "@/lib/engine/progression";
import { triggerHaptic } from "@/lib/platform";
import { GlassSheet } from "./GlassSheet";

interface CustomSessionSheetProps {
  open: boolean;
  onClose: () => void;
  defaultDayId?: string;
  settings: AppSettings;
  permanentSwaps: ExerciseSwap[];
  historicalLogs: SetLog[];
  onSaveCustomSession: (payload: { session: Session; newLogs: SetLog[] }) => Promise<void>;
  onStartGuidedOnDate: (dayId: string, dateIso: string) => void;
}

interface DraftRow {
  uid: string;
  slotId: string;
  exerciseId: string;
  mode: EquipmentMode;
  sets: number;
  plateKg: number;
  reps: number;
}

function offsetIsoDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function CustomSessionSheet({
  open,
  onClose,
  defaultDayId = "sen",
  settings,
  permanentSwaps,
  historicalLogs,
  onSaveCustomSession,
  onStartGuidedOnDate,
}: CustomSessionSheetProps) {
  const [dateIso, setDateIso] = useState(() => offsetIsoDate(1));
  const [templateId, setTemplateId] = useState<string>(defaultDayId);
  const [entryMode, setEntryMode] = useState<"quick" | "guided">("quick");
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [addExId, setAddExId] = useState<string>(EXERCISES[0].id);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedDay = useMemo(
    () =>
      templateId === "custom"
        ? null
        : getProgramDayWithBlock(templateId, settings.activeBlock),
    [templateId, settings.activeBlock],
  );

  // Pre-fill rows when opening or switching day template
  useEffect(() => {
    if (!open) return;
    if (templateId === "custom") {
      setRows((prev) => (prev.length > 0 ? prev : []));
      return;
    }
    const day = getProgramDayWithBlock(templateId, settings.activeBlock);
    if (day.isRecovery) {
      setRows([]);
      return;
    }
    const nextRows: DraftRow[] = day.slots.map((slot, idx) => {
      const exId = resolveSlotExerciseId(slot.slotId, slot.defaultExerciseId, permanentSwaps);
      const ex = EXERCISES_BY_ID[exId] ?? EXERCISES_BY_ID[slot.defaultExerciseId];
      const mode = ex.defaultMode;
      const ladder = getPlateLadder(mode, settings.equipment);
      const last = historicalLogs
        .filter((l) => l.exerciseId === ex.id)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      const defaultPlate = last
        ? findClosestPlateStep(last.plateKg, ladder).plateKg
        : ladder[Math.min(2, ladder.length - 1)]?.plateKg ?? 0;
      return {
        uid: `${slot.slotId}-${idx}`,
        slotId: slot.slotId,
        exerciseId: ex.id,
        mode,
        sets: slot.setsOverride ?? ex.defaultSets,
        plateKg: defaultPlate,
        reps: last?.reps ?? ex.repRange[0],
      };
    });
    setRows(nextRows);
  }, [open, templateId, settings.activeBlock, settings.equipment, permanentSwaps, historicalLogs]);

  const handleAddExercise = () => {
    const ex = EXERCISES_BY_ID[addExId];
    if (!ex) return;
    const ladder = getPlateLadder(ex.defaultMode, settings.equipment);
    const defaultPlate = ladder[Math.min(2, ladder.length - 1)]?.plateKg ?? 0;
    setRows((prev) => [
      ...prev,
      {
        uid: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        slotId: ex.slotId,
        exerciseId: ex.id,
        mode: ex.defaultMode,
        sets: ex.defaultSets,
        plateKg: defaultPlate,
        reps: ex.repRange[0],
      },
    ]);
  };

  const stepPlate = (uid: string, delta: -1 | 1) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.uid !== uid) return row;
        const ladder = getPlateLadder(row.mode, settings.equipment);
        const cur = findClosestPlateStep(row.plateKg, ladder);
        const idx = ladder.findIndex((s) => s.plateKg === cur.plateKg);
        const nextIdx = Math.max(0, Math.min(ladder.length - 1, idx + delta));
        return { ...row, plateKg: ladder[nextIdx]?.plateKg ?? row.plateKg };
      }),
    );
  };

  const handleSaveQuick = async () => {
    if (!dateIso) return;
    setSaving(true);
    try {
      const sessionId = `sess-${dateIso}-${Date.now()}`;
      const ts = `${dateIso}T12:00:00.000Z`;
      const newLogs: SetLog[] = [];
      const runningHistory = [...historicalLogs];

      for (const row of rows) {
        const ladder = getPlateLadder(row.mode, settings.equipment);
        const step = findClosestPlateStep(row.plateKg, ladder);
        for (let s = 1; s <= row.sets; s++) {
          const log: SetLog = {
            id: `log-${Date.now()}-${row.uid}-${s}-${Math.random().toString(36).slice(2, 5)}`,
            sessionId,
            date: dateIso,
            slotId: row.slotId,
            exerciseId: row.exerciseId,
            equipmentMode: row.mode,
            setNumber: s,
            plateKg: step.plateKg,
            handleKg: step.handleKg,
            totalKg: step.totalKg,
            platesPerSide: step.platesPerSide,
            handleUnknownAtLog: settings.equipment.handleEstimated,
            reps: row.reps,
            discomfort: "nyaman",
            createdAt: ts,
          };
          const pr = detectPR(log, runningHistory);
          log.isPR = pr.isPR;
          newLogs.push(log);
          runningHistory.push(log);
        }
      }

      const title = selectedDay ? selectedDay.title : "Sesi Kustom";
      const session: Session = {
        id: sessionId,
        date: dateIso,
        startedAt: ts,
        finishedAt: ts,
        dayId: selectedDay ? selectedDay.id : "custom",
        dayTitle: title,
        durationSec: selectedDay?.isRecovery ? 1800 : Math.max(900, newLogs.length * 180),
        blockPhase: settings.activeBlock,
        completed: true,
        notes: notes.trim() || (selectedDay?.isRecovery ? "Pemulihan aktif (catat kustom)" : undefined),
      };

      await triggerHaptic("success");
      await onSaveCustomSession({ session, newLogs });
      setNotes("");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const todayIso = offsetIsoDate(0);
  const yesterdayIso = offsetIsoDate(1);
  const twoDaysAgoIso = offsetIsoDate(2);

  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      title="Catat Sesi Kustom"
      subtitle="Simpan latihan hari lain atau sesi bebas ke riwayat."
    >
      <div className="space-y-4 text-xs">
        {/* Date shortcuts + custom date picker */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-white/55">Tanggal sesi</span>
            <label className="pill-machined inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-white">
              <Calendar size={12} className="text-white/60" />
              <input
                type="date"
                value={dateIso}
                max={todayIso}
                onChange={(e) => e.target.value && setDateIso(e.target.value)}
                aria-label="Pilih tanggal sesi"
                className="bg-transparent text-xs tabular-nums text-white focus:outline-none"
              />
            </label>
          </div>
          <div className="segmented-track grid-cols-3 text-[11px]">
            {(
              [
                [todayIso, "Hari ini"],
                [yesterdayIso, "Kemarin"],
                [twoDaysAgoIso, "2 hari lalu"],
              ] as const
            ).map(([iso, lbl]) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setDateIso(iso)}
                className={`segmented-btn py-1.5 ${dateIso === iso ? "segmented-btn-active" : ""}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Program template / Custom picker */}
        <div className="space-y-1.5">
          <div className="text-white/55">Program / jenis sesi</div>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            {BASE_PROGRAM_DAYS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setTemplateId(d.id)}
                className={`shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-[11.5px] font-semibold transition ${
                  templateId === d.id ? "segmented-btn-active" : "pill-machined text-white/75"
                }`}
              >
                {d.shortDay} · {d.title.split("·")[0].trim()}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTemplateId("custom")}
              className={`shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-[11.5px] font-semibold transition ${
                templateId === "custom" ? "segmented-btn-active" : "pill-machined text-white/75"
              }`}
            >
              Kustom Bebas
            </button>
          </div>
        </div>

        {/* Mode switch: quick backfill vs guided 3D workout */}
        {templateId !== "custom" && !selectedDay?.isRecovery && (
          <div className="segmented-track grid-cols-2 text-[11.5px]">
            <button
              type="button"
              onClick={() => setEntryMode("quick")}
              className={`segmented-btn ${entryMode === "quick" ? "segmented-btn-active" : ""}`}
            >
              Catat cepat
            </button>
            <button
              type="button"
              onClick={() => setEntryMode("guided")}
              className={`segmented-btn ${entryMode === "guided" ? "segmented-btn-active" : ""}`}
            >
              Panduan 3D
            </button>
          </div>
        )}

        {entryMode === "guided" && templateId !== "custom" && !selectedDay?.isRecovery ? (
          <div className="space-y-4 pt-1">
            <p className="text-white/60">
              Buka sesi penuh dengan peraga 3D &amp; timer istirahat. Semua set akan tersimpan pada{" "}
              <span className="font-semibold tabular-nums text-white">{dateIso}</span>.
            </p>
            <button
              type="button"
              onClick={() => {
                onStartGuidedOnDate(templateId, dateIso);
                onClose();
              }}
              className="glass-btn-primary w-full"
            >
              <Play size={15} fill="currentColor" />
              <span>Mulai latihan ({dateIso})</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {!selectedDay?.isRecovery && (
              <>
                <div className="space-y-2">
                  {rows.map((row) => {
                    const ex = EXERCISES_BY_ID[row.exerciseId];
                    const ladder = getPlateLadder(row.mode, settings.equipment);
                    const step = findClosestPlateStep(row.plateKg, ladder);
                    return (
                      <div key={row.uid} className="hairline-b space-y-2 pb-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-white">
                            {ex?.name ?? row.exerciseId}
                          </span>
                          <button
                            type="button"
                            aria-label="Hapus gerakan"
                            onClick={() => setRows((prev) => prev.filter((r) => r.uid !== row.uid))}
                            className="text-white/40 hover:text-white"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          {/* Plate/Total stepper */}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => stepPlate(row.uid, -1)}
                              className="glass-circle h-7 w-7 text-sm"
                            >
                              −
                            </button>
                            <span className="min-w-[54px] text-center tabular-nums font-semibold text-white">
                              {row.mode === "bodyweight" ? "BW" : formatWeightId(step.totalKg)}
                            </span>
                            <button
                              type="button"
                              onClick={() => stepPlate(row.uid, 1)}
                              className="glass-circle h-7 w-7 text-sm"
                            >
                              +
                            </button>
                          </div>

                          {/* Sets stepper */}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.uid === row.uid ? { ...r, sets: Math.max(1, r.sets - 1) } : r,
                                  ),
                                )
                              }
                              className="glass-circle h-7 w-7 text-sm"
                            >
                              −
                            </button>
                            <span className="tabular-nums text-white/85">{row.sets} set</span>
                            <button
                              type="button"
                              onClick={() =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.uid === row.uid ? { ...r, sets: Math.min(8, r.sets + 1) } : r,
                                  ),
                                )
                              }
                              className="glass-circle h-7 w-7 text-sm"
                            >
                              +
                            </button>
                          </div>

                          {/* Reps stepper */}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.uid === row.uid ? { ...r, reps: Math.max(1, r.reps - 1) } : r,
                                  ),
                                )
                              }
                              className="glass-circle h-7 w-7 text-sm"
                            >
                              −
                            </button>
                            <span className="tabular-nums text-white/85">{row.reps} rep</span>
                            <button
                              type="button"
                              onClick={() =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.uid === row.uid ? { ...r, reps: Math.min(40, r.reps + 1) } : r,
                                  ),
                                )
                              }
                              className="glass-circle h-7 w-7 text-sm"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add any exercise from the 34-exercise library */}
                <div className="flex items-center gap-2">
                  <div className="pill-machined relative flex h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-3.5">
                    <span className="truncate text-xs font-medium text-white">
                      {EXERCISES_BY_ID[addExId]?.name ?? addExId}
                    </span>
                    <ChevronDown size={14} className="shrink-0 text-white/55" />
                    <select
                      aria-label="Pilih gerakan tambahan"
                      value={addExId}
                      onChange={(e) => setAddExId(e.target.value)}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    >
                      {EXERCISES.map((ex) => (
                        <option key={ex.id} value={ex.id} className="bg-black text-white">
                          {ex.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddExercise}
                    className="glass-btn-quiet h-11 min-h-0 shrink-0 rounded-xl px-3.5 text-xs"
                  >
                    <Plus size={14} />
                    <span>Tambah</span>
                  </button>
                </div>
              </>
            )}

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan sesi (opsional)..."
              className="surface-ghost w-full rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-white/35 focus:outline-none"
            />

            <button
              type="button"
              disabled={saving || (!selectedDay?.isRecovery && rows.length === 0)}
              onClick={() => void handleSaveQuick()}
              className="glass-btn-primary w-full"
            >
              <Check size={16} />
              <span>{saving ? "Menyimpan..." : "Simpan ke riwayat"}</span>
            </button>
          </div>
        )}
      </div>
    </GlassSheet>
  );
}
