import { describe, expect, it, vi } from "vitest";

import { estadoInicial, reducirCotizacion, rutaDeRedireccion, type ClienteCotizacion, type EstadoCotizacion } from "./estado";
import type { ResultadoHub } from "./hub";
import type { VehiculoCotizacion } from "./vehiculo";

const CLIENTE: ClienteCotizacion = {
  id: "c1",
  nombre: "Andrés Molina",
  tipoDocumento: "DNI",
  numeroDocumento: "30123456",
  email: "andres.molina@ejemplo.com",
  telefono: "+54 9 341 555 0101",
};

describe("estado de la cotización en curso", () => {
  it("arranca sin ramo ni cliente", () => {
    expect(estadoInicial).toEqual({ ramo: null, cliente: null, vehiculo: null });
  });

  it("elegir un ramo empieza una cotización de cero (descarta el cliente)", () => {
    const conCliente = reducirCotizacion({ ramo: "automotor", cliente: null, vehiculo: null }, { tipo: "elegirCliente", cliente: CLIENTE });
    const nuevo = reducirCotizacion(conCliente, { tipo: "elegirRamo", ramo: "automotor" });
    expect(nuevo).toEqual({ ramo: "automotor", cliente: null, vehiculo: null });
  });

  it("elegir un cliente lo asocia a la cotización sin tocar el ramo", () => {
    const e = reducirCotizacion({ ramo: "automotor", cliente: null, vehiculo: null }, { tipo: "elegirCliente", cliente: CLIENTE });
    expect(e).toEqual({ ramo: "automotor", cliente: CLIENTE, vehiculo: null });
  });

  it("descartar deja la cotización vacía (RN-5)", () => {
    const e = reducirCotizacion({ ramo: "automotor", cliente: CLIENTE, vehiculo: null }, { tipo: "descartar" });
    expect(e).toEqual(estadoInicial);
  });

  it("un cliente existente puede no tener email ni teléfono (RN-10)", () => {
    const sinContacto: ClienteCotizacion = { id: "c2", nombre: "Sofía Ruiz", tipoDocumento: "DNI", numeroDocumento: "28111222" };
    const e = reducirCotizacion({ ramo: "automotor", cliente: null, vehiculo: null }, { tipo: "elegirCliente", cliente: sinContacto });
    expect(e.cliente).toEqual(sinContacto);
  });
});

describe("rutaDeRedireccion", () => {
  it("sin ramo, cualquier pantalla de /cotizar/... vuelve a /cotizar (CA-19)", () => {
    expect(rutaDeRedireccion("/cotizar/asegurado", null)).toBe("/cotizar");
    expect(rutaDeRedireccion("/cotizar/asegurado/nuevo", null)).toBe("/cotizar");
    expect(rutaDeRedireccion("/cotizar/resultado", null)).toBe("/cotizar");
  });

  it("la pantalla de ramos no redirige aunque no haya ramo", () => {
    expect(rutaDeRedireccion("/cotizar", null)).toBeNull();
    expect(rutaDeRedireccion("/cotizar/", null)).toBeNull();
  });

  it("con ramo elegido no redirige", () => {
    expect(rutaDeRedireccion("/cotizar/asegurado", "automotor")).toBeNull();
  });

  it("no toca rutas ajenas al flujo ni prefijos parecidos", () => {
    expect(rutaDeRedireccion("/cotizarx/asegurado", null)).toBeNull();
    expect(rutaDeRedireccion("/pendientes", null)).toBeNull();
  });
});

describe("quitarCliente", () => {
  it("saca al cliente y conserva el ramo", () => {
    const e = reducirCotizacion({ ramo: "automotor", cliente: CLIENTE, vehiculo: null }, { tipo: "quitarCliente" });
    expect(e).toEqual({ ramo: "automotor", cliente: null, vehiculo: null });
  });
});

const VEHICULO: VehiculoCotizacion = {
  patente: "AA111AA",
  marca: "Toyota",
  modelo: "Corolla",
  anio: 2020,
  codigoPostal: "1425",
  localidad: "Tandil",
  uso: "particular",
  gnc: false,
  ceroKm: false,
  sumaAsegurada: 1500000,
};

