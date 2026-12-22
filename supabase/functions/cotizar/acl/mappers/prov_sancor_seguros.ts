// ACL Prov_Sancor_Seguros — REST pre-catalog (ERP-341 measured contract).
// El productor y su organizador pertenecen a la petición autenticada.

import {
  AppError,
  CotizacionCanonica,
  IProveedorACL,
  SolicitudCotizacion,
} from "../../../_shared/types.ts";
import { HttpClient } from "../../../_shared/httpClient.ts";

const PROVEEDOR_ID = "prov_sancor_seguros";
const MARGEN_RENOVACION_MS = 60_000;

const ERROR = {
  ramo: "ramo no soportado por el proveedor",
  postal: "falta el código postal",
  localidadFalta: "falta la localidad",
  localidad: "localidad no encontrada",
  vehiculo: "vehículo no encontrado",
  valor: "falta el valor del vehículo",
  documento: "falta el documento del conductor",
  noDisponible: "proveedor no disponible",
  sinRespuesta: "sin respuesta del proveedor",
} as const;

interface ConvenioSancor {
  readonly productorId: number;
  readonly organizadorId: number;
}

interface ConfigSancor {
  clientId: string;
  username: string;
  password: string;
  appClient: string;
  productCode: number;
}

interface TokenCache {
  id_token: string;
  expiraEn: number;
}

interface LocalidadWire {
  cityId?: string | number;
  cityName?: string;
  zipCode?: string | number;
}

interface PlanWire {
  success?: boolean;
  premium?: number;
  quotaPremiumMonthly?: number;
  module?: { coverageName?: string };
}

interface CotizacionWire {
  vehicleQuotation?: { plans?: PlanWire[] };
}

let tokenCache: TokenCache | null = null;
let nowMs = () => Date.now();

export function resetSancorTokenCacheForTests(): void {
  tokenCache = null;
}

export function setSancorNowForTests(fn: () => number): void {
  nowMs = fn;
}

function leerEnv(nombre: string): string | undefined {
  const valor = Deno.env.get(nombre);
  if (valor === undefined || valor === "") return undefined;
  return valor;
}

function leerNumero(nombre: string, defecto?: number): number | undefined {
  const crudo = leerEnv(nombre);
  if (crudo === undefined) return defecto;
  const n = Number(crudo);
  if (!Number.isFinite(n)) return undefined;
  return n;
}

function leerConfig(): ConfigSancor | "invalida" {
  const clientId = leerEnv("SANCOR_CLIENT_ID");
  const username = leerEnv("SANCOR_INTERMEDIARIO_USER");
  const password = leerEnv("SANCOR_INTERMEDIARIO_PASSWORD");
  const appClient = leerEnv("SANCOR_APP_CLIENT") ?? "Ceibo";
  const productCode = leerNumero("SANCOR_PRODUCT_CODE", 24);
  if (
    !clientId ||
    !username ||
    !password ||
    productCode === undefined
  ) {
    return "invalida";
  }
  return {
    clientId,
    username,
    password,
    appClient,
    productCode,
  };
}

