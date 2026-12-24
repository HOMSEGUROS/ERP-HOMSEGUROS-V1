import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  verifySession: vi.fn(),
  porId: vi.fn(),
  obtenerCliente: vi.fn(),
  cotizar: vi.fn(),
  pdf: vi.fn(),
  guardar: vi.fn(),
}));

vi.mock("../auth/dal", () => ({ verifySession: m.verifySession }));
vi.mock("../auth/provider.supabase", () => ({
  UsuarioRepoSupabase: class {
    porId = m.porId;
  },
}));
vi.mock("./clientes.supabase", () => ({
  ClientesRepoSupabase: class {
    obtenerCliente = m.obtenerCliente;
  },
}));
vi.mock("./cotizador.acciones", () => ({ cotizarVehiculoAccion: m.cotizar }));
vi.mock("./propuesta-pdf", () => ({ pdfDePropuesta: m.pdf }));
vi.mock("./propuestas.supabase", () => ({
  PropuestasRepoSupabase: class {
    guardar = m.guardar;
  },
}));

import type { PlanCotizado, ResultadoHub } from "./hub";
import { generarPropuestaAccion } from "./propuestas.acciones";

const UUID = /^[0-9a-f-]{36}$/;
const COTIZACION = "3f0c9a52-7a0e-4a35-9d5b-0a4b8f3e1c77";
const AHORA = Date.UTC(2026, 11, 22, 15, 0);
const plan = (cambio: Partial<PlanCotizado> = {}): PlanCotizado => ({
  proveedorId: "prov_mercantil_andina",
  prima: 48900,
  moneda: "ARS",
  cobertura: "Terceros",
  vigenciaDesde: "2026-12-10",
  vigenciaHasta: "2027-01-10",
  estimado: false,
  ...cambio,
});
const RC = plan({ cobertura: "RC", prima: 45300 });
const VEHICULO = {
  patente: "AB123CD",
  infoauto: 180234,
  nombre: "GOL TREND 1.6",
  anio: 2019,
  codigoPostal: "1414",
  localidad: "CABA",
  uso: "particular",
  gnc: false,
  ceroKm: false,
  sumaAsegurada: 7524000,
};
const NUEVO = { nombre: "Nueva Clienta", tipoDocumento: "DNI", numeroDocumento: "40111222" };
const DE_LA_BASE = { id: "7", nombre: "María Fernández", tipoDocumento: "DNI", numeroDocumento: "30123456" };
const entrada = (cambio: Record<string, unknown> = {}) => ({
  cliente: { ...DE_LA_BASE, nombre: "Nombre del navegador" },
  vehiculo: VEHICULO,
  planes: [plan(), RC],
  consultadaEn: AHORA - 86_400_000,
  comentario: "  Hola  ",
  ...cambio,
});
const PDF = new Uint8Array([1]);
const PROPUESTA = { id: "p1" };
const hub = (...planes: PlanCotizado[]): ResultadoHub => ({ tipo: "ok", planes });
const consola = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: AHORA, toFake: ["Date"] });
  m.verifySession.mockResolvedValue({ usuarioId: "u1", rol: "pas" });
  m.porId.mockResolvedValue({ nombre: "Juan Pérez" });
  m.obtenerCliente.mockResolvedValue(DE_LA_BASE);
  m.cotizar.mockResolvedValue(hub(plan({ cobertura: "Todo riesgo" }), RC, plan()));
  m.pdf.mockResolvedValue(PDF);
  m.guardar.mockResolvedValue(PROPUESTA);
});

function nadaGuardado() {
  expect(m.pdf).not.toHaveBeenCalled();
  expect(m.guardar).not.toHaveBeenCalled();
}

describe("generarPropuestaAccion, sin cambios de precio (CA-4)", () => {
  it("consulta una vez, arma el PDF con lo que respondió la compañía y lo guarda", async () => {
    await expect(generarPropuestaAccion(entrada())).resolves.toEqual({ tipo: "ok", propuesta: PROPUESTA });
    expect(m.cotizar).toHaveBeenCalledTimes(1);
    expect(m.cotizar).toHaveBeenCalledWith(VEHICULO);

    const [datos, pdf] = m.guardar.mock.calls[0];
    expect(pdf).toBe(PDF);
    expect(datos).toMatchObject({ productorId: "u1", generadaEn: new Date(AHORA) });
    expect(datos.id).toMatch(UUID);
    expect(datos.cotizacionId).toMatch(UUID);
    expect(datos.resumen).toMatchObject({ vehiculo: VEHICULO, comentario: "Hola" });
    expect(datos.resumen.opciones).toMatchObject([
      { cobertura: "RC", rotulo: "destacada", sumaEstimada: 7524000 },
      { cobertura: "Terceros", rotulo: "alternativa", sumaEstimada: 7524000 },
    ]);
    expect(m.pdf).toHaveBeenCalledWith(datos.resumen, "Juan Pérez", datos.generadaEn);
    expect(m.porId).toHaveBeenCalledWith("u1");
  });

  it("la hora de cotización es la de la consulta nueva y no la del navegador (CA-10)", async () => {
    await generarPropuestaAccion(entrada());
    expect(m.guardar.mock.calls[0][0].resumen.cotizadaEn).toBe(AHORA);
  });

  it("un cliente de la cartera sale de la base, no del navegador (CA-9)", async () => {
    await generarPropuestaAccion(entrada());
    expect(m.obtenerCliente).toHaveBeenCalledWith("7");
    expect(m.guardar.mock.calls[0][0].resumen.cliente).toEqual(DE_LA_BASE);
  });

  it("un cliente nuevo no se busca ni se guarda como asegurado (RN-12)", async () => {
    await generarPropuestaAccion(entrada({ cliente: NUEVO }));
    expect(m.obtenerCliente).not.toHaveBeenCalled();
    expect(m.guardar.mock.calls[0][0].resumen.cliente).toEqual(NUEVO);
  });

  it("reusa la cotización si viene, para reemplazar a la anterior (RN-8)", async () => {
    await generarPropuestaAccion(entrada({ cotizacionId: COTIZACION }));
    expect(m.guardar.mock.calls[0][0].cotizacionId).toBe(COTIZACION);
  });

  it("recotiza con el DNI del conductor y no lo guarda en la propuesta", async () => {
    await expect(generarPropuestaAccion(entrada({ dniConductor: "30.111.222" }))).resolves.toEqual({
      tipo: "ok",
      propuesta: PROPUESTA,
    });
    expect(m.cotizar).toHaveBeenCalledWith(VEHICULO, "30111222");
    expect(JSON.stringify(m.guardar.mock.calls[0][0])).not.toContain("30111222");
    expect(JSON.stringify(m.pdf.mock.calls[0][0])).not.toContain("30111222");
  });
});