describe("vehículo de la cotización (ERP-101, CA-9, CA-11, CA-14, CA-17)", () => {
  const conVehiculo = { ramo: "automotor" as const, cliente: CLIENTE, vehiculo: VEHICULO };

  it("cargar el vehículo lo guarda y conserva ramo y cliente", () => {
    const e = reducirCotizacion({ ramo: "automotor", cliente: CLIENTE, vehiculo: null }, { tipo: "cargarVehiculo", vehiculo: VEHICULO });
    expect(e).toEqual(conVehiculo);
  });

  it("quitar el vehículo conserva ramo y cliente", () => {
    expect(reducirCotizacion(conVehiculo, { tipo: "quitarVehiculo" })).toEqual({ ramo: "automotor", cliente: CLIENTE, vehiculo: null });
  });

  it("elegir otro cliente borra el vehículo", () => {
    const otro = { ...CLIENTE, id: "c2", nombre: "Lucía Paz" };
    expect(reducirCotizacion(conVehiculo, { tipo: "elegirCliente", cliente: otro })).toEqual({ ramo: "automotor", cliente: otro, vehiculo: null });
  });

  it("sacar el cliente borra el vehículo", () => {
    expect(reducirCotizacion(conVehiculo, { tipo: "quitarCliente" })).toEqual({ ramo: "automotor", cliente: null, vehiculo: null });
  });

  it("elegir un ramo empieza de cero y borra el vehículo", () => {
    expect(reducirCotizacion(conVehiculo, { tipo: "elegirRamo", ramo: "automotor" })).toEqual({ ramo: "automotor", cliente: null, vehiculo: null });
  });

  it("descartar la cotización borra el vehículo", () => {
    expect(reducirCotizacion(conVehiculo, { tipo: "descartar" })).toEqual(estadoInicial);
  });
});

describe("resultado de la cotización (ERP-330, D-6)", () => {
  const conVehiculo = { ramo: "automotor" as const, cliente: CLIENTE, vehiculo: VEHICULO };
  const OK: ResultadoHub = {
    tipo: "ok",
    planes: [
      {
        proveedorId: "prov_mercantil_andina",
        prima: 21480,
        moneda: "ARS",
        cobertura: "Responsabilidad civil",
        vigenciaDesde: "2026-12-10",
        vigenciaHasta: "2027-01-10",
        estimado: false,
      },
    ],
  };
  const conResultado = { ...conVehiculo, resultado: OK };
  const EN = Date.UTC(2026, 11, 12, 15, 0);

  it("arranca sin resultado", () => {
    expect(estadoInicial.resultado).toBeUndefined();
  });

  it("guardar el resultado lo asocia al vehículo consultado y conserva el resto", () => {
    const e = reducirCotizacion(conVehiculo, { tipo: "guardarResultado", para: VEHICULO, resultado: OK, en: EN });
    expect(e).toEqual({ ...conResultado, consultadaEn: EN });
  });

  it("guarda también las fallas de la consulta", () => {
    for (const falla of [{ tipo: "timeout" }, { tipo: "sin_conexion" }, { tipo: "error_hub", status: 502 }] as ResultadoHub[]) {
      expect(reducirCotizacion(conVehiculo, { tipo: "guardarResultado", para: VEHICULO, resultado: falla, en: EN }).resultado).toEqual(falla);
    }
  });

  it("un resultado que llega tarde para otro vehículo se ignora", () => {
    const otroVehiculo = { ...VEHICULO };
    const e = reducirCotizacion(conVehiculo, { tipo: "guardarResultado", para: otroVehiculo, resultado: OK, en: EN });
    expect(e).toBe(conVehiculo);
  });

  it("un resultado que llega tarde sin vehículo cargado se ignora", () => {
    const sinVehiculo = { ramo: "automotor" as const, cliente: CLIENTE, vehiculo: null };
    const e = reducirCotizacion(sinVehiculo, { tipo: "guardarResultado", para: VEHICULO, resultado: OK, en: EN });
    expect(e).toBe(sinVehiculo);
  });

  it("quitar el resultado conserva ramo, cliente y vehículo", () => {
    expect(reducirCotizacion(conResultado, { tipo: "quitarResultado" })).toEqual(conVehiculo);
  });

  it("cambiar ramo, cliente o vehículo descarta el resultado", () => {
    const otro = { ...CLIENTE, id: "c2", nombre: "Lucía Paz" };
    expect(reducirCotizacion(conResultado, { tipo: "elegirRamo", ramo: "automotor" }).resultado).toBeUndefined();
    expect(reducirCotizacion(conResultado, { tipo: "elegirCliente", cliente: otro }).resultado).toBeUndefined();
    expect(reducirCotizacion(conResultado, { tipo: "quitarCliente" }).resultado).toBeUndefined();
    expect(reducirCotizacion(conResultado, { tipo: "cargarVehiculo", vehiculo: { ...VEHICULO } }).resultado).toBeUndefined();
    expect(reducirCotizacion(conResultado, { tipo: "quitarVehiculo" })).toEqual({ ramo: "automotor", cliente: CLIENTE, vehiculo: null });
    expect(reducirCotizacion(conResultado, { tipo: "descartar" })).toEqual(estadoInicial);
  });

  it("cargar otro vehículo no deja pasar el resultado del anterior", () => {
    const e = reducirCotizacion(conResultado, { tipo: "cargarVehiculo", vehiculo: { ...VEHICULO, patente: "BB222BB" } });
    expect(e).toEqual({ ramo: "automotor", cliente: CLIENTE, vehiculo: { ...VEHICULO, patente: "BB222BB" } });
  });
});

