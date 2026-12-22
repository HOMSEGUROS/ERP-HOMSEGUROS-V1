import { afterEach, describe, expect, it, vi } from "vitest";

import { opcionesDePlanes, type ResumenPropuesta } from "./propuesta";
import { cortarDesde, modeloDelPdf, pdfDePropuesta, textoImprimible } from "./propuesta-pdf";

const plan = (proveedorId: string, cobertura: string, prima: number) => ({ proveedorId, cobertura, prima, moneda: "ARS" as const });
const TRES = [
  plan("prov_mercantil_andina", "Terceros completo", 48900),
  plan("prov_sancor_seguros", "Responsabilidad civil", 45300.505),
  plan("prov_mercantil_andina", "Todo riesgo", 91700),
];
const resumen = (cambio: Partial<ResumenPropuesta> = {}): ResumenPropuesta => ({
  ramo: "automotor",
  cliente: { nombre: "María Fernández", tipoDocumento: "DNI", numeroDocumento: "30123456" },
  vehiculo: { patente: "AB123CD", nombre: "Volkswagen Gol Trend 1.6", anio: 2019, codigoPostal: "1414", localidad: "CABA", uso: "particular", gnc: false, ceroKm: false },
  opciones: opcionesDePlanes(TRES, 7524000),
  cotizadaEn: Date.UTC(2026, 11, 17, 17, 32),
  comentario: "Hola María",
  ...cambio,
});
// 23:30 UTC todavía es el mismo día en Buenos Aires; 02:30 UTC es el día anterior.
const GENERADA = new Date(Date.UTC(2026, 11, 18, 2, 30));

describe("modeloDelPdf (CA-5, CA-22)", () => {
  const m = modeloDelPdf(resumen(), "Juan Pérez", GENERADA);

  it("lleva título, fecha y hora de Argentina, PAS, cliente y vehículo", () => {
    expect(m.titulo).toBe("Propuesta de seguro automotor");
    expect(m.generada).toBe("Generada el 17/12/2026 a las 23:30");
    expect(m.productor).toBe("Productor asesor: Juan Pérez");
    expect(m.cliente).toEqual({ nombre: "María Fernández", detalle: "DNI 30.123.456 · Asegurado y tomador" });
    expect(m.vehiculo).toEqual({ nombre: "Volkswagen Gol Trend 1.6 · 2019", detalle: "Uso particular · CP 1414, CABA" });
  });

  it("una fila por opción, la destacada primero, con hora, suma estimada y precio", () => {
    expect(m.filas).toEqual([
      { compania: "Sancor Seguros", cobertura: "Responsabilidad civil", rotulo: "Opción destacada", destacada: true, hora: "14:32", suma: "$ 7.524.000", precio: "$ 45.300,51" },
      { compania: "Mercantil Andina", cobertura: "Terceros completo", rotulo: "Alternativa", destacada: false, hora: "14:32", suma: "$ 7.524.000", precio: "$ 48.900" },
      { compania: "Mercantil Andina", cobertura: "Todo riesgo", rotulo: "Alternativa", destacada: false, hora: "14:32", suma: "$ 7.524.000", precio: "$ 91.700" },
    ]);
  });

  it("con una sola opción es la destacada, y sin suma dice «No informada»", () => {
    const uno = modeloDelPdf(resumen({ opciones: opcionesDePlanes([TRES[0]], null) }), "Juan Pérez", GENERADA);
    expect(uno.filas).toHaveLength(1);
    expect(uno.filas[0]).toMatchObject({ rotulo: "Opción destacada", suma: "No informada" });
  });

  it("lleva la nota de precio y la leyenda exacta (RN-14)", () => {
    expect(m.nota).toBe("Precio por mes: prima comercial + recargos + impuestos. Cotizado el 17/12/2026.");
    expect(m.leyenda).toBe("HOM intermedia. La póliza la emite la compañía. Los precios están sujetos a su confirmación.");
  });

  it("el comentario va solo si existe, y uno que no se puede dibujar no deja una caja vacía", () => {
    expect(m.comentario).toEqual({ titulo: "Comentario de Juan Pérez", texto: "Hola María" });
    expect(modeloDelPdf(resumen({ comentario: null }), "Juan Pérez", GENERADA).comentario).toBeNull();
    expect(modeloDelPdf(resumen({ comentario: "👍" }), "Juan Pérez", GENERADA).comentario).toBeNull();
  });

  it("no menciona comisión, descuento, condiciones ni vigencia (RN-6, RN-19)", () => {
    expect(JSON.stringify(m)).not.toMatch(/comisi|descuento|condici|vigen/i);
  });
});

