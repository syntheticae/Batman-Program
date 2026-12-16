import { describe, expect, it } from "vitest";
import {
  computeRemainingSec,
  formatShortDateId,
  getLocalWeekDates,
  localIso,
  offsetLocalIso,
} from "./date";

describe("local date & timestamp timer utilities", () => {
  it("formats local calendar dates using local year/month/day instead of UTC", () => {
    // Construct a local 00:30 AM date; in UTC+7 this is the previous UTC date!
    const earlyMorningLocal = new Date(2026, 11, 17, 0, 30, 0);
    expect(localIso(earlyMorningLocal)).toBe("2026-12-17");

    // In positive UTC offsets (like WIB +07:00), UTC slice would disagree with localIso
    if (earlyMorningLocal.getTimezoneOffset() < 0) {
      expect(earlyMorningLocal.toISOString().slice(0, 10)).toBe("2026-12-16");
      expect(localIso(earlyMorningLocal)).not.toBe(earlyMorningLocal.toISOString().slice(0, 10));
    }
  });

  it("offsets local dates across month boundaries cleanly", () => {
    const dec1 = new Date(2026, 11, 1, 5, 0, 0);
    expect(offsetLocalIso(-1, dec1)).toBe("2026-11-30");
    expect(formatShortDateId("2026-12-20")).toBe("20 Des");
  });

  it("returns 7 Monday..Sunday local week entries with exactly one today", () => {
    const wed = new Date(2026, 11, 16, 18, 0, 0);
    const week = getLocalWeekDates(wed);
    expect(week).toHaveLength(7);
    expect(week[0].iso).toBe("2026-12-14");
    expect(week[2].iso).toBe("2026-12-16");
    expect(week[2].isToday).toBe(true);
    expect(week[6].iso).toBe("2026-12-20");
    expect(week[6].isFuture).toBe(true);
  });

  it("computes remaining countdown seconds accurately after background/screen-lock jump", () => {
    const start = 1_700_000_000_000;
    const endsAt = start + 90_000;
    // Simulate 53.2 seconds spent with screen locked
    expect(computeRemainingSec(endsAt, start + 53_200)).toBe(37);
    // Simulate returning after timer expired
    expect(computeRemainingSec(endsAt, start + 120_000)).toBe(0);
  });
});
