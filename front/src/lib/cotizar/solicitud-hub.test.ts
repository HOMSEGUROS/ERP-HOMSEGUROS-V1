import { describe, expect, it } from "vitest";

import { armarSolicitudHub } from "./solicitud-hub";
import type { VehiculoCotizacion } from "./vehiculo";

const vehiculo: VehiculoCotizacion = {
  patente: "AB123CD",
  marca: "Chevrolet",
  modelo: "Onix 1.2 LT",
  anio: 2021,
  codigoPostal: "7000",
  localidad: "Tandil",
  uso: "particular",
  gnc: false,
  ceroKm: false,
  sumaAsegurada: 18400000,
};

describe("armarSolicitudHub (ERP-330)", () => {
  it("arma la solicitud de automotor con todos los datos del vehículo", () => {
    expect(armarSolicitudHub(vehiculo)).toEqual({
      ramo: "automotor",
      vehiculo: { marca: "Chevrolet", modelo: "Onix 1.2 LT", anio: 2021, patente: "AB123CD" },
      codigoPostal: "7000",
      localidad: "Tandil",
      uso: "particular",
      gnc: false,
      ceroKm: false,
      sumaAsegurada: 18400000,
    });
  });

  it("manda GNC, 0 km y uso comercial tal como se cargaron", () => {
    const s = armarSolicitudHub({ ...vehiculo, gnc: true, ceroKm: true, uso: "comercial" });
    expect(s.gnc).toBe(true);
    expect(s.ceroKm).toBe(true);
    expect(s.uso).toBe("comercial");
  });

  it("no manda conductor ni cobertura: el front no los tiene (PA-1)", () => {
    const s = armarSolicitudHub(vehiculo) as unknown as Record<string, unknown>;
    expect(s).not.toHaveProperty("conductor");
    expect(s).not.toHaveProperty("coberturaDeseada");
  });

  it("solo manda claves que el hub acepta (rechaza las extra con 400)", () => {
    const s = armarSolicitudHub(vehiculo) as unknown as Record<string, unknown>;
    const permitidas = ["ramo", "vehiculo", "codigoPostal", "localidad", "uso", "gnc", "ceroKm", "sumaAsegurada"];
    expect(Object.keys(s).every((k) => permitidas.includes(k))).toBe(true);
    expect(Object.keys(s.vehiculo as object).sort()).toEqual(["anio", "marca", "modelo", "patente"]);
  });

  it("con infoauto manda solo infoauto, anio y patente y omite nombre, marca, modelo y suma ausente (CA-12)", () => {
    const vehiculoCatalogo: VehiculoCotizacion = {
      patente: "AB123CD",
      infoauto: 180234,
      nombre: "VOLKSWAGEN GOL TREND 1.6",
      anio: 2021,
      codigoPostal: "7000",
      localidad: "Tandil",
      uso: "particular",
      gnc: false,
      ceroKm: false,
    };
    const s = armarSolicitudHub(vehiculoCatalogo);
    expect(s).toEqual({
      ramo: "automotor",
      vehiculo: { infoauto: 180234, anio: 2021, patente: "AB123CD" },
      codigoPostal: "7000",
      localidad: "Tandil",
      uso: "particular",
      gnc: false,
      ceroKm: false,
    });
    expect("sumaAsegurada" in s).toBe(false);
    expect(Object.keys(s.vehiculo).sort()).toEqual(["anio", "infoauto", "patente"]);
  });
});
