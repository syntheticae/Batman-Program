import type { Exercise } from "@/types/domain";
import { PUSH_EXERCISES } from "./exercisesPush";
import { PULL_ARM_LEG_EXERCISES } from "./exercisesPullArmsLegs";

export const EXERCISES: Exercise[] = [
  ...PUSH_EXERCISES,
  ...PULL_ARM_LEG_EXERCISES,
];

export const EXERCISES_BY_ID: Record<string, Exercise> = Object.fromEntries(
  EXERCISES.map((ex) => [ex.id, ex]),
);

export function getAlternativesForSlot(slotId: string): Exercise[] {
  return EXERCISES.filter((ex) => ex.slotId === slotId);
}