function cabeceras(config: ConfigSancor, token?: string): Record<string, string> {
  const headers: Record<string, string> = { gss_apiclient_id: config.clientId };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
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

function es401(err: unknown): boolean {
  return err instanceof AppError && err.httpStatus === 401;
}

function mapearError(err: unknown): string {
  if (err instanceof AppError && err.code === "ABORTED") return ERROR.sinRespuesta;
  if (err instanceof Error && err.name === "AbortError") return ERROR.sinRespuesta;
  return ERROR.noDisponible;
}

function codigoSancor(infoauto: number): string {
  return String(infoauto).padStart(7, "0");
}

function normalizarNombre(nombre: string): string {
  return nombre.trim().toUpperCase().replace(/\s+/g, " ");
}

function fechaVigenciaDesde(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}T00:00:00`;
}

function usoSancor(uso: SolicitudCotizacion["uso"]): number {
  return uso === "comercial" ? 4 : 2;
}

export class ProvSancorSegurosACL implements IProveedorACL {
  readonly proveedorId = PROVEEDOR_ID;
  httpClient: HttpClient;

  constructor(
    httpClient: HttpClient,
    private readonly convenio: ConvenioSancor,
  ) {
    this.httpClient = httpClient;
  }

  async cotizar(
    solicitud: SolicitudCotizacion,
    signal: AbortSignal,
  ): Promise<CotizacionCanonica[]> {
    if (signal.aborted) {
      return errorItem("aborted");
    }
    try {
      if (solicitud.ramo !== "automotor" || !solicitud.vehiculo) {
        return errorItem(ERROR.ramo);
      }
      if (!solicitud.codigoPostal) return errorItem(ERROR.postal);
      if (!solicitud.localidad) return errorItem(ERROR.localidadFalta);
      if (solicitud.vehiculo.infoauto === undefined) return errorItem(ERROR.vehiculo);
      if (solicitud.sumaAsegurada === undefined || !Number.isFinite(solicitud.sumaAsegurada)) {
        return errorItem(ERROR.valor);
      }
      const dni = solicitud.conductor?.dni;
      if (!dni || !/^\d+$/.test(dni)) return errorItem(ERROR.documento);

      const { productorId, organizadorId } = this.convenio;
      if (
        !Number.isSafeInteger(productorId) || productorId <= 0 ||
        !Number.isSafeInteger(organizadorId) || organizadorId <= 0
      ) return errorItem(ERROR.noDisponible);
      const config = leerConfig();
      if (config === "invalida") return errorItem(ERROR.noDisponible);

      const token = await this.obtenerIdToken(config, signal);
      const cityCode = await this.buscarCityCode(
        config,
        token,
        solicitud.codigoPostal,
        solicitud.localidad,
        signal,
      );
      if (cityCode === undefined) return errorItem(ERROR.localidad);

      const request = this.toProveedorRequest(solicitud, config.productCode, this.convenio, cityCode, dni);
      try {
        return await this.cotizarConToken(config, token, request, signal);
      } catch (err) {
        if (!es401(err) || tokenCache === null) throw err;
        tokenCache = null;
        const nuevo = await this.obtenerIdToken(config, signal);
        return await this.cotizarConToken(config, nuevo, request, signal);
      }
    } catch (err) {
      return errorItem(mapearError(err));
    }
  }

  private async obtenerIdToken(config: ConfigSancor, signal: AbortSignal): Promise<string> {
    const ahora = nowMs();
    if (tokenCache && ahora < tokenCache.expiraEn - MARGEN_RENOVACION_MS) {
      return tokenCache.id_token;
    }
    const response = await this.httpClient.post<{
      id_token?: string;
      access_token?: string;
      expires_in?: number;
    }>(
      "/v2/security/auth0/token",
      {
        username: config.username,
        password: config.password,
        app_client: config.appClient,
      },
      signal,
      cabeceras(config),
    );
    if (!response.id_token) {
      throw new AppError("id_token ausente", "TOKEN_PROVEEDOR");
    }
    const expiresInS = response.expires_in ?? 3600;
    tokenCache = {
      id_token: response.id_token,
      expiraEn: ahora + expiresInS * 1000,
    };
    return response.id_token;
  }

  private async buscarCityCode(
    config: ConfigSancor,
    token: string,
    codigoPostal: string,
    localidad: string,
    signal: AbortSignal,
  ): Promise<number | undefined> {
    const path = `/localities?zipCode=${encodeURIComponent(codigoPostal)}&countryCode=AR`;
    const respuesta = await this.httpClient.get<{ localities?: LocalidadWire[] }>(
      path,
      signal,
      cabeceras(config, token),
    );
    const lista = Array.isArray(respuesta?.localities) ? respuesta.localities : [];
    const buscado = normalizarNombre(localidad);
    const coincidentes = lista.filter((l) =>
      typeof l.cityName === "string" && normalizarNombre(l.cityName) === buscado
    );
    const elegida = coincidentes.length === 1 ? coincidentes[0] : undefined;
    if (!elegida || Number(elegida.zipCode) !== Number(codigoPostal)) return undefined;
    const id = Number(elegida.cityId);
    return Number.isSafeInteger(id) && id > 0 ? id : undefined;
  }

  private async cotizarConToken(
    config: ConfigSancor,
    token: string,
    request: unknown,
    signal: AbortSignal,
  ): Promise<CotizacionCanonica[]> {
    const response = await this.httpClient.post<CotizacionWire>(
      "/quotations/vehicle/automotive",
      request,
      signal,
      cabeceras(config, token),
    );
    // premium es anual. No sustituir una cuota mensual ausente por ese importe.
    const planes = (response.vehicleQuotation?.plans ?? []).filter(
      (p): p is PlanWire & { quotaPremiumMonthly: number } =>
        p.success === true && typeof p.quotaPremiumMonthly === "number" &&
        Number.isFinite(p.quotaPremiumMonthly) && p.quotaPremiumMonthly > 0,
    );
    if (planes.length === 0) return errorItem(ERROR.noDisponible);
    const desde = (request as { vehicleQuotation: { policyPeriodStartEffectiveDate: string } })
      .vehicleQuotation.policyPeriodStartEffectiveDate;
    return planes.map((plan) => this.toCanonical(plan, desde));
  }

  private toProveedorRequest(
    solicitud: SolicitudCotizacion,
    productCode: number,
    convenio: ConvenioSancor,
    cityCode: number,
    dni: string,
  ): unknown {
    const vehiculo = solicitud.vehiculo!;
    return {
      vehicleQuotation: {
        person: {
          identificationType: "D",
          identificationNumber: Number(dni),
          isJuridicPerson: false,
        },
        currencyCode: 1,
        productCode,
        policyPeriodStartEffectiveDate: fechaVigenciaDesde(),
        policyVigencyCode: 1,
        policyPaymentPeriodicityCode: 5,
        policyQuotas: 12,
        intermediary: {
          prodProducerCode: convenio.productorId,
          upperProducerCode: convenio.organizadorId,
        },
        zone: {
          postalCode: Number(solicitud.codigoPostal),
          cityCode,
        },
        vehicle: {
          vehicleCode: codigoSancor(vehiculo.infoauto!),
          vehicleYear: vehiculo.anio,
          yearSuggestedValue: solicitud.sumaAsegurada,
          vehicleUseTypeCode: usoSancor(solicitud.uso),
          vehicleTrackingEquipment: false,
          ...(solicitud.ceroKm === true ? { zeroKM: true } : {}),
        },
        conditionCode: 4,
      },
    };
  }

  private toCanonical(plan: PlanWire & { quotaPremiumMonthly: number }, vigenciaDesde: string): CotizacionCanonica {
    const hasta = new Date(vigenciaDesde);
    if (!Number.isNaN(hasta.getTime())) hasta.setFullYear(hasta.getFullYear() + 1);
    return {
      proveedorId: PROVEEDOR_ID,
      prima: plan.quotaPremiumMonthly,
      moneda: "ARS",
      cobertura: plan.module?.coverageName ?? "",
      vigenciaDesde,
      vigenciaHasta: Number.isNaN(hasta.getTime()) ? "" : hasta.toISOString(),
      estimado: false,
    };
  }
}
