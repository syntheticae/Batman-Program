# Batman Personal V-Taper Workout App — Implementation Plan

> **Status:** Approved by user (Native execution, 2026-12-16)
> **Workspace:** `d:\Project\Batman` (`com.syntheticae.batman`)
> **Platform:** PWA (Safari iOS offline-first) + Capacitor 8 iOS (TestFlight internal only, GitHub Actions `xcode-27`)

## Global Constraints
- **100% Free & Offline-First:** No server, no account, no paid AI API. All data stored locally in IndexedDB (`Dexie`) + JSON/CSV backup & export.
- **Monochrome Liquid Glass (iOS 26 style):** Black/white/neutral-gray gradients only (`#050505`–`#ffffff`). Zero color accents (no pink/blue/green/amber/red). Frosted glass with `-webkit-backdrop-filter`, 1px specular rim (`::before`), bright luminous glass primary CTA, 4-tab floating glass bar with sliding lens pill, dark mode default, `safe-area` insets, and `prefers-reduced-motion` compliance.
- **Typography & Copy:** `Instrument Serif` (bundled offline TTF) for headings & hero numbers; `SF Pro` system stack for UI controls; Indonesian imperative copy (`"Mulai latihan"`, `"Selesai set"`, `"Ganti gerakan"`, `"Simpan sesi"`).
- **Exact Equipment & Plate/Handle Accounting:**
  - 20 KG adjustable set: `4x2 kg`, `4x1.5 kg`, `4x1.25 kg` plates (19 kg total), `2x bar halter 40 cm`, `4x mur` (2 mur counted with each handle), `1x batang penghubung 40 cm` (short barbell mode).
  - Fixed pair: `2x 3 kg` dumbbells. Pull-up bar: already owned. No bench assumed.
  - First-run asks for `handleWithCollarsKg` (with `"Belum ditimbang (estimasi 0,5 kg)"` option). Every `SetLog` stores `plateKg` and `handleKg` separately, UI renders `Total` prominently + breakdown underneath, and progression ladder stays strictly plate-based.
- **Biomechanically Equivalent Multi-Option Swap System:**
  - Zero-bench defaults (horizontal pull default = Staggered-Stance One-Arm DB Row / tumpuan lutut; Overhead Triceps Extension flagged uncomfortable and replaced by Triceps Kickback + Floor DB Skull Crusher + Diamond Push-up).
  - 2–4 equivalent alternatives per slot, 1-tap swap (`Sesi ini saja` / `Jadikan utama`) + reason logging for the AI report.
- **Anthropometry:** Inches input (`0.25 in` step) with `cm` toggle, stored in `cm` & `in`. Shoulder width (linear) and waist circumference displayed as **strictly separate trends** (never as a ratio).

## Verification Strategy & Review Focus
1. **Handle weight mutation invariance:** Updating `handleWithCollarsKg` preserves historical `SetLog.plateKg` & `handleKg` and never triggers false PRs.
2. **Large plate gap (`7,0 -> 9,5 kg`):** `progression.ts` suggests tempo bridge (3–4s eccentric) or `+2` reps before jumping plate.
3. **Mid-session exercise swap:** Switches valid plate ladder without dropping completed sets; records swap & reason in AI report.
4. **Backup / Restore round-trip:** `backup.json` export & import restores all tables cleanly without duplicating IDs.
5. **Reduced motion & WebGL lifecycle:** `ExerciseStage3D` stops continuous loop under `prefers-reduced-motion: reduce`, provides `Awal`/`Puncak` pose toggle, and disposes WebGL resources cleanly.
