import { useMemo, useState } from "react";
import { ChevronRight, Copy } from "lucide-react";
import type {
  AppSettings,
  CheckIn,
  ExerciseSwap,
  Measurement,
  ProgressPhoto,
  Session,
  SetLog,
} from "@/types/domain";
import { EXERCISES_BY_ID } from "@/data/exercises";
import { BASE_PROGRAM_DAYS } from "@/data/program";
import {
  generateAiMarkdownReport,
  generateMeasurementsCsv,
  generateSetLogsCsv,
} from "@/lib/engine/reportExport";
import { exportFullBackupJson, importFullBackupJson } from "@/db/batmanDb";
import { shareOrDownloadText, triggerHaptic } from "@/lib/platform";

interface ReportScreenProps {
  settings: AppSettings;
  swaps: ExerciseSwap[];
  sessions: Session[];
  setLogs: SetLog[];
  measurements: Measurement[];
  checkIns: CheckIn[];
  photos: ProgressPhoto[];
  onReloadAll: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function ReportScreen({
  settings,
  swaps,
  sessions,
  setLogs,
  measurements,
  checkIns,
  photos,
  onReloadAll,
  onToast,
}: ReportScreenProps) {
  const [range, setRange] = useState<28 | 84 | "all">("all");
  const [showFull, setShowFull] = useState(false);

  const markdown = useMemo(
    () =>
      generateAiMarkdownReport(
        {
          profile: settings.profile,
          equipment: settings.equipment,
          protocol: settings.protocol,
          programDays: BASE_PROGRAM_DAYS,
          exercisesById: EXERCISES_BY_ID,
          swaps,
          sessions,
          setLogs,
          measurements,
          checkIns,
        },
        range,
      ),
    [settings, swaps, sessions, setLogs, measurements, checkIns, range],
  );

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      await triggerHaptic("success");
      onToast("Laporan AI disalin.");
    } catch {
      await shareOrDownloadText(
        `batman-laporan-${new Date().toISOString().slice(0, 10)}.md`,
        markdown,
        "text/markdown",
        "Laporan Latihan Batman",
      );
      onToast("Laporan diunduh (.md).");
    }
  };

  const handleExportBackup = async () => {
    const json = await exportFullBackupJson();
    await shareOrDownloadText(
      `batman-backup-${new Date().toISOString().slice(0, 10)}.json`,
      json,
      "application/json",
      "Backup Data Batman",
    );
    onToast("Backup JSON tersimpan.");
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result !== "string") return;
        const res = await importFullBackupJson(reader.result);
        await onReloadAll();
        onToast(`Dipulihkan: ${res.restoredSetLogs} set & ${res.restoredMeasurements} ukuran.`);
      } catch {
        onToast("File backup.json tidak valid.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleShareLatestPhoto = async () => {
    const latest = [...photos].sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!latest) return;
    const res = await fetch(latest.dataUrl);
    const blob = await res.blob();
    const file = new File([blob], `batman-${latest.pose}-${latest.date}.jpg`, {
      type: "image/jpeg",
    });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: `Foto ${latest.pose} (${latest.date})` });
    } else {
      const a = document.createElement("a");
      a.href = latest.dataUrl;
      a.download = file.name;
      a.click();
    }
  };

  return (
    <div className="app-scroll-shell space-y-5">
      <header>
        <h1 className="font-serif-hero text-[34px] leading-none text-white">Laporan</h1>
      </header>

      <div className="surface-ghost grid grid-cols-3 rounded-full p-1 text-xs">
        {(
          [
            [28, "4 Minggu"],
            [84, "12 Minggu"],
            ["all", "Semua"],
          ] as const
        ).map(([val, lbl]) => (
          <button
            key={String(val)}
            type="button"
            onClick={() => setRange(val)}
            className={`rounded-full py-2 font-medium transition ${
              range === val ? "bg-white text-black" : "text-white/55"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <button type="button" onClick={() => void handleCopyMarkdown()} className="glass-btn-primary w-full">
        <Copy size={16} />
        <span>Salin laporan AI</span>
      </button>

      {/* Borderless Collapsible Preview */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-white/50">Pratinjau Markdown</span>
          <button
            type="button"
            onClick={() => setShowFull((v) => !v)}
            className="text-white/75"
          >
            {showFull ? "Ringkas" : "Perluas"}
          </button>
        </div>
        <pre
          className={`surface-ghost no-scrollbar overflow-x-auto whitespace-pre-wrap rounded-2xl p-3.5 font-mono text-[10.5px] leading-relaxed text-white/70 ${
            showFull ? "max-h-[420px]" : "max-h-44"
          } overflow-y-auto`}
        >
          {markdown}
        </pre>
      </div>

      {/* Borderless flat 1-line export & backup rows */}
      <div className="text-[13px]">
        <button
          type="button"
          onClick={() =>
            void shareOrDownloadText(
              `batman-laporan-${new Date().toISOString().slice(0, 10)}.md`,
              markdown,
              "text/markdown",
              "Laporan Latihan Batman",
            )
          }
          className="hairline-b flex w-full items-center justify-between py-3.5 text-white/90"
        >
          <span>Bagikan file Markdown (.md)</span>
          <ChevronRight size={15} className="text-white/35" />
        </button>

        <button
          type="button"
          onClick={() =>
            void shareOrDownloadText(
              "batman-set-logs.csv",
              generateSetLogsCsv(setLogs, EXERCISES_BY_ID),
              "text/csv",
              "CSV Set Latihan",
            )
          }
          className="hairline-b flex w-full items-center justify-between py-3.5 text-white/90"
        >
          <span>Ekspor log set (.csv)</span>
          <ChevronRight size={15} className="text-white/35" />
        </button>

        <button
          type="button"
          onClick={() =>
            void shareOrDownloadText(
              "batman-ukuran.csv",
              generateMeasurementsCsv(measurements),
              "text/csv",
              "CSV Ukuran Tubuh",
            )
          }
          className="hairline-b flex w-full items-center justify-between py-3.5 text-white/90"
        >
          <span>Ekspor ukuran tubuh (.csv)</span>
          <ChevronRight size={15} className="text-white/35" />
        </button>

        <button
          type="button"
          disabled={photos.length === 0}
          onClick={() => void handleShareLatestPhoto()}
          className="hairline-b flex w-full items-center justify-between py-3.5 text-white/90 disabled:opacity-35"
        >
          <span>Bagikan foto progres terbaru</span>
          <ChevronRight size={15} className="text-white/35" />
        </button>

        <button
          type="button"
          onClick={() => void handleExportBackup()}
          className="hairline-b flex w-full items-center justify-between py-3.5 text-white/90"
        >
          <span>Ekspor backup penuh (.json)</span>
          <ChevronRight size={15} className="text-white/35" />
        </button>

        <label className="flex w-full cursor-pointer items-center justify-between py-3.5 text-white/90">
          <span>Pulihkan dari backup.json</span>
          <ChevronRight size={15} className="text-white/35" />
          <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
        </label>
      </div>

      {settings.lastBackupAt && (
        <div className="text-[11px] tabular-nums text-white/35">
          Auto-backup: {new Date(settings.lastBackupAt).toLocaleString("id-ID")}
        </div>
      )}
    </div>
  );
}