describe("textoImprimible (SUP-8)", () => {
  it("deja el español como está, con sus signos y saltos de línea", () => {
    const texto = "¿Qué tal, Ñandú? «Sí» “bien” – ü 5 € · 100 %…\nOtra línea";
    expect(textoImprimible(texto)).toBe(texto);
  });

  it("junta el acento suelto, quita emojis y reemplaza la letra que Helvetica no tiene", () => {
    expect(textoImprimible("A\u0301ngel 😊 ok 👍🏽 🇦🇷 Kovač\r\nfin\t.")).toBe("Ángel ok Kovac\nfin .");
  });

  it.each([
    ["Łukasz Yıldız Đorđević", "Lukasz Yildiz Dordevic"],
    ["Ajuste −10%, franquicia ≤ 5%", "Ajuste -10%, franquicia <= 5%"],
    ["✓ granizo ✗ robo ✔️ grúa", "(sí) granizo (no) robo (sí) grúa"],
    ["Todo\u2011riesgo → no", "Todo-riesgo -> no"],
    ["1\u202f000 ⅓ ①", "1 000 1/3 1"],
    ["Иван", "????"],
  ])("no pierde nada que cambie el sentido: %s", (texto, esperado) => {
    expect(textoImprimible(texto)).toBe(esperado);
  });
});

describe("cortarDesde", () => {
  it("corta solo una palabra larga y sin guion: un enlace no gana un carácter", () => {
    const corte = cortarDesde(24);
    expect(corte("cobertura")).toEqual([{ string: "cobertura", hyphen: null }]);
    const enlace = "https://www.mercantilandina.com.ar/seguros";
    expect(corte(enlace)).toHaveLength(2);
    expect(corte(enlace).every((p) => p.hyphen === null)).toBe(true);
    expect(corte(enlace).map((p) => p.string).join("")).toBe(enlace);
    expect(corte(null)).toEqual([]);
  });
});

describe("pdfDePropuesta", () => {
  afterEach(() => vi.restoreAllMocks());

  it("si el logo no se puede leer lanza, y la próxima vez lo vuelve a intentar (CA-20)", async () => {
    vi.spyOn(process, "cwd").mockReturnValue("/no-existe");
    await expect(pdfDePropuesta(resumen(), "Juan Pérez", GENERADA)).rejects.toThrow("ENOENT");
    vi.restoreAllMocks();
    await expect(pdfDePropuesta(resumen(), "Juan Pérez", GENERADA)).resolves.toBeDefined();
  });

  it("devuelve un PDF A4 de una página con el logo incrustado", async () => {
    const texto = Buffer.from(await pdfDePropuesta(resumen(), "Juan Pérez", GENERADA)).toString("latin1");
    expect(texto.startsWith("%PDF-")).toBe(true);
    const [, ancho, alto] = texto.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/) ?? [];
    expect(Number(ancho)).toBeCloseTo(595.28, 1);
    expect(Number(alto)).toBeCloseTo(841.89, 1);
    expect(texto).toContain("/Subtype /Image");
    expect(texto.match(/\/Type \/Page\b/g)).toHaveLength(1);
  });

  it("con 50 opciones y un comentario largo sigue en más páginas", async () => {
    const opciones = opcionesDePlanes(Array.from({ length: 50 }, (_, i) => plan("prov_mercantil_andina", `Plan ${i}`, 100 + i)), null);
    const texto = Buffer.from(await pdfDePropuesta(resumen({ opciones, comentario: "x".repeat(500) }), "Juan Pérez", GENERADA)).toString("latin1");
    expect(texto.match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1);
  });

  it("un comentario válido con muchos renglones pasa a otra página en vez de encimarse", async () => {
    const consola = vi.spyOn(console, "warn").mockImplementation(() => {});
    const comentario = Array.from({ length: 125 }, (_, i) => `r${i % 10}`).join("\n").slice(0, 500);
    const texto = Buffer.from(await pdfDePropuesta(resumen({ comentario }), "Juan Pérez", GENERADA)).toString("latin1");
    expect(texto.match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(2);
    expect(consola).not.toHaveBeenCalled();
  });
});
