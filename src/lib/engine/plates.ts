import type { EquipmentConfig, EquipmentMode } from "@/types/domain";

export interface PlateStep {
  plateKg: number;
  handleKg: number;
  totalKg: number;
  platesPerSide: number[];
  mode: EquipmentMode;
  label: string;
  recipeText: string;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function formatWeightId(kg: number): string {
  const r = round2(kg);
  const str = Number.isInteger(r) ? String(r) : String(r).replace(".", ",");
  return `${str} kg`;
}

function enumerateSleeveCombos(
  inv: Record<number, number>,
  sleevesNeeded: number,
  maxPlatesPerSleeve: number,
): number[][] {
  const denoms = [2, 1.5, 1.25] as const;
  const maxEach = denoms.map((d) => Math.floor((inv[d] ?? 0) / sleevesNeeded));
  const bestBySum = new Map<number, number[]>();

  for (let a = 0; a <= maxEach[0]; a++) {
    for (let b = 0; b <= maxEach[1]; b++) {
      for (let c = 0; c <= maxEach[2]; c++) {
        const count = a + b + c;
        if (count === 0 || count > maxPlatesPerSleeve) continue;
        const sideSum = round2(a * 2 + b * 1.5 + c * 1.25);
        const plates: number[] = [
          ...Array<number>(a).fill(2),
          ...Array<number>(b).fill(1.5),
          ...Array<number>(c).fill(1.25),
        ];
        const existing = bestBySum.get(sideSum);
        if (!existing || plates.length < existing.length) {
          bestBySum.set(sideSum, plates);
        }
      }
    }
  }

  return Array.from(bestBySum.entries())
    .sort((x, y) => x[0] - y[0])
    .map(([, plates]) => plates);
}

function formatRecipe(platesPerSide: number[]): string {
  if (platesPerSide.length === 0) return "Tanpa plat";
  const parts = platesPerSide.map((p) =>
    Number.isInteger(p) ? String(p) : String(p).replace(".", ","),
  );
  return `${parts.join(" + ")} / sisi`;
}

export function getPlateLadder(
  mode: EquipmentMode,
  equipment: EquipmentConfig,
): PlateStep[] {
  if (mode === "bodyweight") {
    return [
      {
        plateKg: 0,
        handleKg: 0,
        totalKg: 0,
        platesPerSide: [],
        mode,
        label: "Berat badan",
        recipeText: "Tanpa beban tambahan",
      },
    ];
  }

  if (mode === "fixed_pair") {
    const weights = equipment.fixedDumbbellsKg.length ? equipment.fixedDumbbellsKg : [3];
    return [...weights]
      .sort((a, b) => a - b)
      .map((w) => ({
        plateKg: round2(w),
        handleKg: 0,
        totalKg: round2(w),
        platesPerSide: [],
        mode,
        label: `${formatWeightId(w)} tetap`,
        recipeText: `Sepasang dumbbell ${formatWeightId(w)}`,
      }));
  }

  const sleeves = mode === "adjustable_pair" ? 4 : 2;
  const combos = enumerateSleeveCombos(
    equipment.plateInventory,
    sleeves,
    equipment.maxPlatesPerSleeve || 3,
  );
  const handleKg =
    mode === "short_barbell"
      ? round2(2 * equipment.handleWithCollarsKg + equipment.connectorRodKg)
      : round2(equipment.handleWithCollarsKg);

  return combos.map((platesPerSide) => {
    const plateKg = round2(2 * platesPerSide.reduce((s, p) => s + p, 0));
    const totalKg = round2(plateKg + handleKg);
    return {
      plateKg,
      handleKg,
      totalKg,
      platesPerSide,
      mode,
      label: formatWeightId(totalKg),
      recipeText: formatRecipe(platesPerSide),
    };
  });
}

export function findClosestPlateStep(
  plateKg: number,
  ladder: PlateStep[],
): PlateStep {
  if (ladder.length === 0) {
    throw new Error("Plate ladder kosong");
  }
  return ladder.reduce((best, cur) =>
    Math.abs(cur.plateKg - plateKg) < Math.abs(best.plateKg - plateKg) ? cur : best,
  );
}

export function getNextPlateStep(
  currentPlateKg: number,
  ladder: PlateStep[],
): PlateStep | null {
  return ladder.find((s) => s.plateKg > currentPlateKg + 0.001) ?? null;
}

export function getPrevPlateStep(
  currentPlateKg: number,
  ladder: PlateStep[],
): PlateStep | null {
  for (let i = ladder.length - 1; i >= 0; i--) {
    if (ladder[i].plateKg < currentPlateKg - 0.001) return ladder[i];
  }
  return null;
}
