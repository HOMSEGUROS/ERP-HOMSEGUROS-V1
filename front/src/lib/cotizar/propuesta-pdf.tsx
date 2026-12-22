import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { Document, Image, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";

import {
  textoDocumento,
  textoFecha,
  textoHora,
  textoSumaEstimada,
  textoUsoYLugar,
  textoVehiculo,
  TEXTO_ROTULO,
  type ResumenPropuesta,
  type Rotulo,
} from "./propuesta";
import { formatearPrima } from "./resultado";

// PDF de la propuesta (spec ERP-95, 4.2). Figma 297:3950 con comentario y 297:4008 sin comentario.

interface FilaPdf {
  compania: string;
  cobertura: string;
  rotulo: string;
  destacada: boolean;
  hora: string;
  suma: string;
  precio: string;
}

export interface ModeloPdf {
  titulo: string;
  generada: string;
  productor: string;
  cliente: { nombre: string; detalle: string };
  vehiculo: { nombre: string; detalle: string };
  filas: FilaPdf[];
  nota: string;
  comentario: { titulo: string; texto: string } | null;
  leyenda: string;
}

const DESTACADA: Rotulo = "destacada";

// Lo que Helvetica puede dibujar (WinAnsi). react-pdf cambia en silencio cualquier otro carácter por uno distinto.
const FUERA_DE_HELVETICA = /[^\n\u0020-\u007e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/gu;

// Los que cambian lo que dice la frase, o que Unicode no descompone. «−10%» no puede quedar «10%».
const REEMPLAZOS: Record<string, string> = {
  "−": "-", "‐": "-", "‑": "-", "‒": "-", "―": "—", "⁄": "/", "′": "'", "″": '"',
  "≤": "<=", "≥": ">=", "≠": "!=", "≈": "~", "→": "->", "➜": "->", "➔": "->", "➡": "->", "←": "<-", "⇒": "=>",
  "✓": "(sí)", "✔": "(sí)", "✅": "(sí)", "☑": "(sí)", "✗": "(no)", "✘": "(no)", "❌": "(no)", "✖": "(no)",
  "●": "•", "■": "•", "▪": "•", "◦": "•", "‣": "•", "⁃": "•",
  "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ı": "i", "ħ": "h", "Ħ": "H", "ŧ": "t", "Ŧ": "T", "\u2028": "\n", "\u2029": "\n",
};
// Un emoji y sus modificadores, las marcas sueltas y lo invisible.
const SIN_TEXTO = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{RI}\p{M}\p{C}]/u;

function imprimible(caracter: string): string {
  const reemplazo = REEMPLAZOS[caracter];
  if (reemplazo !== undefined) return reemplazo;
  if (SIN_TEXTO.test(caracter)) return "";
  const base = caracter.normalize("NFKD").replace(/\p{M}/gu, "").replace(/⁄/g, "/");
  // «?» y no nada: que se note que ahí había algo.
  return base.replace(FUERA_DE_HELVETICA, (c) => REEMPLAZOS[c] ?? "?");
}

// Deja un texto que dice lo mismo en el PDF: «ź» pasa a «z» y un emoji se quita. El español queda entero (SUP-8, SUP-17).
export function textoImprimible(texto: string): string {
  return texto
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(FUERA_DE_HELVETICA, imprimible)
    .replace(/ {2,}/g, " ")
    .trim();
}

// Los textos del documento, sin dibujo. Es lo que comprueban los tests: el texto dentro del PDF queda comprimido.
export function modeloDelPdf(resumen: ResumenPropuesta, nombrePas: string, generadaEn: Date): ModeloPdf {
  const { cliente, vehiculo, opciones, cotizadaEn, comentario } = resumen;
  const generada = generadaEn.getTime();
  const pas = textoImprimible(nombrePas);
  // Un comentario solo con emojis queda vacío: no se dibuja una caja sin texto.
  const textoComentario = textoImprimible(comentario ?? "");
  return {
    titulo: "Propuesta de seguro automotor",
    generada: `Generada el ${textoFecha(generada)} a las ${textoHora(generada)}`,
    productor: `Productor asesor: ${pas}`,
    cliente: { nombre: textoImprimible(cliente.nombre), detalle: `${textoDocumento(cliente)} · Asegurado y tomador` },
    vehiculo: { nombre: textoImprimible(textoVehiculo(vehiculo)), detalle: textoImprimible(textoUsoYLugar(vehiculo)) },
    filas: opciones.map((o) => ({
      compania: o.compania,
      cobertura: textoImprimible(o.cobertura),
      rotulo: TEXTO_ROTULO[o.rotulo],
      destacada: o.rotulo === DESTACADA,
      hora: textoHora(cotizadaEn),
      suma: textoSumaEstimada(o.sumaEstimada),
      precio: formatearPrima(o.prima, o.moneda),
    })),
    nota: `Precio por mes: prima comercial + recargos + impuestos. Cotizado el ${textoFecha(cotizadaEn)}.`,
    comentario: textoComentario === "" ? null : { titulo: `Comentario de ${pas}`, texto: textoComentario },
    leyenda: "HOM intermedia. La póliza la emite la compañía. Los precios están sujetos a su confirmación.",
  };
}

const COLOR = {
  titulo: "#0b0f14",
  texto: "#3c4858",
  tenue: "#566170",
  linea: "#e1e5ea",
  fondo: "#eef0f3",
  destacado: "#0c6570",
};

const estilos = StyleSheet.create({
  pagina: { fontFamily: "Helvetica", color: COLOR.texto, paddingTop: 40, paddingHorizontal: 41, paddingBottom: 100 },
  negrita: { fontFamily: "Helvetica-Bold", color: COLOR.titulo },
  encabezado: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: COLOR.linea },
  logo: { width: 139, height: 47 },
  documento: { flex: 1, marginLeft: 24, alignItems: "flex-end" },
  titulo: { fontSize: 17, lineHeight: 1.3, marginBottom: 3 },
  meta: { fontSize: 11, lineHeight: 1.45, color: COLOR.tenue, textAlign: "right" },
  datos: { flexDirection: "row", gap: 24, marginTop: 20 },
  bloque: { flex: 1 },
  etiqueta: { fontSize: 9.5, letterSpacing: 0.3, color: COLOR.tenue, marginBottom: 5 },
  dato: { fontSize: 13, lineHeight: 1.35, color: COLOR.titulo },
  detalle: { fontSize: 11.5, lineHeight: 1.4 },
  subtitulo: { fontSize: 14, marginTop: 22, marginBottom: 9 },
  tabla: { borderWidth: 1, borderColor: COLOR.linea, borderRadius: 8 },
  fila: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: COLOR.linea },
  cabecera: { backgroundColor: COLOR.fondo, borderTopWidth: 0, borderTopLeftRadius: 7, borderTopRightRadius: 7, fontSize: 9, letterSpacing: 0.2 },
  colPlan: { flex: 1 },
  colRotulo: { width: 92 },
  colHora: { width: 50 },
  colSuma: { width: 82, textAlign: "right" },
  colPrecio: { width: 92, textAlign: "right" },
  compania: { fontSize: 12.5, lineHeight: 1.35, color: COLOR.titulo },
  celda: { fontSize: 11.5 },
  rotulo: { fontSize: 11 },
  precio: { fontSize: 12.5 },
  nota: { fontSize: 10.5, color: COLOR.tenue, marginTop: 9 },
  comentario: { backgroundColor: COLOR.fondo, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12, marginTop: 20 },
  comentarioTitulo: { fontSize: 11.5, marginBottom: 6 },
  comentarioTexto: { fontSize: 12.5, lineHeight: 1.5, color: COLOR.titulo },
  pie: { position: "absolute", left: 41, right: 41, bottom: 40, paddingTop: 18, borderTopWidth: 1, borderTopColor: COLOR.linea, fontSize: 10.5, lineHeight: 1.45, color: COLOR.tenue },
});

