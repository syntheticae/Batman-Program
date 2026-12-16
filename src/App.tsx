import { useCallback, useEffect, useState } from "react";
import type {
  AppSettings,
  CheckIn,
  ExerciseSwap,
  Measurement,
  ProgressPhoto,
  Session,
  SetLog,
} from "@/types/domain";
import { batmanDb, ensureSeeded } from "@/db/batmanDb";
import { runAutoBackup } from "@/db/backup";
import { GlassTabBar, type PrimaryTab } from "@/components/GlassTabBar";
import { CustomSessionSheet } from "@/components/CustomSessionSheet";
import { OnboardingScreen } from "@/screens/OnboardingScreen";
import { TodayScreen } from "@/screens/TodayScreen";
import { WorkoutScreen } from "@/screens/WorkoutScreen";
import { ProgramScreen } from "@/screens/ProgramScreen";
import { ProgressScreen } from "@/screens/ProgressScreen";
import { ReportScreen } from "@/screens/ReportScreen";
import { PoseLabScreen } from "@/screens/PoseLabScreen";
import { StudioScreen } from "@/screens/StudioScreen";
import { BASE_PROGRAM_DAYS } from "@/data/program";

export function App() {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [swaps, setSwaps] = useState<ExerciseSwap[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [setLogs, setSetLogs] = useState<SetLog[]>([]);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);

  const [activeTab, setActiveTab] = useState<PrimaryTab>("today");
  const [activeWorkoutDayId, setActiveWorkoutDayId] = useState<string | null>(null);
  const [activeWorkoutDate, setActiveWorkoutDate] = useState<string | undefined>(undefined);
  const [customLogState, setCustomLogState] = useState<{ open: boolean; defaultDayId: string }>({
    open: false,
    defaultDayId: "sen",
  });
  const [poseLabOpen, setPoseLabOpen] = useState(() => window.location.hash === "#/pose-lab");
  const [onboardingPreview, setOnboardingPreview] = useState(
    () => window.location.hash === "#/onboarding",
  );
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  const loadAll = useCallback(async () => {
    const s = await ensureSeeded();
    const [sw, sess, logs, ms, ph, chks] = await Promise.all([
      batmanDb.exerciseSwaps.toArray(),
      batmanDb.sessions.toArray(),
      batmanDb.setLogs.toArray(),
      batmanDb.measurements.toArray(),
      batmanDb.photos.toArray(),
      batmanDb.checkIns.toArray(),
    ]);
    setSettings(s);
    setSwaps(sw);
    setSessions(sess);
    setSetLogs(logs);
    setMeasurements(ms);
    setPhotos(ph);
    setCheckIns(chks);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
    const onHash = () => {
      setPoseLabOpen(window.location.hash === "#/pose-lab");
      setOnboardingPreview(window.location.hash === "#/onboarding");
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [loadAll]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [activeTab, activeWorkoutDayId, poseLabOpen]);

  const permanentSwaps = swaps.filter((s) => s.scope === "permanent");

  const handleCompleteOnboarding = async (nextSettings: AppSettings, initialChestCm?: number) => {
    await batmanDb.settings.put(nextSettings);
    if (initialChestCm) {
      await batmanDb.measurements.update("seed-2026-12-12", {
        chestCm: initialChestCm,
        chestIn: Math.round((initialChestCm / 2.54) * 100) / 100,
      });
    }
    await runAutoBackup();
    await loadAll();
  };

  const handleSaveCheckIn = async (chk: CheckIn) => {
    await batmanDb.checkIns.put(chk);
    await loadAll();
    showToast("Check-in harian tersimpan.");
  };

  const handleFinishSession = async (payload: {
    session: Session;
    newLogs: SetLog[];
    newSwaps: ExerciseSwap[];
  }) => {
    await batmanDb.sessions.put(payload.session);
    if (payload.newLogs.length) await batmanDb.setLogs.bulkPut(payload.newLogs);
    if (payload.newSwaps.length) await batmanDb.exerciseSwaps.bulkPut(payload.newSwaps);
    if (settings?.scheduleMode === "cycle") {
      const doneIdx = BASE_PROGRAM_DAYS.findIndex((d) => d.id === payload.session.dayId);
      const nextIdx =
        doneIdx >= 0
          ? (doneIdx + 1) % BASE_PROGRAM_DAYS.length
          : ((settings.cycleDayIndex ?? 0) + 1) % BASE_PROGRAM_DAYS.length;
      await batmanDb.settings.put({ ...settings, cycleDayIndex: nextIdx });
    }
    await runAutoBackup();
    setActiveWorkoutDayId(null);
    setActiveWorkoutDate(undefined);
    await loadAll();
    showToast("Sesi latihan tersimpan & ter-backup.");
  };

  const handleSaveCustomSession = async (payload: { session: Session; newLogs: SetLog[] }) => {
    await batmanDb.sessions.put(payload.session);
    if (payload.newLogs.length) await batmanDb.setLogs.bulkPut(payload.newLogs);
    await runAutoBackup();
    await loadAll();
    showToast(`Sesi ${payload.session.date} disimpan ke riwayat.`);
  };

  const handleDeleteSession = async (sessionId: string) => {
    await batmanDb.sessions.delete(sessionId);
    await batmanDb.setLogs.where("sessionId").equals(sessionId).delete();
    await runAutoBackup();
    await loadAll();
    showToast("Sesi dihapus dari riwayat.");
  };

  const handleCompleteRecovery = async (dayId: string, note: string) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    await batmanDb.sessions.put({
      id: `rec-${todayIso}-${dayId}`,
      date: todayIso,
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      dayId,
      dayTitle: "Pemulihan Aktif",
      durationSec: 1800,
      blockPhase: settings?.activeBlock ?? "fondasi",
      completed: true,
      notes: note,
    });
    if (settings?.scheduleMode === "cycle") {
      const doneIdx = BASE_PROGRAM_DAYS.findIndex((d) => d.id === dayId);
      const nextIdx =
        doneIdx >= 0
          ? (doneIdx + 1) % BASE_PROGRAM_DAYS.length
          : ((settings.cycleDayIndex ?? 0) + 1) % BASE_PROGRAM_DAYS.length;
      await batmanDb.settings.put({ ...settings, cycleDayIndex: nextIdx });
    }
    await runAutoBackup();
    await loadAll();
    showToast("Pemulihan aktif hari ini dicatat.");
  };

  const handleUpdateSettings = async (next: AppSettings) => {
    await batmanDb.settings.put(next);
    await runAutoBackup();
    await loadAll();
    showToast("Pengaturan alat diperbarui.");
  };

  const handleSaveSwap = async (swap: ExerciseSwap) => {
    await batmanDb.exerciseSwaps.put(swap);
    await runAutoBackup();
    await loadAll();
    showToast("Gerakan utama diperbarui.");
  };

  const handleAddMeasurement = async (m: Measurement) => {
    await batmanDb.measurements.put(m);
    await runAutoBackup();
    await loadAll();
    showToast("Ukuran tubuh tercatat.");
  };

  const handleAddPhoto = async (p: ProgressPhoto) => {
    await batmanDb.photos.put(p);
    await loadAll();
    showToast("Foto progres tersimpan.");
  };

  const handleDeletePhoto = async (id: string) => {
    await batmanDb.photos.delete(id);
    await loadAll();
  };

  if (loading || !settings) {
    return (
      <div className="ambient-canvas flex items-center justify-center">
        <span className="font-serif-hero text-3xl text-white">Batman</span>
      </div>
    );
  }

  return (
    <>
      <div className="ambient-canvas" aria-hidden="true" />

      {poseLabOpen ? (
        <PoseLabScreen
          onBack={() => {
            window.location.hash = "";
            setPoseLabOpen(false);
          }}
        />
      ) : !settings.onboarded || onboardingPreview ? (
        <OnboardingScreen
          settings={settings}
          onComplete={async (next, chest) => {
            await handleCompleteOnboarding(next, chest);
            if (onboardingPreview) {
              window.location.hash = "";
              setOnboardingPreview(false);
            }
          }}
        />
      ) : activeWorkoutDayId ? (
        <WorkoutScreen
          dayId={activeWorkoutDayId}
          sessionDate={activeWorkoutDate}
          settings={settings}
          permanentSwaps={permanentSwaps}
          historicalLogs={setLogs}
          onFinishSession={handleFinishSession}
          onCancel={() => {
            setActiveWorkoutDayId(null);
            setActiveWorkoutDate(undefined);
          }}
        />
      ) : (
        <>
          {activeTab === "today" && (
            <TodayScreen
              settings={settings}
              permanentSwaps={permanentSwaps}
              sessions={sessions}
              setLogs={setLogs}
              measurements={measurements}
              checkIns={checkIns}
              onStartWorkout={(id, dateIso) => {
                setActiveWorkoutDate(dateIso);
                setActiveWorkoutDayId(id);
              }}
              onOpenCustomLog={(defaultDayId) => setCustomLogState({ open: true, defaultDayId })}
              onUpdateSettings={handleUpdateSettings}
              onSaveCheckIn={handleSaveCheckIn}
              onCompleteRecovery={handleCompleteRecovery}
            />
          )}
          {activeTab === "program" && (
            <ProgramScreen
              settings={settings}
              permanentSwaps={permanentSwaps}
              onUpdateSettings={handleUpdateSettings}
              onSaveSwap={handleSaveSwap}
              onOpenPoseLab={() => setActiveTab("studio")}
            />
          )}
          {activeTab === "studio" && <StudioScreen settings={settings} />}
          {activeTab === "progress" && (
            <ProgressScreen
              settings={settings}
              measurements={measurements}
              sessions={sessions}
              setLogs={setLogs}
              photos={photos}
              onAddMeasurement={handleAddMeasurement}
              onAddPhoto={handleAddPhoto}
              onDeletePhoto={handleDeletePhoto}
              onOpenCustomLog={() => setCustomLogState({ open: true, defaultDayId: "sen" })}
              onDeleteSession={handleDeleteSession}
            />
          )}
          {activeTab === "report" && (
            <ReportScreen
              settings={settings}
              swaps={swaps}
              sessions={sessions}
              setLogs={setLogs}
              measurements={measurements}
              checkIns={checkIns}
              photos={photos}
              onReloadAll={loadAll}
              onToast={showToast}
            />
          )}
          <GlassTabBar activeTab={activeTab} onSelect={setActiveTab} />

          <CustomSessionSheet
            open={customLogState.open}
            onClose={() => setCustomLogState((s) => ({ ...s, open: false }))}
            defaultDayId={customLogState.defaultDayId}
            settings={settings}
            permanentSwaps={permanentSwaps}
            historicalLogs={setLogs}
            onSaveCustomSession={handleSaveCustomSession}
            onStartGuidedOnDate={(dayId, dateIso) => {
              setActiveWorkoutDate(dateIso);
              setActiveWorkoutDayId(dayId);
            }}
          />
        </>
      )}

      {toast && (
        <div
          role="status"
          className="glass-floating fixed top-[var(--top-inset)] left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-xs font-medium text-white"
        >
          {toast}
        </div>
      )}
    </>
  );
}

export default App;