describe("selección y momento de la consulta (ERP-104, 4.3)", () => {
  const MERCANTIL = "prov_mercantil_andina";
  const plan = { proveedorId: MERCANTIL, moneda: "ARS" as const, vigenciaDesde: "2026-12-10", vigenciaHasta: "2027-01-10", estimado: false };
  // Claves (SUP-12): `:0` y `:1` son «Listo», `:2` trae error y `:3` es estimado.
  const RESPUESTA: ResultadoHub = {
    tipo: "ok",
    planes: [
      { ...plan, cobertura: "M BASICA", prima: 21480 },
      { ...plan, cobertura: "A", prima: 18900 },
      { ...plan, cobertura: "B", prima: 0, error: "sin respuesta del proveedor" },
      { ...plan, cobertura: "C", prima: 25000, estimado: true },
    ],
  };
  const ANTES = Date.UTC(2026, 11, 12, 14, 0);
  const AHORA = Date.UTC(2026, 11, 12, 15, 0);
  const conVehiculo = { ramo: "automotor" as const, cliente: CLIENTE, vehiculo: VEHICULO };
  const conSeleccion = { ...conVehiculo, resultado: RESPUESTA, consultadaEn: ANTES, seleccion: [`${MERCANTIL}:1`] };
  const alternar = (estado: Parameters<typeof reducirCotizacion>[0], clave: string) => reducirCotizacion(estado, { tipo: "alternarPlan", clave });

  it("guardar un resultado nuevo anota cuándo llegó y borra la selección anterior (CA-3)", () => {
    const e = reducirCotizacion(conSeleccion, { tipo: "guardarResultado", para: VEHICULO, resultado: RESPUESTA, en: AHORA });
    expect(e).toEqual({ ...conVehiculo, resultado: RESPUESTA, consultadaEn: AHORA });
    expect(e.seleccion).toBeUndefined();
  });

  it("una respuesta tardía para otro vehículo no toca resultado, selección ni hora (CA-12)", () => {
    const e = reducirCotizacion(conSeleccion, { tipo: "guardarResultado", para: { ...VEHICULO }, resultado: { tipo: "timeout" }, en: AHORA });
    expect(e).toBe(conSeleccion);
    expect(e.seleccion).toEqual([`${MERCANTIL}:1`]);
    expect(e.consultadaEn).toBe(ANTES);
  });

  it("quitar el resultado («Reintentar», precios caducados) borra resultado, selección y hora (CA-3)", () => {
    expect(reducirCotizacion(conSeleccion, { tipo: "quitarResultado" })).toEqual(conVehiculo);
  });

  it("cambiar ramo, cliente o vehículo borra resultado, selección y hora (CA-9, RN-10)", () => {
    const otro = { ...CLIENTE, id: "c2", nombre: "Lucía Paz" };
    const acciones: Parameters<typeof reducirCotizacion>[1][] = [
      { tipo: "elegirRamo", ramo: "automotor" },
      { tipo: "elegirCliente", cliente: otro },
      { tipo: "quitarCliente" },
      { tipo: "cargarVehiculo", vehiculo: { ...VEHICULO } },
      { tipo: "quitarVehiculo" },
      { tipo: "descartar" },
    ];
    for (const accion of acciones) {
      const e = reducirCotizacion(conSeleccion, accion);
      expect({ accion: accion.tipo, resultado: e.resultado, seleccion: e.seleccion, consultadaEn: e.consultadaEn }).toEqual({
        accion: accion.tipo,
        resultado: undefined,
        seleccion: undefined,
        consultadaEn: undefined,
      });
    }
  });

  it("alternar un plan «Listo» lo marca, y alternarlo otra vez lo desmarca", () => {
    const conResultado = { ...conVehiculo, resultado: RESPUESTA, consultadaEn: ANTES };
    const marcado = alternar(conResultado, `${MERCANTIL}:0`);
    expect(marcado.seleccion).toEqual([`${MERCANTIL}:0`]);
    const dos = alternar(marcado, `${MERCANTIL}:1`);
    expect(dos.seleccion).toEqual([`${MERCANTIL}:0`, `${MERCANTIL}:1`]);
    expect(alternar(dos, `${MERCANTIL}:0`).seleccion).toEqual([`${MERCANTIL}:1`]);
    expect(alternar(marcado, `${MERCANTIL}:0`).seleccion).toEqual([]);
  });

  it("alternar no cambia el resto del estado", () => {
    const e = alternar(conSeleccion, `${MERCANTIL}:0`);
    expect(e).toEqual({ ...conSeleccion, seleccion: [`${MERCANTIL}:1`, `${MERCANTIL}:0`] });
  });

  it("solo se marcan planes «Listo»: con error, estimado o inexistente se ignora (CA-5, RN-5, RN-14)", () => {
    for (const clave of [`${MERCANTIL}:2`, `${MERCANTIL}:3`, `${MERCANTIL}:9`, "prov_zurich:0", "", "M BASICA"]) {
      expect(alternar(conSeleccion, clave)).toBe(conSeleccion);
    }
  });

  it("sin resultado o con la consulta fallida no se marca nada (CA-5)", () => {
    expect(alternar(conVehiculo, `${MERCANTIL}:0`)).toBe(conVehiculo);
    const fallida = { ...conVehiculo, resultado: { tipo: "timeout" } as ResultadoHub, consultadaEn: ANTES };
    expect(alternar(fallida, `${MERCANTIL}:0`)).toBe(fallida);
  });

  it("consultar y marcar no escriben en almacenamiento ni en la red, y no mutan el estado anterior (CA-13)", () => {
    const escribir = vi.fn();
    vi.stubGlobal("localStorage", { setItem: escribir, removeItem: escribir, clear: escribir });
    vi.stubGlobal("sessionStorage", { setItem: escribir, removeItem: escribir, clear: escribir });
    vi.stubGlobal("fetch", escribir);
    try {
      const inicial = Object.freeze({ ...conVehiculo });
      const guardado = Object.freeze(reducirCotizacion(inicial, { tipo: "guardarResultado", para: VEHICULO, resultado: RESPUESTA, en: AHORA }));
      const marcado = Object.freeze(alternar(guardado, `${MERCANTIL}:0`));
      alternar(marcado, `${MERCANTIL}:0`);
      expect(escribir).not.toHaveBeenCalled();
      expect(guardado.seleccion).toBeUndefined();
      expect(marcado.seleccion).toEqual([`${MERCANTIL}:0`]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("comentario y propuesta generada (ERP-95, SUP-6, SUP-7)", () => {
  const PROPUESTA = {
    id: "p1",
    cotizacionId: "q1",
    generadaEn: "2026-12-18T15:00:00.000Z",
    nombreArchivo: "propuesta.pdf",
    cliente: "Andrés Molina",
    vehiculo: "Gol 2020",
    cantidadOpciones: 1,
    companiaDestacada: "Mercantil Andina",
  };
  const base: EstadoCotizacion = { ramo: "automotor", cliente: CLIENTE, vehiculo: VEHICULO };
  const conTodo: EstadoCotizacion = { ...base, comentario: "Hola", propuesta: PROPUESTA };

  it("escribir el comentario lo guarda tal cual", () => {
    expect(reducirCotizacion(base, { tipo: "escribirComentario", texto: "  Hola " }).comentario).toBe("  Hola ");
  });

  it("guardar la propuesta generada la asocia a la cotización", () => {
    expect(reducirCotizacion(base, { tipo: "propuestaGenerada", para: CLIENTE, propuesta: PROPUESTA }).propuesta).toEqual(PROPUESTA);
  });

  it("ERP-342: descarta la propuesta previa y la que llega tarde al cambiar conductor", () => {
    const nuevo = reducirCotizacion(conTodo, { tipo: "cargarVehiculo", vehiculo: VEHICULO, dniConductor: "1234567" });
    expect(nuevo.propuesta).toBeUndefined();
    expect(reducirCotizacion(nuevo, { tipo: "propuestaGenerada", para: CLIENTE, propuesta: PROPUESTA })).toBe(nuevo);
  });

  it("una propuesta que llega después de elegir otro cliente no entra en la cotización nueva", () => {
    const otra = reducirCotizacion(base, { tipo: "elegirCliente", cliente: { ...CLIENTE } });
    expect(reducirCotizacion(otra, { tipo: "propuestaGenerada", para: CLIENTE, propuesta: PROPUESTA })).toBe(otra);
  });

  it("guardar un resultado con selección deja marcados esos planes, y sin selección ninguno (RN-7)", () => {
    const OK: ResultadoHub = { tipo: "ok", planes: [] };
    const conSeleccion = { ...conTodo, seleccion: ["viejo:0"] };
    const accion = { tipo: "guardarResultado", para: VEHICULO, resultado: OK, en: 1 } as const;
    expect(reducirCotizacion(conSeleccion, { ...accion, seleccion: ["nuevo:1"] }).seleccion).toEqual(["nuevo:1"]);
    expect(reducirCotizacion(conSeleccion, accion)).not.toHaveProperty("seleccion");
  });

  it("cargar o quitar el vehículo y guardar o quitar el resultado conservan comentario y propuesta", () => {
    const otro = { ...VEHICULO, patente: "BB222BB" };
    expect(reducirCotizacion(conTodo, { tipo: "cargarVehiculo", vehiculo: otro })).toMatchObject({ comentario: "Hola", propuesta: PROPUESTA });
    expect(reducirCotizacion(conTodo, { tipo: "quitarVehiculo" })).toMatchObject({ comentario: "Hola", propuesta: PROPUESTA });
    expect(reducirCotizacion(conTodo, { tipo: "quitarResultado" })).toMatchObject({ comentario: "Hola", propuesta: PROPUESTA });
    const OK: ResultadoHub = { tipo: "ok", planes: [] };
    expect(reducirCotizacion(conTodo, { tipo: "guardarResultado", para: VEHICULO, resultado: OK, en: 1 })).toMatchObject({
      comentario: "Hola",
      propuesta: PROPUESTA,
    });
  });

  it("alternar un plan conserva comentario y propuesta", () => {
    expect(reducirCotizacion(conTodo, { tipo: "alternarPlan", clave: "no-existe" })).toBe(conTodo);
  });

  it("elegir otro cliente, sacar el cliente, elegir ramo o descartar borran comentario y propuesta", () => {
    const otro = { ...CLIENTE, id: "c2" };
    for (const accion of [
      { tipo: "elegirCliente", cliente: otro },
      { tipo: "quitarCliente" },
      { tipo: "elegirRamo", ramo: "automotor" },
      { tipo: "descartar" },
    ] as const) {
      const e = reducirCotizacion(conTodo, accion);
      expect(e).not.toHaveProperty("comentario");
      expect(e).not.toHaveProperty("propuesta");
    }
  });

  it("un estado sin comentario ni propuesta no gana claves nuevas", () => {
    expect(reducirCotizacion(base, { tipo: "quitarVehiculo" })).toStrictEqual({ ...base, vehiculo: null });
  });
});

it("ERP-342: cambiar conductor invalida precios y respuestas tardías aunque sea el mismo auto", () => {
  const anterior: EstadoCotizacion = {
    ramo: "automotor", cliente: CLIENTE, vehiculo: VEHICULO, dniConductor: "12345678",
    resultado: { tipo: "ok", planes: [] }, consultadaEn: 1, seleccion: ["prov_sancor_seguros:0"],
  };
  const nuevo = reducirCotizacion(anterior, { tipo: "cargarVehiculo", vehiculo: VEHICULO, dniConductor: "1234567" });
  expect(nuevo).toEqual({ ramo: "automotor", cliente: CLIENTE, vehiculo: VEHICULO, dniConductor: "1234567" });
  expect(reducirCotizacion(nuevo, { tipo: "guardarResultado", para: VEHICULO, resultado: { tipo: "timeout" }, en: 2 })).toBe(nuevo);
  expect(reducirCotizacion(nuevo, { tipo: "quitarResultado" }).dniConductor).toBe("1234567");
  expect(reducirCotizacion(nuevo, { tipo: "elegirCliente", cliente: CLIENTE }).dniConductor).toBeUndefined();
  expect(reducirCotizacion(nuevo, { tipo: "elegirRamo", ramo: "automotor" }).dniConductor).toBeUndefined();
  expect(reducirCotizacion(nuevo, { tipo: "cargarVehiculo", vehiculo: VEHICULO }).dniConductor).toBeUndefined();
});
