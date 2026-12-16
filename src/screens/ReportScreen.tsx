import { useMemo, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { ChevronDown, ChevronRight, Copy, ShieldCheck } from "lucide-react";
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
import {
  exportFullBackupJson,
  exportPhotosBackupJson,
  importFullBackupJson,
} from "@/db/batmanDb";
import { formatShortDateId, localIso, offsetLocalIso } from "@/lib/date";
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
  const [showPreview, setShowPreview] = useState(false);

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

  const buildInfo = useMemo(() => {
    const builtAt =
      typeof __BUILD_TIME__ === "string" ? new Date(__BUILD_TIME__) : new Date();
    const expiryIso = offsetLocalIso(90, builtAt);
    const daysLeft = Math.max(
      0,
      Math.ceil((builtAt.getTime() + 90 * 86400 * 1000 - Date.now()) / 86400000),
    );
    return { expiryLabel: formatShortDateId(expiryIso), daysLeft };
  }, []);

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      await triggerHaptic("success");
      onToast("Laporan AI disalin.");
    } catch {
      await shareOrDownloadText(
        `batman-laporan-${localIso()}.md`,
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
      `batman-backup-${localIso()}.json`,
      json,
      "application/json",
      "Backup Data Batman",
    );
    onToast("Backup JSON tersimpan.");
  };

  const handleExportPhotosBackup = async () => {
    const json = await exportPhotosBackupJson();
    await shareOrDownloadText(
      `batman-backup-photos-${localIso()}.json`,
      json,
      "application/json",
      "Backup Foto Progres Batman",
    );
    onToast(`Backup ${photos.length} foto tersimpan.`);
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
        if (res.restoredPhotos > 0 && res.restoredSetLogs === 0) {
          onToast(`Dipulihkan: ${res.restoredPhotos} foto progres.`);
        } else {
          onToast(
            `Dipulihkan: ${res.restoredSetLogs} set, ${res.restoredMeasurements} ukuran${
              res.restoredPhotos > 0 ? `, ${res.restoredPhotos} foto` : ""
            }.`,
          );
        }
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

      <div className="segmented-track grid-cols-3 text-xs">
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
            className={`segmented-btn hit-44 ${range === val ? "segmented-btn-active" : ""}`}
          >
            {lbl}
          </button>
        ))}
      </div>

      <button type="button" onClick={() => void handleCopyMarkdown()} className="glass-btn-primary w-full">
        <Copy size={16} />
        <span>Salin laporan AI</span>
      </button>

      {/* Data Health & TestFlight 90-day Expiry Card */}
      <div className="surface-ghost rounded-2xl p-3.5 space-y-2.5 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 font-semibold text-white">
              <ShieldCheck size={14} className="text-white/80" />
              <span>Kesehatan data</span>
            </div>
            <div className="tabular-nums text-white/60">
              {settings.lastBackupAt
                ? `Backup terakhir · ${new Date(settings.lastBackupAt).toLocaleString("id-ID", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`
                : "Belum ada auto-backup"}
              {Capacitor.isNativePlatform() ? " · terlihat di Files › Batman" : ""}
            </div>
            <div className="tabular-nums text-white/55">
              Build TestFlight kedaluwarsa ±{buildInfo.expiryLabel} ({buildInfo.daysLeft} hari lagi)
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="pill-machined hit-44 shrink-0 rounded-xl px-3 py-2 text-xs font-semibold text-white"
          >
            Ekspor
          </button>
        </div>
      </div>

      {/* Minimalist Default-Hidden Markdown Preview Toggle */}
      <div className="text-[13px]">
        <button
          type="button"
          aria-expanded={showPreview}
          onClick={() => setShowPreview((v) => !v)}
          className="hairline-b flex min-h-[46px] w-full items-center justify-between py-3 text-white/90"
        >
          <span>Pratinjau Markdown</span>
          <span className="inline-flex items-center gap-1.5 text-xs text-white/55">
            <span>{showPreview ? "Sembunyikan" : "Tampilkan"}</span>
            <ChevronDown
              size={15}
              className={`text-white/45 transition-transform ${showPreview ? "rotate-180" : ""}`}
            />
          </span>
        </button>

        {showPreview && (
          <pre className="no-scrollbar mt-2.5 max-h-64 overflow-x-auto overflow-y-auto whitespace-pre-wrap rounded-2xl bg-white/[0.03] p-3.5 font-mono text-[11.5px] leading-relaxed text-white/70">
            {markdown}
          </pre>
        )}
      </div>

      {/* Borderless flat 1-line export & backup rows */}
      <div className="text-[13px]">
        <button
          type="button"
          onClick={() =>
            void shareOrDownloadText(
              `batman-laporan-${localIso()}.md`,
              markdown,
              "text/markdown",
              "Laporan Latihan Batman",
            )
          }
          className="hairline-b flex min-h-[46px] w-full items-center justify-between py-3 text-white/90"
        >
          <span>Bagikan file Markdown (.md)</span>
          <ChevronRight size={15} className="text-white/45" />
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
          className="hairline-b flex min-h-[46px] w-full items-center justify-between py-3 text-white/90"
        >
          <span>Ekspor log set (.csv)</span>
          <ChevronRight size={15} className="text-white/45" />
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
          className="hairline-b flex min-h-[46px] w-full items-center justify-between py-3 text-white/90"
        >
          <span>Ekspor ukuran tubuh (.csv)</span>
          <ChevronRight size={15} className="text-white/45" />
        </button>

        <button
          type="button"
          disabled={photos.length === 0}
          onClick={() => void handleShareLatestPhoto()}
          className="hairline-b flex min-h-[46px] w-full items-center justify-between py-3 text-white/90 disabled:opacity-40"
        >
          <span>Bagikan foto progres terbaru</span>
          <ChevronRight size={15} className="text-white/45" />
        </button>

        <button
          type="button"
          onClick={() => void handleExportBackup()}
          className="hairline-b flex min-h-[46px] w-full items-center justify-between py-3 text-white/90"
        >
          <span>Ekspor backup data (.json)</span>
          <ChevronRight size={15} className="text-white/45" />
        </button>

        <button
          type="button"
          disabled={photos.length === 0}
          onClick={() => void handleExportPhotosBackup()}
          className="hairline-b flex min-h-[46px] w-full items-center justify-between py-3 text-white/90 disabled:opacity-40"
        >
          <span>Ekspor backup foto terpisah ({photos.length})</span>
          <ChevronRight size={15} className="text-white/45" />
        </button>

        <label className="flex min-h-[46px] w-full cursor-pointer items-center justify-between py-3 text-white/90">
          <span>Pulihkan data / foto (.json)</span>
          <ChevronRight size={15} className="text-white/45" />
          <input type="file" accept="application/json" onChange={handleRestoreFile} className="hidden" />
        </label>
      </div>
    </div>
  );
}