// react-pdf corta las palabras con reglas del inglés. Acá no se corta ninguna, salvo una tan larga que se saldría de su
// espacio: en la columna de la compañía entran 14 letras y en los demás bloques 24. El corte va sin guion, que en un
// enlace o un correo sería un carácter de más.
export const cortarDesde = (maximo: number) => (palabra: string | null) =>
  (palabra?.match(new RegExp(`.{1,${maximo}}`, "gsu")) ?? []).map((string) => ({ string, hyphen: null }));
const cortesDeColumna = cortarDesde(14);
const cortes = cortarDesde(24);

function Propuesta({ modelo, logo }: { modelo: ModeloPdf; logo: Buffer }) {
  const { cliente, vehiculo, filas, comentario } = modelo;
  return (
    <Document title={modelo.titulo} author="HOM" language="es-AR">
      <Page size="A4" style={estilos.pagina}>
        <View style={estilos.encabezado}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- es la imagen de react-pdf, no un <img>. */}
          <Image src={{ data: logo, format: "png" }} style={estilos.logo} />
          <View style={estilos.documento}>
            <Text style={[estilos.negrita, estilos.titulo]}>{modelo.titulo}</Text>
            <Text style={estilos.meta}>{modelo.generada}</Text>
            <Text style={estilos.meta}>{modelo.productor}</Text>
          </View>
        </View>

        <View style={estilos.datos}>
          <View style={estilos.bloque}>
            <Text style={estilos.etiqueta}>CLIENTE</Text>
            <Text style={estilos.dato} hyphenationCallback={cortes}>{cliente.nombre}</Text>
            <Text style={estilos.detalle} hyphenationCallback={cortes}>{cliente.detalle}</Text>
          </View>
          <View style={estilos.bloque}>
            <Text style={estilos.etiqueta}>VEHÍCULO</Text>
            <Text style={estilos.dato} hyphenationCallback={cortes}>{vehiculo.nombre}</Text>
            <Text style={estilos.detalle} hyphenationCallback={cortes}>{vehiculo.detalle}</Text>
          </View>
        </View>

        <Text style={[estilos.negrita, estilos.subtitulo]}>Opciones de cobertura</Text>
        <View style={estilos.tabla}>
          {/* Se repite si la tabla sigue en otra página. */}
          <View style={[estilos.fila, estilos.cabecera]} fixed>
            <Text style={estilos.colPlan}>COMPAÑÍA Y COBERTURA</Text>
            <Text style={estilos.colRotulo}>RÓTULO</Text>
            <Text style={estilos.colHora}>COTIZADA</Text>
            <Text style={estilos.colSuma}>SUMA ESTIMADA</Text>
            <Text style={estilos.colPrecio}>PRECIO POR MES</Text>
          </View>
          {filas.map((fila, i) => (
            <View key={i} style={estilos.fila} wrap={false}>
              <View style={estilos.colPlan}>
                <Text style={estilos.compania} hyphenationCallback={cortesDeColumna}>{fila.compania}</Text>
                <Text style={estilos.detalle} hyphenationCallback={cortesDeColumna}>{fila.cobertura}</Text>
              </View>
              <Text style={[estilos.colRotulo, estilos.rotulo, fila.destacada ? { color: COLOR.destacado } : {}]}>{fila.rotulo}</Text>
              <Text style={[estilos.colHora, estilos.celda]}>{fila.hora}</Text>
              <Text style={[estilos.colSuma, estilos.celda]}>{fila.suma}</Text>
              <Text style={[estilos.colPrecio, estilos.negrita, estilos.precio]}>{fila.precio}</Text>
            </View>
          ))}
        </View>
        <Text style={estilos.nota}>{modelo.nota}</Text>

        {comentario && (
          // Puede seguir en otra página: con muchos renglones no entra en una y react-pdf encimaría todo.
          <View style={estilos.comentario}>
            <Text style={estilos.comentarioTitulo}>{comentario.titulo}</Text>
            <Text style={estilos.comentarioTexto} hyphenationCallback={cortes}>{comentario.texto}</Text>
          </View>
        )}

        {/* En todas las páginas: con muchas opciones la tabla pasa a la siguiente. */}
        <Text style={estilos.pie} fixed>{modelo.leyenda}</Text>
      </Page>
    </Document>
  );
}

let logoLeido: Buffer | undefined;

// El logo es fijo (RN-17): se lee una vez por proceso. Si no se puede leer, lanza y no se genera nada (CA-20).
async function logoDeHom(): Promise<Buffer> {
  logoLeido ??= await readFile(join(process.cwd(), "public", "hom-logo.png"));
  return logoLeido;
}

export async function pdfDePropuesta(resumen: ResumenPropuesta, nombrePas: string, generadaEn: Date): Promise<Uint8Array> {
  const modelo = modeloDelPdf(resumen, nombrePas, generadaEn);
  return renderToBuffer(<Propuesta modelo={modelo} logo={await logoDeHom()} />);
}
