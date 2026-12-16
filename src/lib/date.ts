const MONTHS_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/**
 * Returns local calendar date as YYYY-MM-DD (never UTC).
 * Prevents 00:00-06:59 WIB workouts from being logged as yesterday.
 */
export function localIso(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Returns local YYYY-MM-DD shifted by deltaDays (negative = past, positive = future).
 */
export function offsetLocalIso(deltaDays: number, base: Date = new Date()): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
  return localIso(d);
}

/**
 * Formats a YYYY-MM-DD string into short Indonesian date (e.g., "20 Des").
 */
export function formatShortDateId(iso: string): string {
  const [, mStr, dStr] = iso.split("-");
  const mIdx = Number(mStr) - 1;
  const day = Number(dStr);
  if (!Number.isFinite(day) || mIdx < 0 || mIdx > 11) return iso;
  return `${day} ${MONTHS_SHORT_ID[mIdx]}`;
}

/**
 * Returns the upcoming Sunday (or today if Sunday) for weekly morning check-in.
 */
export function nextSundayInfo(base: Date = new Date()): { iso: string; label: string } {
  const dow = base.getDay(); // 0 = Sunday
  const delta = dow === 0 ? 7 : 7 - dow;
  const iso = offsetLocalIso(delta, base);
  return { iso, label: `Minggu ${formatShortDateId(iso)}` };
}

/**
 * Formats elapsed time since an ISO timestamp concisely in Indonesian.
 */
export function formatRelativeAgeId(isoTimestamp: string, nowMs = Date.now()): string {
  const diffMin = Math.max(0, Math.round((nowMs - new Date(isoTimestamp).getTime()) / 60000));
  if (diffMin < 1) return "baru saja";
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `${hrs} jam lalu`;
  const days = Math.floor(hrs / 24);
  return `${days} hr lalu`;
}

/**
 * Computes timestamp-based countdown seconds remaining (survives iOS screen lock/background).
 */
export function computeRemainingSec(endsAtMs: number | undefined, nowMs = Date.now()): number {
  if (!endsAtMs) return 0;
  return Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000));
}

/**
 * Returns local calendar week Monday..Sunday (7 ISO dates) containing `base`.
 */
export function getLocalWeekDates(base: Date = new Date()): {
  iso: string;
  shortLabel: string;
  dayId: string;
  isToday: boolean;
  isFuture: boolean;
}[] {
  const todayIso = localIso(base);
  const dow = base.getDay(); // 0=Sun, 1=Mon..6=Sat
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const meta = [
    { shortLabel: "S", dayId: "sen" },
    { shortLabel: "S", dayId: "sel" },
    { shortLabel: "R", dayId: "rab" },
    { shortLabel: "K", dayId: "kam" },
    { shortLabel: "J", dayId: "jum" },
    { shortLabel: "S", dayId: "sab" },
    { shortLabel: "M", dayId: "min" },
  ];
  return meta.map((m, i) => {
    const iso = offsetLocalIso(mondayOffset + i, base);
    return {
      iso,
      shortLabel: m.shortLabel,
      dayId: m.dayId,
      isToday: iso === todayIso,
      isFuture: iso > todayIso,
    };
  });
}
