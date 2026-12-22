import { describe, expect, it } from "vitest";

import { formatearPrima, nombreCompania } from "./resultado";

describe("nombreCompania", () => {
  it("traduce el id del proveedor al nombre que se muestra", () => {
    expect(nombreCompania("prov_mercantil_andina")).toBe("Mercantil Andina");
    expect(nombreCompania("prov_sancor_seguros")).toBe("Sancor Seguros");
  });

  it("un proveedor desconocido se muestra con su id", () => {
    expect(nombreCompania("prov_nueva")).toBe("prov_nueva");
  });
});

describe("formatearPrima", () => {
  it.each([
    [21480, "ARS", "$ 21.480"],
    [92150, "ARS", "$ 92.150"],
    [1234567, "ARS", "$ 1.234.567"],
    [850, "ARS", "$ 850"],
    [21480.5, "ARS", "$ 21.480,50"],
    [21480.456, "ARS", "$ 21.480,46"],
    [100.005, "ARS", "$ 100,01"],
    [0, "ARS", "$ 0"],
    [38900, "USD", "US$ 38.900"],
  ] as const)("%s %s → %s", (prima, moneda, esperado) => {
    expect(formatearPrima(prima, moneda)).toBe(esperado);
  });
});
