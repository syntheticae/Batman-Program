import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { KeepAwake } from "@capacitor-community/keep-awake";
import { LocalNotifications } from "@capacitor/local-notifications";

let wakeLockSentinel: WakeLockSentinel | null = null;
const REST_NOTIF_ID = 2601;
const MEASURE_REMINDER_NOTIF_ID = 2602;

export async function triggerHaptic(
  type: "light" | "medium" | "success" | "selection",
): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(type === "success" ? [15, 40, 20] : 10);
      } catch {
        // ignore unsupported browser vibration
      }
    }
    return;
  }
  try {
    if (type === "selection") await Haptics.selectionChanged();
    else if (type === "success")
      await Haptics.notification({ type: NotificationType.Success });
    else if (type === "medium")
      await Haptics.impact({ style: ImpactStyle.Medium });
    else await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // ignore native haptic error
  }
}

export async function setKeepAwake(enabled: boolean): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      if (enabled) await KeepAwake.keepAwake();
      else await KeepAwake.allowSleep();
    } catch {
      // ignore
    }
    return;
  }
  try {
    if (enabled && "wakeLock" in navigator) {
      wakeLockSentinel = await navigator.wakeLock.request("screen");
    } else if (!enabled && wakeLockSentinel) {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
    }
  } catch {
    // ignore wake lock denial
  }
}

export function playToneChime(freq = 660, durationMs = 180): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, durationMs + 100);
  } catch {
    // ignore audio block
  }
}

export async function scheduleRestNotification(seconds: number): Promise<void> {
  if (!Capacitor.isNativePlatform() || seconds <= 3) return;
  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== "granted") return;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: REST_NOTIF_ID,
          title: "Batman · Istirahat selesai",
          body: "Lanjut ke set berikutnya.",
          schedule: { at: new Date(Date.now() + seconds * 1000) },
        },
      ],
    });
  } catch {
    // ignore
  }
}

export async function cancelRestNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIF_ID }] });
  } catch {
    // ignore
  }
}

export async function scheduleWeeklyMeasureReminder(enabled: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: MEASURE_REMINDER_NOTIF_ID }] });
    if (!enabled) return;
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== "granted") return;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: MEASURE_REMINDER_NOTIF_ID,
          title: "Batman · Ukur pagi mingguan",
          body: "Ukur pinggang, bahu, dan lengan sebelum makan pagi.",
          schedule: { on: { weekday: 1, hour: 7, minute: 0 }, repeats: true },
        },
      ],
    });
  } catch {
    // ignore
  }
}

export async function shareOrDownloadText(
  filename: string,
  content: string,
  mimeType: string,
  title: string,
): Promise<"shared" | "downloaded" | "copied"> {
  if (Capacitor.isNativePlatform()) {
    try {
      const written = await Filesystem.writeFile({
        path: `Batman/${filename}`,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      await Share.share({ title, url: written.uri });
      return "shared";
    } catch {
      // fall through to web fallback
    }
  }

  if (typeof navigator !== "undefined" && "share" in navigator && /iPhone|iPad/i.test(navigator.userAgent)) {
    try {
      const file = new File([content], filename, { type: mimeType });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title, files: [file] });
        return "shared";
      }
    } catch {
      // fallback to download
    }
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}

export async function writeAutoBackupFile(json: string, dateIso?: string): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Filesystem.writeFile({
        path: "Batman/backup-latest.json",
        data: json,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      if (dateIso) {
        await Filesystem.writeFile({
          path: `Batman/backup-${dateIso}.json`,
          data: json,
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
          recursive: true,
        });
        try {
          const listing = await Filesystem.readdir({
            path: "Batman",
            directory: Directory.Documents,
          });
          const dated = listing.files
            .map((f) => f.name)
            .filter((name) => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(name))
            .sort()
            .reverse();
          for (const stale of dated.slice(7)) {
            await Filesystem.deleteFile({
              path: `Batman/${stale}`,
              directory: Directory.Documents,
            });
          }
        } catch {
          // best-effort rolling rotation
        }
      }
      return true;
    }
    localStorage.setItem("batman.autobackup.v1", json);
    return true;
  } catch {
    return false;
  }
}
