import { describe, expect, it } from "vitest";
import { packagePrice, packageUnits } from "../../shared/packagePricing";

describe("preço e estoque por embalagem", () => {
  it("meia caixa consome 12 unidades e custa metade da caixa cadastrada", () => {
    expect(packageUnits("meia_caixa")).toBe(12);
    expect(packagePrice("meia_caixa", 800, 17000)).toBe(8500);
  });
  it("mantém preço cadastrado para unidade e caixa", () => {
    expect(packageUnits("unidade")).toBe(1);
    expect(packageUnits("caixa")).toBe(24);
    expect(packagePrice("unidade", 800, 17000)).toBe(800);
    expect(packagePrice("caixa", 800, 17000)).toBe(17000);
  });
});

describe("tamanhos aceitos de caixa", () => {
  it.each([24, 12, 8, 6, 4])("consome %i unidades por caixa", size => {
    expect(packageUnits("caixa", size)).toBe(size);
    expect(packageUnits("caixa", size) * 0.5).toBe(size / 2);
  });
});
