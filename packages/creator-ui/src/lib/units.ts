/** Weights shown in the person's chosen units (the rules are in ounces and pounds; metric is display only). */
import { formatMass } from "@blackbox/engines";
import { settings } from "./settings.svelte";

const KG_PER_OZ = 0.028349523125;

export function fmtMass(oz: number): string {
  if (settings.units === "us") return formatMass(oz);
  const kg = oz * KG_PER_OZ;
  return kg >= 1 ? `${Math.round(kg * 100) / 100} kg` : `${Math.round(kg * 1000)} g`;
}
