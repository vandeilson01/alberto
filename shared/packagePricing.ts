export type PackageType = "unidade" | "meia_caixa" | "caixa";

export function packageUnits(type: PackageType, unitsPerPackage = 24): number {
  if (type === "unidade") return 1;
  if (type === "meia_caixa") return 12;
  return [4, 6, 8, 12, 24].includes(unitsPerPackage) ? unitsPerPackage : 24;
}

export function packagePrice(type: PackageType, unitPriceCents: number, boxPriceCents: number): number {
  return type === "caixa" ? boxPriceCents : type === "meia_caixa" ? Math.round(boxPriceCents / 2) : unitPriceCents;
}
