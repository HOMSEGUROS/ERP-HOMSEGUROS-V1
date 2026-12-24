// ACL Prov_Mercantil_Andina — ERP-241
// Wire: APIS/MercantilAndina/REQUEST-COTIZAR-AUTO.md
// Solo HttpClient. Sin imports de otros mappers.

import {
  AppError,
  CotizacionCanonica,
  IProveedorACL,
  SolicitudCotizacion,
} from "../../../_shared/types.ts";
import { HttpClient } from "../../../_shared/httpClient.ts";
import {
  cabecerasAuth,
  type ConfigMercantil,
  es401,
  invalidarToken,
  leerConfig,
  obtenerJWT,
} from "../../../_shared/mercantil.ts";

// Los tests del ACL siguen importando estos ganchos desde acá.
export {
  resetMercantilTokenCacheForTests,
  setMercantilNowForTests,
} from "../../../_shared/mercantil.ts";

const PROVEEDOR_ID = "prov_mercantil_andina";

const ERROR = {
  ramo: "ramo no soportado por el proveedor",
  postal: "falta el código postal",
  localidadFalta: "falta la localidad",
  noDisponible: "proveedor no disponible",
  localidad: "localidad no encontrada",
  vehiculo: "vehículo no encontrado",
  sinRespuesta: "sin respuesta del proveedor",
} as const;

// Las listas de Mercantil vienen envueltas: { datos: [...], cantidad: n } (medido en apidev, ERP-327).
interface ListaWire<T> {
  datos?: T[];
  cantidad?: number;
}

interface LocalidadWire {
  inder?: number;
  codigoPostal?: number;
  nombre?: string;
  nombreProvincia?: string;
}

interface VehiculoWire {
  infoauto?: number;
}

interface ResultadoPlan {
  texto?: string;
  producto?: string;
  desglose?: { total?: { prima?: number; iva?: number; premio?: number } };
  error?: string;
}

interface RespuestaCotizacion {
  id?: number;
  resultado?: ResultadoPlan[];
  fecha_cotizacion?: string;
}

function errorItem(error: string): CotizacionCanonica[] {
  return [
    {
      proveedorId: PROVEEDOR_ID,
      prima: 0,
      moneda: "ARS",
      cobertura: "",
      vigenciaDesde: "",
      vigenciaHasta: "",
      error,
      estimado: true,
    },
  ];
}

function mapearError(err: unknown): string {
  if (err instanceof AppError && err.code === "ABORTED") return ERROR.sinRespuesta;
  return ERROR.noDisponible;
}

const ACENTOS: Record<string, string> = {
  Á: "A", À: "A", Ä: "A", Â: "A",
  É: "E", È: "E", Ë: "E", Ê: "E",
  Í: "I", Ì: "I", Ï: "I", Î: "I",
  Ó: "O", Ò: "O", Ö: "O", Ô: "O",
  Ú: "U", Ù: "U", Ü: "U", Û: "U",
};

// La API de localidades ignora mayúsculas pero no tildes: "Bahía Blanca" devuelve 0 resultados y
// "BAHIA BLANCA" sí. La Ñ se conserva ("NUÑEZ" funciona, "NUNEZ" no). Medido en apidev, ERP-327.
function normalizarNombre(nombre: string): string {
  return nombre
    .trim()
    .toUpperCase()
    .replace(/[ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛ]/g, (c) => ACENTOS[c] ?? c)
    .replace(/\s+/g, " ");
}

interface ConvenioMercantil {
  readonly productorId: number;
}

export class ProvMercantilAndinaACL implements IProveedorACL {
  readonly proveedorId = PROVEEDOR_ID;
  httpClient: HttpClient;

  constructor(httpClient: HttpClient, private readonly convenio: ConvenioMercantil) {
    this.httpClient = httpClient;
  }

  async cotizar(
    solicitud: SolicitudCotizacion,
    signal: AbortSignal,
  ): Promise<CotizacionCanonica[]> {
    try {
      if (solicitud.ramo !== "automotor" || !solicitud.vehiculo) {
        return errorItem(ERROR.ramo);
      }
      if (!solicitud.codigoPostal) {
        return errorItem(ERROR.postal);
      }
      const nombreLocalidad = solicitud.localidad ? normalizarNombre(solicitud.localidad) : "";
      if (!nombreLocalidad) {
        return errorItem(ERROR.localidadFalta);
      }
      const { productorId } = this.convenio;
      if (!Number.isSafeInteger(productorId) || productorId <= 0) return errorItem(ERROR.noDisponible);
      const config = leerConfig();
      if (config === "invalida") {
        return errorItem(ERROR.noDisponible);
      }

      const token = await obtenerJWT(this.httpClient, config, signal);
      // Localidad y vehículo no dependen entre sí: se piden a la vez (ahorra ~1,5 s de la cadena).
      const [localidad, infoauto] = await Promise.all([
        this.buscarLocalidad(config, token, nombreLocalidad, solicitud.codigoPostal, signal),
        solicitud.vehiculo.infoauto !== undefined
          ? Promise.resolve(solicitud.vehiculo.infoauto)
          : this.buscarInfoauto(config, token, solicitud.vehiculo, signal),
      ]);
      if (!localidad) return errorItem(ERROR.localidad);
      if (infoauto === undefined) return errorItem(ERROR.vehiculo);

      const { comision, bonificacion } = config;
      const request = this.toProveedorRequest(
        solicitud, { comision, bonificacion }, this.convenio, localidad, infoauto,
      );
      try {
        return await this.cotizarConToken(config, token, request, signal);
      } catch (err) {
        if (!es401(err) || !invalidarToken()) throw err;
        const nuevo = await obtenerJWT(this.httpClient, config, signal);
        return await this.cotizarConToken(config, nuevo, request, signal);
      }
    } catch (err) {
      return errorItem(mapearError(err));
    }
  }