describe("si algún precio cambió (CA-10)", () => {
  it.each<[string, PlanCotizado[]]>([
    ["cambia la prima", [plan({ prima: 50000 }), RC]],
    ["cambia la moneda", [plan({ moneda: "USD" }), RC]],
    ["el plan ya no viene", [RC]],
    ["viene con error", [plan({ prima: 0, error: "No disponible" }), RC]],
    ["viene estimado", [plan({ estimado: true }), RC]],
  ])("%s: devuelve los precios nuevos y no guarda nada", async (_caso, planes) => {
    m.cotizar.mockResolvedValue(hub(...planes));
    const r = await generarPropuestaAccion(entrada());
    expect(r).toMatchObject({ tipo: "cambiaron", planes });
    expect(r.tipo === "cambiaron" && r.cambios.map((c) => c.cobertura)).toEqual(["Terceros"]);
    nadaGuardado();
  });
});

describe("errores: no se guarda nada (CA-6, CA-16, CA-20)", () => {
  it.each<[string, unknown]>([
    ["entrada vacía", null],
    ["sin planes", entrada({ planes: [] })],
    ["un plan estimado", entrada({ planes: [plan({ estimado: true })] })],
    ["un plan con error", entrada({ planes: [plan({ error: "x" })] })],
    ["prima 0", entrada({ planes: [plan({ prima: 0 })] })],
    ["moneda inválida", entrada({ planes: [{ ...plan(), moneda: "EUR" }] })],
    ["comentario largo", entrada({ comentario: "x".repeat(501) })],
    ["vehículo inválido", entrada({ vehiculo: { ...VEHICULO, patente: "?" } })],
    ["cotización que no es un uuid", entrada({ cotizacionId: "q1" })],
    ["DNI del conductor inválido", entrada({ dniConductor: "123" })],
  ])("%s ni siquiera consulta", async (_caso, e) => {
    await expect(generarPropuestaAccion(e)).resolves.toEqual({ tipo: "error" });
    expect(m.cotizar).not.toHaveBeenCalled();
    nadaGuardado();
  });

  it("un cliente que el PAS no puede leer ni siquiera consulta", async () => {
    m.obtenerCliente.mockResolvedValue(null);
    await expect(generarPropuestaAccion(entrada())).resolves.toEqual({ tipo: "error" });
    expect(m.cotizar).not.toHaveBeenCalled();
    nadaGuardado();
  });

  it.each<ResultadoHub>([{ tipo: "timeout" }, { tipo: "sin_conexion" }, { tipo: "error_hub", status: 500 }])(
    "si la compañía no responde ($tipo) no supone que los precios siguen iguales",
    async (respuesta) => {
      m.cotizar.mockResolvedValue(respuesta);
      await expect(generarPropuestaAccion(entrada())).resolves.toEqual({ tipo: "error" });
      nadaGuardado();
    },
  );

  it("si el PDF no se puede armar no guarda", async () => {
    m.pdf.mockRejectedValue(new Error("ENOENT hom-logo.png"));
    await expect(generarPropuestaAccion(entrada())).resolves.toEqual({ tipo: "error" });
    expect(m.guardar).not.toHaveBeenCalled();
  });

  it("si guardar falla responde error y registra el motivo sin datos del cliente", async () => {
    m.guardar.mockRejectedValue(new Error("No se pudo registrar la propuesta: propuesta: invalida"));
    await expect(generarPropuestaAccion(entrada())).resolves.toEqual({ tipo: "error" });
    const log = String(consola.mock.calls[0].join(" "));
    expect(log).toContain('"evento":"propuesta.fallo"');
    expect(log).not.toMatch(/María|navegador|30123456|AB123CD/);
  });
});

describe("permisos", () => {
  it("un rol de red no puede generar", async () => {
    m.verifySession.mockResolvedValue({ usuarioId: "u2", rol: "directivo" });
    await expect(generarPropuestaAccion(entrada())).rejects.toThrow("Sin permiso");
    expect(m.cotizar).not.toHaveBeenCalled();
  });

  it("sin sesión corta antes de leer la entrada", async () => {
    m.verifySession.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(generarPropuestaAccion(entrada())).rejects.toThrow("NEXT_REDIRECT");
    expect(m.porId).not.toHaveBeenCalled();
  });
});
