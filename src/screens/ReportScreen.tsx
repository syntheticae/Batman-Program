import { useMemo, useState } from "react";
import { Copy, Download, Share2, Upload } from "lucide-react";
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
      onToast("Laporan AI disalin. Tinggal tempel ke AI favorit lo.");
    } catch {
      await shareOrDownloadText(
        `batman-laporan-${new Date().toISOString().slice(0, 10)}.md`,
        markdown,
        "text/markdown",
        "Laporan Latihan Batman",
      );
      onToast("Laporan diunduh sebagai file Markdown.");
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
    onToast("Backup JSON selesai diekspor.");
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
        onToast(`Dipulihkan: ${res.restoredSetLogs} set & ${res.restoredMeasurements} pengukuran.`);
      } catch {
        onToast("Gagal memulihkan file backup.json.");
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
    <div className="app-scroll-shell space-y-4">
      <header>
        <div className="text-[11px] uppercase tracking-[0.2em] text-white/50">
          100% Lokal · Siap Analisis AI
        </div>
        <h1 className="font-serif-hero text-[34px] leading-none text-white">Laporan</h1>
      </header>

      {/* Range Filter */}
      <div className="liquid-glass grid grid-cols-3 rounded-full p-1 text-xs">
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
              range === val ? "bg-white text-black font-semibold" : "text-white/65"
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Primary Action */}
      <button type="button" onClick={() => void handleCopyMarkdown()} className="glass-btn-primary w-full">
        <Copy size={16} />
        <span>Salin laporan AI (Markdown)</span>
      </button>

      {/* Live Report Preview */}
      <div className="liquid-glass rounded-[22px] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-white">Pratinjau Laporan</span>
          <button
            type="button"
            onClick={() => setShowFull((v) => !v)}
            className="text-white/65 underline"
          >
            {showFull ? "Ringkas" : "Lihat penuh"}
          </button>
        </div>
        <pre
          className={`overflow-x-auto whitespace-pre-wrap font-mono text-[10.5px] leading-relaxed text-white/75 ${
            showFull ? "max-h-[420px]" : "max-h-48"
          } overflow-y-auto rounded-xl bg-black/45 p-3`}
        >
          {markdown}
        </pre>
      </div>

      {/* Format Exports */}
      <div className="grid grid-cols-2 gap-2">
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
          className="glass-btn-quiet text-xs"
        >
          <Share2 size={14} />
          <span>File Markdown</span>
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
          className="glass-btn-quiet text-xs"
        >
          <Download size={14} />
          <span>CSV Set Log</span>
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
          className="glass-btn-quiet text-xs"
        >
          <Download size={14} />
          <span>CSV Ukuran</span>
        </button>
        <button
          type="button"
          disabled={photos.length === 0}
          onClick={() => void handleShareLatestPhoto()}
          className="glass-btn-quiet text-xs disabled:opacity-35"
        >
          <Share2 size={14} />
          <span>Foto Terbaru</span>
        </button>
      </div>

      {/* Backup & Restore */}
      <div className="liquid-glass rounded-[22px] p-4 space-y-3">
        <div>
          <div className="text-xs font-semibold text-white">Backup &amp; Pemulihan Lokal</div>
          <div className="mt-0.5 text-[11px] text-white/55">
            {settings.lastBackupAt
              ? `Auto-backup terakhir: ${new Date(settings.lastBackupAt).toLocaleString("id-ID")}`
              : "Auto-backup berjalan otomatis tiap selesai sesi atau ukur."}
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="glass-btn-quiet flex-1 whitespace-nowrap px-3 text-[11.5px]"
          >
            <Download size={14} className="shrink-0" />
            <span>Ekspor JSON</span>
          </button>
          <label className="glass-btn-quiet flex-1 cursor-pointer whitespace-nowrap px-3 text-[11.5px]">
            <Upload size={14} className="shrink-0" />
            <span>Pulihkan file</span>
            <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
          </label>
        </div>
      </div>
    </div>
  );
}