  private async cotizarConToken(
    config: ConfigMercantil,
    token: string,
    request: unknown,
    signal: AbortSignal,
  ): Promise<CotizacionCanonica[]> {
    const response = await this.httpClient.post<RespuestaCotizacion>(
      "/cotizaciones/v2/auto",
      request,
      signal,
      cabecerasAuth(config, token),
    );
    const resultado = (response.resultado ?? []).filter((p) => {
      const importe = p.desglose?.total?.premio;
      return typeof importe === "number" && Number.isFinite(importe) && importe > 0;
    });
    if (resultado.length === 0) {
      return errorItem(ERROR.noDisponible);
    }
    return resultado.map((plan) => this.toCanonical(plan, response));
  }

  private async buscarLocalidad(
    config: ConfigMercantil,
    token: string,
    nombre: string,
    codigoPostal: string,
    signal: AbortSignal,
  ): Promise<LocalidadWire | undefined> {
    const path = `/generales/v1/localidades?q=${encodeURIComponent(nombre)}`;
    const respuesta = await this.httpClient.get<ListaWire<LocalidadWire>>(
      path,
      signal,
      cabecerasAuth(config, token),
    );
    const lista = Array.isArray(respuesta?.datos) ? respuesta.datos : [];
    // La búsqueda es parcial y por nombre ("TANDIL" trae también "EL TANDIL", de Salta): se filtra por CP.
    const cp = Number(codigoPostal);
    const coincidentes = lista.filter((l) =>
      l.codigoPostal === cp && typeof l.inder === "number" &&
      typeof l.nombre === "string" && normalizarNombre(l.nombre) === nombre
    );
    if (coincidentes.length !== 1) return undefined;
    console.log(
      JSON.stringify({
        proveedorId: PROVEEDOR_ID,
        codigoPostal,
        localidades: lista.length,
        coincidentes: coincidentes.length,
      }),
    );
    return coincidentes[0];
  }

  private async buscarInfoauto(
    config: ConfigMercantil,
    token: string,
    vehiculo: { marca: string; modelo: string; anio: number },
    signal: AbortSignal,
  ): Promise<number | undefined> {
    const q = `${vehiculo.marca} ${vehiculo.modelo}`;
    const path =
      `/vehiculos/v1/?q=${encodeURIComponent(q)}&anio=${encodeURIComponent(String(vehiculo.anio))}&tipo=AUTO`;
    const respuesta = await this.httpClient.get<ListaWire<VehiculoWire>>(
      path,
      signal,
      cabecerasAuth(config, token),
    );
    const lista = Array.isArray(respuesta?.datos) ? respuesta.datos : [];
    const primero = lista[0];
    if (!primero || typeof primero.infoauto !== "number") return undefined;
    if (lista.length > 1) {
      // Varias versiones del mismo modelo (3P y 5P): se toma la primera y queda registrado.
      console.log(
        JSON.stringify({
          proveedorId: PROVEEDOR_ID,
          anio: vehiculo.anio,
          versiones: lista.length,
          infoautoElegido: primero.infoauto,
        }),
      );
    }
    return primero.infoauto;
  }

  private toProveedorRequest(
    solicitud: SolicitudCotizacion,
    config: Pick<ConfigMercantil, "comision" | "bonificacion">,
    convenio: ConvenioMercantil,
    localidad: LocalidadWire,
    infoauto: number,
  ): unknown {
    const uso = solicitud.uso === "comercial" ? 2 : 1;
    const cp = Number(solicitud.codigoPostal);
    return {
      localidad: {
        codigo_postal: Number.isFinite(cp) ? cp : localidad.codigoPostal ?? 0,
        id: localidad.inder ?? 0,
      },
      vehiculo: {
        infoauto,
        anio: solicitud.vehiculo?.anio ?? 0,
        uso,
        gnc: solicitud.gnc ?? false,
        rastreo: 0,
      },
      comision: config.comision,
      bonificacion: config.bonificacion,
      periodo: 1,
      cuotas: 1,
      pago: { tipo_pago: "C" },
      ajuste_suma: 0,
      iva: 5,
      desglose: true,
      productor: { id: convenio.productorId },
    };
  }

  private toCanonical(plan: ResultadoPlan, response: RespuestaCotizacion): CotizacionCanonica {
    const desde = response.fecha_cotizacion ?? "";
    return {
      proveedorId: PROVEEDOR_ID,
      prima: plan.desglose?.total?.premio ?? 0,
      moneda: "ARS",
      cobertura: plan.texto ?? plan.producto ?? "",
      vigenciaDesde: desde,
      vigenciaHasta: this.calcularVigenciaHasta(desde),
      estimado: false,
    };
  }

  private calcularVigenciaHasta(desde: string): string {
    const base = desde ? new Date(desde) : new Date();
    if (Number.isNaN(base.getTime())) {
      const fallback = new Date();
      fallback.setUTCMonth(fallback.getUTCMonth() + 1);
      return fallback.toISOString();
    }
    base.setUTCMonth(base.getUTCMonth() + 1);
    return base.toISOString();
  }
}
