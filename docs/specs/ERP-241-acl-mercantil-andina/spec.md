# Spec: ACL de Mercantil Andina y conexión de `POST /cotizar` (ERP-241)

| | |
|---|---|
| **US** | ERP-241 · https://garridomateosys.atlassian.net/browse/ERP-241 (ACL). Cubre además: ERP-242 · https://garridomateosys.atlassian.net/browse/ERP-242 (quitar el 501 y conectar handler → Servicio → Orquestador → ACLs), ERP-243 · https://garridomateosys.atlassian.net/browse/ERP-243 (tests de contrato Deno), ERP-244 · https://garridomateosys.atlassian.net/browse/ERP-244 (variables de entorno en el despliegue) |
| **Épica** | Sin épica asignada en Jira (las cuatro son Historia/Tarea sueltas, labels `acl`, `edge-functions`, `mercantil`) |
| **CU origen** | CU-17-AUT `docs/casos-de-uso/PAS/multicotizador/masivo/automotor/CU-17-AUT-Multicotizador_Cargar_Riesgo.md` · CU-18-AUT `docs/casos-de-uso/PAS/multicotizador/masivo/automotor/CU-18-AUT-Multicotizador_Comparar_Cotizaciones.md` |
| **Tipo** | Integración |
| **Estado** | Aprobada (2026-11-30, con excepción a la guía: ver «Riesgos aceptados») |
| **Autor** | Agente BACKEND (IA), borrador de diseño para Mateo Garrido (asignado a ERP-241/242); puede aprovecharlo o descartarlo |
| **Revisor** | Yaco (aprobación del autor del pedido, sin segundo revisor; la excepción se ratifica con Mateo) |
| **Fecha** | 2026-11-26 |

> **TL;DR**
> - **Decisiones:** ACL de Mercantil (solo Automotor) devuelve un elemento por plan (`estimado: false`); `POST /cotizar` deja de responder 501 y conecta solo Mercantil; contrato canónico con `estimado` obligatorio y array plano; errores por texto de catálogo; constantes del request fijas.
> - **Riesgo ALTO:** credenciales de un tercero, contratos que consume el front y endpoint sin JWT. No se despliega a un entorno expuesto hasta ERP-300.
> - **Supuestos aceptados abiertos:** SUP-4, SUP-14, SUP-15 y SUP-17 (valores propuestos; ver «Riesgos aceptados»).
> - **Pendiente fuera de la spec:** ERP-300 (JWT), ERP-301 (credenciales versionadas), ERP-302 a ERP-305 (confirmaciones).
>
> **Desvío 2026-12-06 (ERP-241):** el canónico vigente usa `ramo: "automotor" | "hogar"`, no `"AU"`. El ACL cotiza solo `automotor`. El handler exige `vehiculo` en automotor y deja pasar los opcionales `codigoPostal`, `uso`, `gnc`, `ceroKm` y `sumaAsegurada`. No se despliega a un entorno expuesto hasta ERP-244 y ERP-300. Los archivos ACL de Zurich/Sancor/Allianz/stub en disco vienen de ERP-242; la lista de producción sigue siendo solo Mercantil (CA-15).
>
> **Desvío 2026-12-09 (ERP-330):** en automotor, `conductor` y `coberturaDeseada` son opcionales en `POST /cotizar`; si vienen, se validan igual. En hogar siguen obligatorios. El front no los tiene y Mercantil no los usa (SUP-8, PA-5). Ver ADR-007.

> Fuentes de este borrador: criterios de aceptación leídos de Jira (ERP-241, 242, 243, 244, vía conector Atlassian el 2026-11-26), ADR-002, 004, 005, 006, 007, 008, 009, 010, 011, 012, 014, 015, el código de `supabase/functions/` en `origin/main@585052d` y los materiales de `front/src/lib/mercantil/` y `APIS/MercantilAndina/`. Donde Jira, ADR y código discrepan se **frenó y se registró** como pregunta abierta; no se decidió.

## 1. Contexto y objetivo

El multicotizador de Automotor (CU-17, CU-18) necesita consultar en paralelo a las compañías y devolver una comparación parcial. Hoy `POST /cotizar` valida el body y responde `501 NOT_IMPLEMENTED` (`supabase/functions/cotizar/handler.ts:167-171`), y el ACL de Mercantil Andina existe pero no es consumible: no está cableado, no compila contra los contratos vigentes y mapea una respuesta que no coincide con el wire real (ver §4, «Brechas verificadas»). La lógica de Mercantil que sí funciona vive en el front (`front/src/lib/mercantil/`), duplicada de forma temporal según ADR-014.

Esta spec fija el diseño para que `POST /cotizar` devuelva cotizaciones reales de Mercantil Andina (ramo Automotor) (las demás compañías quedan fuera de esta spec, PA-10), siguiendo ADR-002 (Aggregator + ACL), ADR-014 (Mercantil como ACL) y ADR-015 (múltiples planes por proveedor).

**Objetivo:** un `POST /cotizar` válido de ramo Automotor responde `200` con un `CotizacionCanonica[]` plano que incluye un elemento por plan real devuelto por Mercantil (`estimado: false`) y cualquier falla de un proveedor degrada a un elemento con `error` sin romper la respuesta.

**Clasificación de riesgo: ALTO** (decidir revisión independiente del PR de implementación). Motivos: (a) maneja credenciales y secretos de un tercero (Mercantil) en variables de entorno y en un token JWT en memoria; (b) cambia contratos que consume el front (`IProveedorACL.cotizar` pasa a devolver array, `CotizacionCanonica.estimado` pasa a obligatorio, el endpoint deja de responder 501); (c) expone un endpoint que dispara llamadas con una credencial compartida de la compañía y recibe PII (DNI, fecha de nacimiento, patente), con la autenticación todavía sin implementar: la validación del JWT del PAS (ADR-006) es prerrequisito para usarlo fuera de desarrollo y va como historia aparte (PA-9, resuelta); hasta entonces el endpoint queda solo para pruebas locales; (d) toca variables de entorno de despliegue.

## 2. Alcance

**Dentro:**
- `ProvMercantilAndinaACL` real, solo ramo Automotor (`ramo: "automotor"`; la spec original decía `"AU"`), con el flujo token → (localidad) → vehículo → cotizar (ERP-241).
- Conexión de `POST /cotizar`: handler → `ServicioCotizacion` → `Orquestador` → lista de ACLs **con solo Mercantil Andina**, y eliminación del `501` del flujo normal (ERP-242). *Diferencia con Jira ERP-242*, que pide además los ACL mock de Sancor, Zurich y Allianz: quedan fuera por decisión del usuario (PA-10, resuelta); Jira debería ajustarse.
- CORS: el origen permitido sale de una variable de entorno, sin `*` (ADR-005, ADR-007; PA-9). El nombre de la variable se define en el plan.
- Ajustes mínimos a contratos compartidos necesarios para lo anterior: `IProveedorACL.cotizar` devuelve `Promise<CotizacionCanonica[]>`; `CotizacionCanonica.estimado: boolean` obligatorio (ADR-015); `SolicitudCotizacion` incorpora campos **opcionales** `codigoPostal`, `uso`, `gnc`, `ceroKm` y `sumaAsegurada` (PA-1, PA-2; aditivo, no rompe al front); aplanado de arrays en el orquestador; el error de `HttpClient` expone el status HTTP (PA-11); correcciones de import/uso de `AppError` en `httpClient.ts` y `handler.ts` (ver «Brechas verificadas»). **Enmienda ERP-327:** también `localidad` (nombre) y `vehiculo.infoauto`, opcionales, porque la API de Mercantil busca la localidad por nombre y no por CP.
- Tests de contrato Deno del ACL sin red real: éxito, falla y cache de token (ERP-243).
- Definición de las variables de entorno de Mercantil y cómo se cargan en el despliegue, sin valores en el repo (ERP-244).

**Fuera de alcance:**
- Ramos Hogar, Consorcio y Comercio (ADR-008, CU-17b); Mercantil solo cotiza Automotor en v1.
- Integración real **y mocks** de Sancor, Zurich y Allianz (decisión del usuario, PA-10: por ahora la lista de ACLs es solo Mercantil; ADR-015 y CU-18 RN_1 asumen las demás compañías y se retomarán en otra historia) y La Segunda (ADR-016: sin web services).
- Circuit Breaker real (ADR-003 diferido, ADR-009): v1 conserva `isOpen()` siempre `false` con logs estructurados.
- Persistencia de cotizaciones (`ICotizacionRepository` queda como stub, ADR-011) y trazabilidad técnica de cada consulta (CU-18 SUP_10).
- Consumo del hub desde `front/` y baja de `front/src/lib/mercantil/` (ADR-014 la deja como duplicado temporal).
- Reintento por compañía (CU-18 3a.3/3a.4): requiere definir el contrato de reintento; no está en los criterios de Jira.
- Implementación de la validación JWT de Supabase Auth en el handler (ADR-006): historia aparte, prerrequisito para usar el servicio fuera de desarrollo (PA-9). Mientras tanto el endpoint queda solo para pruebas locales y no se despliega a un entorno expuesto.
- Limpieza y rotación de las credenciales ya versionadas (PA-8): pendiente de seguridad abierto, tarea aparte.
- Filtrado de planes por cobertura deseada: lo hace el front (PA-5).
- Endpoints de emisión o cartera de Mercantil.

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| ACL Mercantil | `supabase/functions/cotizar/acl/mappers/prov_mercantil_andina.ts` | modificado (reescritura del existente) |
| Tests del ACL | `supabase/functions/cotizar/acl/mappers/prov_mercantil_andina.test.ts` | nuevo |
| Contratos canónicos | `supabase/functions/_shared/types.ts` | modificado (`IProveedorACL`, `estimado`) |
| Cliente HTTP | `supabase/functions/_shared/httpClient.ts` | modificado (import de `AppError` como valor; cabeceras; ver PA-11) |
| Orquestador | `supabase/functions/cotizar/orquestador.ts` | modificado (aplanado, timeout efectivo, errores seguros) |
| Servicio | `supabase/functions/cotizar/servicio.ts` | sin cambios previstos (ya cumple ADR-011) |
| Handler | `supabase/functions/cotizar/handler.ts` | modificado (quitar 501, componer y delegar, import de `AppError`) |
| Entry point | `supabase/functions/cotizar/index.ts` | modificado (origen CORS desde variable de entorno, sin `*`) |
| Variables de entorno | Secrets de Edge Functions del proyecto Supabase y archivo local no versionado | configuración, no código (ERP-244) |

## 4. Diseño

El ACL traduce `SolicitudCotizacion` al wire de Mercantil y la respuesta al modelo canónico, aislando al orquestador de los detalles del proveedor (ADR-002). Las decisiones marcadas «propuesta» no están en ADR/Jira/código y figuran como SUP-n o PA-n.

### 4.1 Flujo

Flujo de `POST /cotizar` (ERP-242):

1. `index.ts` enruta `POST /cotizar` al handler (existente).
2. El handler lee el body con límite de 64 KB y valida la forma según ADR-007/ADR-008. Si falla: `400 SOLICITUD_INVALIDA` sin invocar nada más.
3. El handler arma la composición: `HttpClient` + `CircuitBreaker` por proveedor (`getOrCreateCB`, registry en memoria del isolate), la lista de ACLs (solo `ProvMercantilAndinaACL`, PA-10), el `Orquestador` y el `ServicioCotizacion` con `CotizacionRepositoryStub`. No se crea `SupabaseClient` (ADR-011). Decisión aprobada (SUP-9): la composición se arma **por request** (barata) para poder leer la configuración en runtime; el registry de CB y la caché de token son de módulo y persisten mientras viva el isolate.
4. `ServicioCotizacion.cotizar(solicitud, orquestador.cotizarEnParalelo)` delega en el orquestador.
5. El orquestador lanza las ACL de la lista (hoy una sola, pero el fan-out queda listo para sumar compañías) en paralelo con `Promise.allSettled` y un `AbortController` global de 4 s (ADR-009). Cada promesa se compite contra la señal de aborto para que una ACL que ignore la señal no extienda la respuesta más allá de 4 s (ADR-009: «las trata como rechazadas tras el timeout global»). **Enmienda ERP-327:** el límite de 4 s es el valor por defecto del `Orquestador`; para Mercantil el handler le pasa uno propio de 25 s, porque cotizar solo tarda ~11 a 12 s (medido en apidev).
6. Cada resultado fulfilled aporta su `CotizacionCanonica[]`; cada rechazo o aborto aporta un único elemento `prima: 0`, `estimado: true`, `error` seguro (ADR-015). Se aplana todo en un array (ADR-015, paso 3).
7. El handler responde `200` con el array JSON. `200` también cuando todos los elementos traen `error` (CU-18 4a: la pantalla decide qué mostrar).

Flujo interno de `ProvMercantilAndinaACL.cotizar(solicitud, signal)` (ERP-241):

1. Si `solicitud.ramo !== "automotor"` o falta `vehiculo`: un elemento de error (SUP-12).
2. Lee la configuración con `Deno.env.get` **dentro de `cotizar`** (no al importar el módulo); si falta una variable obligatoria: un elemento de error, sin lanzar (ERP-244: «no falla por variable faltante»).
3. Token: si hay JWT cacheado vigente, lo reutiliza; si no, `POST /credenciales/v2/` (§4.4).
4. Localidad y vehículo: se piden **a la vez**. Localidad: `GET /generales/v1/localidades?q=<nombre>` con el nombre normalizado (mayúsculas y sin tildes, conserva la Ñ), y la respuesta `{ datos: [...] }` se **filtra por `codigoPostal`**; si queda más de una toma la primera y deja registro en el log (solo CP y cantidades, sin PII; SUP-14). Vehículo: si la solicitud trae `vehiculo.infoauto` no se busca; si no, `GET /vehiculos/v1/?q=<marca modelo>&anio=<año>&tipo=AUTO` y, con varias versiones, toma la primera y lo registra. Sin `codigoPostal`: «falta el código postal». Sin `localidad`: «falta la localidad». Sin coincidencias: «localidad no encontrada» o «vehículo no encontrado». (Enmienda ERP-327: la API **no** busca por CP; contrato real en `APIS/MercantilAndina/WIRE-REAL.md`.)
5. Vehículo: `GET /vehiculos/v1/?q=<marca modelo>&anio=<anio>&tipo=AUTO` → `infoauto` (SUP-1).
6. `POST /cotizaciones/v2/auto` con `Authorization: Bearer <token>` y el body wire (§4.4).
7. Mapea cada `resultado[]` a un `CotizacionCanonica` (§4.4). Cualquier fallo en 1–7 devuelve un único elemento de error y nunca relanza.

### Brechas verificadas del código actual (`origin/main@585052d`)

Hallazgos que el diseño corrige; ninguno fue modificado en este borrador.

| # | Hallazgo | Evidencia |
|---|---|---|
| B-1 | `IProveedorACL.cotizar` devuelve `Promise<CotizacionCanonica>` (un elemento); ADR-015 y Jira exigen `Promise<CotizacionCanonica[]>`. | `_shared/types.ts:68-73`; `prov_mercantil_andina.ts:267-270` |
| B-2 | `estimado` es opcional (`estimado?`); ADR-015 lo define `estimado: boolean`. | `_shared/types.ts:61` |
| B-3 | El ACL usa `httpClient` (variable inexistente) en vez de `this.httpClient` al cotizar: no compila. | `prov_mercantil_andina.ts:312` |
| B-4 | El ACL importa `AppError` de `httpClient.ts`, que no lo exporta (vive en `_shared/types.ts`). | `prov_mercantil_andina.ts:35`; `_shared/httpClient.ts:15` |
| B-5 | `httpClient.ts` y `handler.ts` importan `AppError` con `import type` y luego hacen `new AppError(...)` / `instanceof AppError`: falla en compilación/ejecución. | `_shared/httpClient.ts:15,34`; `handler.ts:17,39,174` |
| B-6 | Toda la configuración se lee y valida **al importar el módulo** (`env(...)` a nivel de módulo): una variable faltante tira la Edge Function entera, incluidos los mocks. | `prov_mercantil_andina.ts:51-62` |
| B-7 | Hay valores por defecto en el código para el id de productor, la localidad y el código postal, y la base apunta por defecto al entorno de pruebas del proveedor; contradice «nada hardcodeado». | `prov_mercantil_andina.ts:51,57-59` |
| B-8 | El comentario de cabecera del ACL incluye un usuario y una contraseña de ejemplo del entorno de pruebas. | `prov_mercantil_andina.ts:19-20` |
| B-9 | El ACL mapea una respuesta `{ sumaAsegurada, planes }` (un solo valor); el wire real devuelve `resultado[]` con un elemento por plan y `desglose.total`. `prima` hoy sería la suma asegurada, no una prima. | `prov_mercantil_andina.ts:226-251` vs `APIS/MercantilAndina/cotizar-palio.json:34-84` |
| B-10 | El caché de token aplica el margen de 60 s dos veces (al guardar y al leer): renueva ~120 s antes del vencimiento, no 60 s. | `prov_mercantil_andina.ts:85,119` |
| B-11 | La ACL devuelve `err.message` crudo al usuario salvo dos códigos; `HttpClient` arma mensajes con URL base y path. Viola ADR-010 («sin URLs internas»). | `prov_mercantil_andina.ts:333-336`; `_shared/httpClient.ts:36,58,67` |
| B-12 | `HttpClient.post` con `headersOverride` **reemplaza** las cabeceras por defecto: la llamada a `/cotizaciones/v2/auto` no envía `content-type: application/json`. | `_shared/httpClient.ts:40-42`; `prov_mercantil_andina.ts:312-320` |
| B-13 | `HttpClient` no emite los logs HTTP de ADR-010 (`proveedorId`, status, latencia, tamaño); solo lo hace el CB con `proveedorId`. | `_shared/httpClient.ts`; `_shared/circuitBreaker.ts:37-59` |
| B-14 | El orquestador no aplana; ante rechazo usa `constructor.name` como `proveedorId`, `estimado: false` y el `message` de la excepción; y espera `allSettled` sin competir contra el timeout (una ACL que ignora la señal bloquea la respuesta). | `orquestador.ts:48-67` |
| B-15 | Los mocks Sancor, Zurich y Allianz no existen en `acl/mappers/` (Jira ERP-242 los da por «existentes»; ADR-005 nombra `sancor.ts`/`stub.ts`). Resuelto por decisión: quedan fuera de alcance y ERP-242 conecta solo Mercantil (PA-10). | `ls supabase/functions/cotizar/acl/mappers` |
| B-16 | El handler solo mide `Content-Length` (un body chunked evade el límite de 64 KB) y exige `vehiculo` como opcional aun con `ramo: "AU"`; `BODY_INVALIDO` (ADR-005) nunca se emite. | `handler.ts:156-165,103` |
| B-17 | Para un `AppError` cualquiera el handler responde 400, incluso errores que no son de validación. | `handler.ts:174-179` |

### 4.4 Contratos

#### Contrato HTTP de `POST /cotizar` (ADR-005, ADR-007)

```
POST /cotizar
Content-Type: application/json
(sin validación de JWT en esta spec: historia aparte, PA-9; uso solo local hasta entonces)

Request (SolicitudCotizacion, ramo AU; datos sintéticos; los campos
codigoPostal, uso, gnc, ceroKm y sumaAsegurada son OPCIONALES):
{
  "ramo": "automotor",
  "conductor": { "dni": "00000000-TEST", "fechaNacimiento": "1990-01-01" },
  "coberturaDeseada": "terceros_completo",
  "vehiculo": { "marca": "MARCA-TEST", "modelo": "MODELO-TEST", "anio": 2020, "patente": "AA000TEST" },
  "codigoPostal": "0000",
  "uso": "particular",
  "gnc": false,
  "ceroKm": false,
  "sumaAsegurada": 1000000
}

200: CotizacionCanonica[]  (array plano; todos los planes de Mercantil; la cobertura deseada se filtra en el front)
[
  { "proveedorId": "prov_mercantil_andina", "prima": 1000, "moneda": "ARS",
    "cobertura": "PLAN-TEST-A", "vigenciaDesde": "2026-01-01T00:00:00.000Z",
    "vigenciaHasta": "2026-02-01T00:00:00.000Z", "estimado": false },
  { "proveedorId": "prov_mercantil_andina", "prima": 1500, "moneda": "ARS",
    "cobertura": "PLAN-TEST-B", "vigenciaDesde": "2026-01-01T00:00:00.000Z",
    "vigenciaHasta": "2026-02-01T00:00:00.000Z", "estimado": false }
]
Errores:
  400 { "error": { "code": "SOLICITUD_INVALIDA" | "BODY_INVALIDO" } }
  404 RUTA_NO_ENCONTRADA · 405 METODO_NO_PERMITIDO (header Allow: POST)
  500 { "error": { "code": "ERROR_INTERNO" } }
  501 NOT_IMPLEMENTED: eliminado del flujo normal
```

Reglas del handler (ADR-007): body máximo 64 KB medido sobre los bytes realmente leídos (no solo `Content-Length`); propiedades extra rechazadas; `ramo ∈ {automotor, hogar}` (canónico vigente; no `AU`/`HO`); `conductor.dni` y `fechaNacimiento` strings no vacíos; `coberturaDeseada ∈ {terceros, terceros_completo, todo_riesgo}` (case-sensitive); ambos obligatorios salvo en automotor, donde son opcionales y se validan solo si vienen (ERP-330); si `ramo === "automotor"`, `vehiculo` obligatorio con `marca`, `modelo`, `patente` y `anio` entero (ADR-008: validación condicional por ramo). Los campos opcionales, si vienen, se validan por tipo estricto: `codigoPostal` string de 4 dígitos (CU-17 RN_6), `uso ∈ {particular, comercial}`, `gnc` y `ceroKm` booleanos, `sumaAsegurada` número finito. Agregarlos a la lista de ADR-007/ADR-008 requiere actualizar esos ADR. Rangos y formatos restantes de CU-17 (año 1980 a año siguiente, RN_5; patente argentina, RN_2; suma mínima, RN_7) **no** están en ADR-007 y no se agregan en esta spec (se validan en el front, CU-17 6a). Los errores de validación se distinguen de los internos (B-17).

#### Modelo canónico (ajustes)

```ts
interface IProveedorACL {
  cotizar(solicitud: SolicitudCotizacion, signal: AbortSignal): Promise<CotizacionCanonica[]>;
}
interface CotizacionCanonica {  // sin otros cambios
  proveedorId: string; prima: number; moneda: "ARS" | "USD"; cobertura: string;
  vigenciaDesde: string; vigenciaHasta: string; urlDetalle?: string;
  error?: string; estimado: boolean;   // obligatorio (ADR-015)
}
```

`SolicitudCotizacion` incorpora, como campos **opcionales** (aditivos, no rompen al front que ya consume el contrato; PA-1, PA-2 resueltas), lo que CU-17 captura (pasos 4–5, RN_6, RN_7):

```ts
interface SolicitudCotizacion {  // además de los campos actuales
  codigoPostal?: string;              // 4 dígitos
  uso?: "particular" | "comercial";
  gnc?: boolean;
  ceroKm?: boolean;
  sumaAsegurada?: number;
}
```

Los nombres `ceroKm` y `sumaAsegurada` son propuesta de esta spec (no figuran en ADR ni en código). Ausencia de un opcional: `uso` → `1` (Jira), `gnc` → `false` (código actual); sin `codigoPostal` Mercantil no puede cotizar (ver tabla de errores). `ceroKm` y `sumaAsegurada` se aceptan en el canónico pero no tienen campo documentado en el request de Mercantil: SUP-16.

#### Mapeo solicitud → wire (`POST /cotizaciones/v2/auto`)

Forma del request según `front/src/lib/mercantil/types.ts:40-61` y `README.md:49-61`; se valida contra `APIS/MercantilAndina/cotizar-palio.json:1-33`. `toProveedorRequest` es privado.

| Campo wire | Origen | Estado |
|---|---|---|
| `localidad.codigo_postal`, `localidad.id` | `solicitud.localidad` (nombre) → `GET /generales/v1/localidades?q=<nombre normalizado>`, que devuelve `{ datos: [{ inder, codigoPostal, nombre, nombreProvincia, ... }], cantidad }`; se toma el primer resultado cuyo `codigoPostal` coincide con el de la solicitud: `id` = `inder` y `codigo_postal` = `codigoPostal` (enmienda ERP-327: antes se buscaba por CP y se leía un array con `id` y `codigo_postal`) | PA-1 corregida por ERP-327; SUP-14 |
| `vehiculo.infoauto` | `GET /vehiculos/v1/?q=<marca> <modelo>&anio=<anio>&tipo=AUTO` → primer elemento | SUP-1 |
| `vehiculo.anio` | `solicitud.vehiculo.anio` | directo |
| `vehiculo.uso` | `solicitud.uso`: `particular` → `1`, `comercial` → `2` (prompt 06); si falta, `1` (Jira) | PA-2 resuelta; SUP-15 |
| `vehiculo.gnc` | `solicitud.gnc`; si falta, `false` | PA-2 resuelta |
| `vehiculo.rastreo` | `0` fijo (código actual) | SUP-3 |
| 0 km, suma asegurada | `solicitud.ceroKm`, `solicitud.sumaAsegurada`: no se envían (sin campo documentado) | SUP-16 |
| `comision`, `bonificacion` | Variables `MERCANTIL_COMISION`, `MERCANTIL_BONIFICACION`, default 10 (Jira ERP-244) | SUP-4 |
| `periodo`, `cuotas`, `pago.tipo_pago` | `1`, `1`, `"C"`. `APIS/MercantilAndina/SUBSCRIPCIONES.md:37` indica que en cotizar se usa `periodo 1`, `cuotas 1`, `"C"` y que 12 cuotas devuelve el error `MCA204` | SUP-3 |
| `ajuste_suma`, `iva`, `desglose` | `0`, `5`, `true` (README del front y fixture `cotizar-palio.json:21-23`) | SUP-3 |
| `productor.id` | Variable `MERCANTIL_PRODUCTOR_ID`, obligatoria, sin default | ERP-244 |
| `conductor.*`, `coberturaDeseada` | No viajan en este request; el backend devuelve todos los planes y el front filtra por cobertura | SUP-8, PA-5 resuelta |

#### Mapeo wire → canónico (`resultado[]`)

Un `CotizacionCanonica` por elemento de `resultado[]` (ADR-015; Jira ERP-241). `toCanonical` es privado. Estructura verificada en `APIS/MercantilAndina/cotizar-palio.json:34-84,471-476` (7 planes; `cantidad: 7`).

| Campo canónico | Origen en el wire | Estado |
|---|---|---|
| `proveedorId` | `"prov_mercantil_andina"` | ADR-014 |
| `prima` | `desglose.total.premio` (con impuestos; igual a `costo`, 32800.87 en el fixture). Decidido por el usuario; el prompt `docs/PLAN_ESTILO_ARQUITECTONICO/06_acl_proveedor.md` cita `desglose.total.prema`, campo que **no existe** en el fixture. La periodicidad (CU-18 RN_6 pide precio «mensual») sigue abierta | PA-3 (parcial) |
| `moneda` | `"ARS"` fijo: el wire no trae moneda | SUP-2 (aprobado) |
| `cobertura` | `texto` (o `producto`) según el prompt 06; fixture trae `producto`, `titulo`, `texto`, `descripcion`. Se devuelven **todos** los planes; el nombre común de CU-18 RN_12 y el filtro por `coberturaDeseada` se resuelven en el front | PA-5 resuelta |
| `vigenciaDesde` | `fecha_cotizacion` del response (prompt 06; fixture línea 476) | PA-4 |
| `vigenciaHasta` | «calcular según `periodo` y `cuotas`» (Jira nota abierta); la unidad de `periodo` no está documentada | PA-4 |
| `urlDetalle` | sin valor | — |
| `error` | `undefined` en éxito. Si `resultado[i].error` viene no vacío: ver PA-6 | PA-6 |
| `estimado` | `false` en cada plan real (ADR-012, Jira) | ADR-012 |

Campos del wire que no se mapean: `franquicia`, `codigo_producto`, `adicional`, `inspeccion`, `cantidad_cuotas`, `advertencia` (SUP-11). Si `resultado` falta o viene vacío: un elemento de error (SUP-7).

#### Tabla de errores y degradación (ADR-015, ADR-010)

Cualquier falla de una etapa produce **un solo** elemento: `proveedorId: "prov_mercantil_andina"`, `prima: 0`, `moneda: "ARS"`, `estimado: true`, `error` con texto de un catálogo fijo, y **nunca** relanza. El texto no se arma con `err.message`, URLs, cuerpos del proveedor, token, claves ni PII (ADR-010). Los textos son una propuesta (SUP-6, abierto).

| Situación | Texto de `error` (propuesta) | Detección |
|---|---|---|
| Ramo distinto de AU o falta `vehiculo` | «ramo no soportado por el proveedor» | validación local (SUP-12, aprobado) |
| Falta `codigoPostal` | «falta el código postal» | validación local (PA-1) |
| Variable de entorno faltante o inválida | «proveedor no disponible» | lectura de config |
| Fallo de token (red, status no OK, sin `access_token`) | «proveedor no disponible» | etapa token |
| Sin `localidad` en la solicitud | «falta la localidad» | validación local (ERP-327) |
| Localidad sin coincidencias con el CP (si hay varias se toma la primera, SUP-14) | «localidad no encontrada» | etapa localidad |
| Vehículo no encontrado | «vehículo no encontrado» | etapa vehículo |
| Timeout global o aborto | «sin respuesta del proveedor» | `ABORTED` / señal |
| `4xx/5xx` del proveedor en cotizar, JSON inválido, `resultado` vacío | «proveedor no disponible» | `HTTP_PROVEEDOR` |
| `resultado[i].error` no vacío | pendiente | PA-6 |
| `401` con token cacheado | se invalida el caché y se reintenta **una vez** con token nuevo; si vuelve a fallar, «proveedor no disponible» | status expuesto por `HttpClient` (PA-11, aprobado) |

El front no puede distinguir «No disponible», «Sin respuesta» y «No cotiza» (CU-18 RN_4, 3a/3b/3c) con solo `error?: string`: PA-6.

#### Caché de token

- Variable de módulo `{ token, expiraEn }` en el isolate. `expiraEn` guarda el vencimiento real (`ahora + expires_in*1000`); se reutiliza mientras queden más de 60 s; si quedan 60 s o menos, o no hay token, se pide uno nuevo (Jira: «renueva a 60 s del vencimiento»). Corrige B-10.
- `expires_in` por defecto 3600 s si la respuesta no lo trae (comportamiento del código actual; SUP-5). Respuesta de `/credenciales/v2/`: `{ access_token, expires_in, refresh_expires_in, refresh_token }` (`front/src/lib/mercantil/types.ts:33-38`). No se usa `refresh_token`.
- Aprobado (SUP-5): pedidos concurrentes en el mismo isolate comparten una única promesa de renovación (evita ráfagas de `/credenciales/v2/`); un fallo no se cachea.
- **Límite:** el caché es oportunista. Cada cold start o isolate nuevo pide su propio token, y no hay garantía de reutilización entre invocaciones (ADR-009: el estado en memoria «no sobrevive entre invocaciones»). Ante un `401` el ACL reintenta una sola vez con token nuevo (PA-11); el presupuesto global de 4 s se acepta y se mide antes de ajustarlo (PA-14).
- El token nunca se loguea ni se devuelve.

#### Configuración y secretos (ERP-244)

Todas las variables se leen con `Deno.env.get` en runtime. **Esta spec no contiene valores.** Nombres según Jira ERP-244; donde Jira, ADR-014 y el código difieren, ver PA-7.

| Variable | Obligatoria | Default | Secreto | Uso |
|---|---|---|---|---|
| `MERCANTIL_API_BASE` | sí (propuesta: sin default, para no apuntar al entorno de pruebas por omisión) | — | no | base de la API |
| `MERCANTIL_SUBSCRIPTION_KEY` | sí | — | **sí** | cabecera `Ocp-Apim-Subscription-Key` |
| `MERCANTIL_USERNAME` | sí | — | **sí** | `/credenciales/v2/` |
| `MERCANTIL_PASSWORD` | sí | — | **sí** | `/credenciales/v2/` |
| `MERCANTIL_PRODUCTOR_ID` | sí | — | no | `productor.id` |
| `MERCANTIL_COMISION` | no | 10 | no | `comision` (configurable; el 10 sigue como supuesto de negocio, SUP-4) |
| `MERCANTIL_BONIFICACION` | no | 10 | no | `bonificacion` (ídem) |
| `MERCANTIL_CLIENT_ID` | sí (el form de credenciales lo exige; Jira ERP-241 lo menciona, ERP-244 no lo lista) | — | no | `client_id` |
| `MERCANTIL_GRANT_TYPE` | no | `password` | no | `grant_type` |

- Carga: secrets de Edge Functions del proyecto Supabase (CLI `supabase secrets set` o panel), y para desarrollo local un archivo de entorno **no versionado** (el `.gitignore` raíz ya ignora `.env`; `supabase/.gitignore` ignora `.env.local`). Verificación sin exponer valores: listar los **nombres** configurados.
- Los valores numéricos (`PRODUCTOR_ID`, `COMISION`, `BONIFICACION`) se validan como números finitos; si no, se trata como configuración inválida (elemento de error, sin lanzar).
- Entornos y titularidad (ERP-304, PA-12, 2026-12-09):

| Ambiente HOM | API Mercantil | Credencial | Titular | Dónde viven los valores |
|---|---|---|---|---|
| local | pruebas (`MERCANTIL_API_BASE` = apidev) | usuario/clave + subscription keys de **prueba** | Mateo Garrido (assignee ERP-304) | `.env` / `front/.env.local` gitignored; nunca el repo |
| staging | el mismo entorno de **pruebas** hasta que negocio emita una credencial de staging | la de prueba | Mateo Garrido | secrets de Edge del proyecto de staging (ERP-244); mismos **nombres** que la tabla de arriba |
| producción | no se usa hasta decisión de negocio **y** ERP-300 (JWT PAS) | no hay credencial de producción en v1 | negocio (pendiente de nombrar); no se inventa acá | no cargar secretos de producción en local ni en git |

Rotación (titular de prueba = Mateo):

1. En el portal / IDM de Mercantil: invalidar password y subscription keys que estuvieron en git (HEAD y historial). Emitir valores nuevos.
2. Escribir los nuevos **solo** en `.env` local y, cuando exista el proyecto, `supabase secrets set` (ERP-244). Verificar por **nombres**, no pegar valores en Jira ni en el PR.
3. No commitear `.env`. Historial viejo: ERP-332 (`filter-repo`), no este ticket.
4. Producción: no rotar ni cargar hasta que negocio nombre titular y exista entorno.

ERP-244 queda alineada a estos nombres y a “local/staging = pruebas; producción bloqueada”. La ejecución de `secrets set` sigue siendo ERP-244.

- Hallazgo PA-8 (ERP-301): HEAD redactado (PR #70). Rotación en el portal: pasos de ERP-304 (arriba); no está hecha hasta que el titular confirme invalidación. Historial git: ERP-332.

#### Seguridad

- **Quién invoca `POST /cotizar`:** ADR-006 decide que el handler valide el JWT de Supabase Auth (`Authorization: Bearer`) y responda `401`, pero el código lo deja sin implementar y comentado (`handler.ts:139-153`) y ADR-006 advierte que el skeleton «no debe desplegarse a producción sin ella». Con este cambio el endpoint pasa a disparar llamadas reales con la credencial compartida de la compañía (CU-17 «Riesgo registrado»). **Decisión (PA-9, resuelta):** la validación del JWT del PAS es prerrequisito para usar el servicio fuera de desarrollo y va como historia aparte, no dentro de ERP-242; mientras tanto el endpoint queda solo para pruebas locales (no se despliega expuesto). Qué rol puede invocarlo (PAS) y cómo obtiene el front el token (sesión detrás de `front/src/lib/`, ADR-004) se define en esa historia.
- **CORS:** `index.ts:25` responde `access-control-allow-origin: *` con un TODO. Decisión (PA-9): el origen permitido sale de una variable de entorno y se elimina el `*` (ADR-005/ADR-007); entra en ERP-242.
- **PII (ADR-010):** DNI, fecha de nacimiento y patente no se envían a Mercantil en este request (SUP-8), no se loguean y no aparecen en `error`. Los logs de ACL/HttpClient registran solo `proveedorId`, status, latencia y tamaño (hoy no implementado: B-13). Nunca se loguean cuerpos de request/response, token, clave de suscripción ni credenciales.
- **Errores:** el catálogo fijo de la tabla de degradación evita fugas por `err.message` (B-11). `AppError.code` no expone rutas ni stack.
- **Credencial compartida:** todos los PAS salen con una única credencial (CU-17 «Riesgo registrado»); el ACL no discrimina por PAS. Los flujos 6.a/6.b de CU-17 (póliza vigente de otro PAS) no tienen señal conocida en el wire: PA-13.

#### Estrategia de pruebas (ERP-243)

- Archivo `supabase/functions/cotizar/acl/mappers/prov_mercantil_andina.test.ts` (nombre sugerido por Jira; Deno lo descubre igual que `_test.ts` del prompt 10, SUP-10), con `Deno.test` y asserts de la std ya usada en el repo.
- **Sin red real:** `HttpClient` falso inyectado por constructor (objeto con `get`/`post`) y `globalThis.fetch` reemplazado por una función que hace fallar el test si se invoca. Fixture wire de respuesta con `resultado[]` de varios planes, derivado de la estructura de `APIS/MercantilAndina/cotizar-palio.json` pero con **valores sintéticos** (ADR-010: `DNI "00000000-TEST"`, `patente "AA000TEST"`); no se copian datos reales del productor ni del vehículo del fixture.
- Casos mínimos (Jira): (1) éxito: un elemento por plan, `estimado: false`, `proveedorId` correcto; (2) falla: un cliente que lanza en cada etapa produce un único elemento `prima: 0`, `estimado: true`, con `error` y sin relanzar; (3) cache de token: dos `cotizar` seguidos con token vigente hacen un solo `POST /credenciales/v2/`; token vencido o a ≤60 s pide uno nuevo.
- Casos adicionales derivados de la spec: el body enviado a `/cotizaciones/v2/auto` (capturado en el fake) coincide con el mapeo; `error` nunca contiene la URL base, el token, la clave ni el DNI/patente; variable faltante degrada sin lanzar; variables válidas leídas en runtime (los tests fijan y limpian `Deno.env`).
- Orquestador y handler (adicionales a Jira, SUP-10): con ACLs falsas, un rechazo no rompe a las demás, una ACL que ignora la señal no extiende la respuesta más allá de ~4 s (temporizadores falsos), el array queda aplanado, `400` para body inválido y ya no existe el `501`. Para ello `handleCotizar` acepta dependencias inyectables opcionales con composición real por defecto.
- Verificación estática: `deno check` de `prov_mercantil_andina.ts` y de `handler.ts` (Jira ERP-241 y subtarea ERP-254). No hay `deno.json` en `supabase/functions/` ni en el repo; el alcance de `deno check`/`deno test` y la resolución de imports quedan para el plan.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | Mercantil Andina se integra como ACL por proveedor. Las demás compañías de Automotor quedan fuera de esta spec (sin mocks por ahora, decisión PA-10); ADR-015 y CU-18 RN_1 las prevén para una historia posterior. | ADR-014, ADR-015 |
| RN-2 | Cotización de aseguradora real: `estimado: false`. Stub, mock o degradación: `estimado: true`. | ADR-012, ADR-015 |
| RN-3 | Un proveedor puede devolver varios planes; el hub devuelve un array plano y el front agrupa por `proveedorId`. | ADR-015, CU-18 SUP_4 |
| RN-4 | La consulta es en paralelo, el timeout global es de 4 s por defecto y Mercantil tiene uno propio de 25 s (ERP-327: cotizar tarda ~11 a 12 s, medido; PA-14 corregida) y una comparación parcial es válida; una compañía lenta no congela al PAS. | ADR-004, ADR-009, CU-18 RN_2, RN_3 |
| RN-11 | El backend devuelve todos los planes de Mercantil; el filtrado por cobertura deseada se hace en el front. | ADR-015, decisión PA-5 |
| RN-5 | DNI, fecha de nacimiento y patente nunca se loguean ni aparecen en `error`; los fixtures son sintéticos. | ADR-010 |
| RN-6 | Una respuesta con moneda distinta de ARS degrada con `error`, sin conversión. | ADR-010 |
| RN-7 | Cero código compartido entre ACLs; `toProveedorRequest` y `toCanonical` privados. | ADR-014, Jira ERP-241 |
| RN-8 | El servicio de dominio no conoce `SupabaseClient` ni SQL. | ADR-011, ADR-001 |
| RN-9 | Las consultas a las compañías ocurren recién tras validar los campos obligatorios. | CU-17 RN_8 |
| RN-10 | Consultar y comparar cotizaciones no se audita como acción del PAS. | CU-17 RN_10, CU-18 RN_13 |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Datos vacíos | Body vacío o JSON inválido → `400`; `resultado` vacío o ausente → un elemento de error (SUP-7). |
| Datos inválidos | Forma inválida → `400 SOLICITUD_INVALIDA` sin consultar a ningún proveedor (CU-17 6a.2). Ramo ≠ AU o sin `vehiculo` → elemento de error de Mercantil. |
| Usuario sin permiso | Sin control en esta spec: la validación JWT es historia aparte (PA-9); el endpoint es solo para pruebas locales hasta entonces. |
| Solicitud AU sin `codigoPostal` | `codigoPostal` es opcional en el canónico pero Mercantil lo necesita (CU-17 RN_6 lo hace obligatorio en el formulario): el ACL devuelve un elemento de error «falta el código postal», sin llamar al proveedor (confirmado por: Yaco, 2026-11-26). El campo sigue opcional en el canónico para otros ramos. |
| Falla de servicio externo | Un elemento `prima: 0`, `estimado: true`, `error` seguro por proveedor; el resto de la respuesta se conserva (ADR-002, ADR-004). |
| Timeout | Los proveedores que no respondieron en su límite (4 s por defecto; 25 s para Mercantil) aportan un elemento «sin respuesta del proveedor»; los que ya respondieron se conservan. |
| Token vencido o `401` | Renovación por vencimiento (≤60 s); ante `401` inesperado se invalida el caché y se reintenta una vez (PA-11). |
| Varias localidades con el mismo CP | Se toma la primera y se registra en el log (SUP-14). |
| Variable de entorno faltante | Mercantil degrada a «proveedor no disponible»; el arranque de la función no falla y el resto de la respuesta se conserva. |
| Vehículo o localidad inexistente en Mercantil | Elemento de error específico, sin relanzar. |
| Moneda distinta de ARS | Elemento de error (RN-6); hoy el wire no trae moneda (SUP-2). |
| Doble envío / acción repetida | Cada `POST /cotizar` es independiente y sin efectos persistentes en v1; repetirlo vuelve a consultar y reutiliza el token cacheado. |
| Body mayor a 64 KB | `400`, medido sobre los bytes leídos. |

## 7. Criterios de aceptación verificables

ERP-241 (ACL):
- [x] CA-1: `deno check supabase/functions/cotizar/acl/mappers/prov_mercantil_andina.ts` compila sin errores.
- [x] CA-2: `ProvMercantilAndinaACL implements IProveedorACL` y `cotizar(solicitud, signal)` devuelve `Promise<CotizacionCanonica[]>`.
- [x] CA-3: con token vigente, dos llamadas consecutivas a `cotizar` hacen un único `POST /credenciales/v2/` (test con `HttpClient` falso).
- [x] CA-4: el token se renueva cuando está vencido o faltan 60 s o menos para su vencimiento (test con reloj controlado), y no antes.
- [x] CA-5: las credenciales y la configuración se leen con `Deno.env.get` dentro de `cotizar`; importar el módulo sin variables definidas no lanza; con una variable obligatoria faltante `cotizar` devuelve un elemento de error sin lanzar.
- [x] CA-6: el ACL recibe `HttpClient` por constructor y no invoca `fetch` ni crea clientes propios.
- [x] CA-7: dado un `resultado[]` de N planes, `cotizar` devuelve exactamente N elementos, cada uno con `proveedorId: "prov_mercantil_andina"` y `estimado: false`.
- [x] CA-8: si falla cualquier etapa (token, localidad, vehículo, cotizar, mapeo), `cotizar` devuelve un único elemento con `prima: 0`, `estimado: true` y `error` definido, y no relanza.
- [x] CA-9: `error` nunca contiene la URL base, un path del proveedor, el token, la clave de suscripción, usuario/contraseña ni DNI/patente/fecha de nacimiento (ADR-010).
- [x] CA-10: `toProveedorRequest` y `toCanonical` no están exportados y el archivo no importa ningún otro archivo de `acl/mappers/`.
- [x] CA-11: el body enviado a `POST /cotizaciones/v2/auto` incluye los campos de la tabla de mapeo, con `localidad` resuelta desde `localidad` (nombre) y `codigoPostal` (primer resultado de `GET /generales/v1/localidades?q=<nombre>` cuyo `codigoPostal` coincide; enmienda ERP-327), `uso`/`gnc` desde la solicitud (defaults `1`/`false`), y se envía con `Authorization: Bearer` y `content-type: application/json`.
- [x] CA-12: `prima` = `desglose.total.premio` (premio mensual asumido, SUP-17, PA-3) y `cobertura` desde `texto` (o `producto`) de cada plan; se devuelven todos los planes. `vigenciaDesde` = `fecha_cotizacion` y `vigenciaHasta` = `vigenciaDesde` + 1 mes (PA-4).
- [x] CA-26 (decisión confirmada por: Yaco, 2026-11-26): sin `codigoPostal` en la solicitud, `cotizar` devuelve un único elemento de error `estimado: true` y no llama al proveedor; con varias localidades para el CP usa la primera y deja un registro en el log sin PII. (Enmienda ERP-327: lo mismo sin `localidad`, con «falta la localidad».)
- [x] CA-27: ante un `401` del proveedor con token cacheado, el ACL invalida el caché y reintenta una sola vez; si falla de nuevo devuelve un elemento de error.

ERP-242 (handler y cableado):
- [x] CA-13: `POST /cotizar` con body válido devuelve `200` y un array JSON de `CotizacionCanonica[]` plano.
- [x] CA-14: el `501 NOT_IMPLEMENTED` no existe en el flujo normal (el código `NOT_IMPLEMENTED` desaparece de `handler.ts`).
- [x] CA-15: el orquestador recibe como lista de ACLs solo `ProvMercantilAndinaACL` (PA-10); la respuesta contiene únicamente elementos con `proveedorId: "prov_mercantil_andina"`. *Archivos mapper de otras compañías en disco (ERP-242) no se registran en la lista de producción.*
- [x] CA-16: con ACLs falsas en el test del orquestador, si un proveedor rechaza la respuesta conserva los elementos de los demás y agrega un único elemento de error con el `proveedorId` correcto, `estimado: true` y mensaje seguro (`Promise.allSettled`, nunca `Promise.all`); con solo Mercantil en producción, su rechazo produce un único elemento de error.
- [x] CA-17: una ACL que ignora la `AbortSignal` no hace que la respuesta supere ~4 s (`AbortController` global); los que respondieron antes se conservan.
- [x] CA-18: body inválido responde `400` con `{ "error": { "code": "SOLICITUD_INVALIDA" } }` sin invocar al servicio ni al orquestador.
- [ ] CA-19: ni `handler.ts` ni `servicio.ts` importan ni instancian `SupabaseClient`; `ServicioCotizacion` se construye solo con un repository (stub). *Sigue el constructor `(supabase, orquestador)` del paso 04 con `supabase: unknown`; no se instancia un cliente real.*
- [x] CA-20: `deno check supabase/functions/cotizar/handler.ts` compila sin errores (subtarea ERP-254).
- [x] CA-28: el origen CORS sale de una variable de entorno y `index.ts` no responde `access-control-allow-origin: *` (PA-9; ADR-005/ADR-007). *El valor en el proyecto de despliegue es ERP-244 / ops, no este corte.*

ERP-243 (tests):
- [x] CA-21: existe `prov_mercantil_andina_test.ts` (convención Deno `_test.ts`) bajo `supabase/functions/cotizar/acl/mappers/` con los casos de éxito, falla y cache de token.
- [x] CA-22: `deno test` del archivo pasa sin errores y sin ninguna llamada de red real (un `fetch` real hace fallar el test).

ERP-244 (variables):
- [ ] CA-23: las variables obligatorias de §4.4 figuran configuradas por nombre en el despliegue de Edge Functions (verificación por nombres, sin exponer valores).
- [ ] CA-24: con las variables configuradas, el ACL las lee en runtime y no devuelve el error de configuración.
- [x] CA-25: ningún archivo **nuevo o modificado por ERP-241** contiene credenciales reales. HEAD se redacta en ERP-301 (`clean-credenciales`); rotación del titular y secrets de despliegue siguen en ERP-304 / ERP-244; historial git en ERP-332.

### Trazabilidad

| CA | Criterio de Jira | ADR / CU |
|---|---|---|
| CA-1 | ERP-241: «compila con `deno check`» | ADR-014 |
| CA-2 | ERP-241: «Implementa `IProveedorACL.cotizar(...): Promise<CotizacionCanonica[]>`» | ADR-015 |
| CA-3, CA-4 | ERP-241: «cachea en memoria del isolate (~1 hora)»; «renueva solo cuando vence o faltan 60 s»; ERP-243: test de cache | ADR-009 (estado volátil) |
| CA-5 | ERP-241: credenciales por `Deno.env.get`; ERP-244: «lee los valores en runtime (no falla por variable faltante)» | ADR-014 |
| CA-6 | ERP-241: «Usa `HttpClient` inyectado por constructor (Circuit Breaker por proveedor)» | ADR-002, ADR-014 |
| CA-7 | ERP-241: «Mapea cada elemento de `resultado[]`… `estimado: false`»; ERP-243: test de éxito | ADR-012, ADR-015 |
| CA-8 | ERP-241: «Si un paso falla, devuelve un solo elemento… no relanza»; ERP-243: test de falla | ADR-015 |
| CA-9 | (no está en Jira) | ADR-010 |
| CA-10 | ERP-241: «No importa ni comparte código con otros ACLs»; «`toProveedorRequest` y `toCanonical` privados» | ADR-014 |
| CA-11, CA-12 | ERP-241: notas abiertas (CP, `uso`, `vigenciaHasta`) | CU-17 RN_5-RN_7; CU-18 RN_6, RN_12 |
| CA-13 | ERP-242: «`POST /cotizar` con body canónico válido devuelve `200`…» | ADR-005 |
| CA-14 | ERP-242: «El `501` queda eliminado del flujo normal» | ADR-005 |
| CA-15 | ERP-242: «El `Orquestador` recibe al menos un ACL real… y los ACLs mockeados». **Discrepancia:** la spec cubre solo el ACL real (mocks fuera de alcance, PA-10) | ADR-015 (la tabla de mocks queda para otra historia) |
| CA-16 | ERP-242: «Respuesta parcial… `Promise.allSettled`» | ADR-002, ADR-004, ADR-015 |
| CA-17 | ERP-242: «Timeout global de 4 s (`AbortController`)» | ADR-009 |
| CA-18 | ERP-242: «valida la entrada según ADR-007… 400 `SOLICITUD_INVALIDA`» | ADR-007 |
| CA-19 | ERP-242: «No se instancia `SupabaseClient`… (ADR-011)» | ADR-011 |
| CA-20 | ERP-242, subtarea ERP-254 | — |
| CA-21, CA-22 | ERP-243: archivo de tests, los tres casos, «Pasa `deno test`» | — |
| CA-23, CA-24 | ERP-244: «Están configuradas en el despliegue…»; «El ACL lee los valores en runtime» | — |
| CA-25 | ERP-244: «Ninguna credencial está hardcodeada en el repositorio» (parcial: lo ya versionado queda pendiente, PA-8) | guía spec-driven, regla 8 |
| CA-26 | (derivado de PA-1; no está en Jira) | CU-17 RN_6 |
| CA-27 | (derivado de PA-11; no está en Jira) | — |
| CA-28 | (derivado de PA-9; no está en Jira) | ADR-005, ADR-007 |

## Riesgos aceptados

Excepción a la regla 3 de `docs/guia-spec-driven.md` («con un supuesto sin resolver la spec no pasa a Aprobada») y a la regla 4 (revisor distinto del autor del prompt). Decisión de Yaco, 2026-11-30: la spec se aprueba para avanzar con el plan y la implementación porque el servicio no se despliega a un entorno expuesto por ahora (PA-9, ERP-300). Se ratifica con Mateo. Cada punto se implementa con el valor propuesto y se corrige si la confirmación lo contradice.

| Punto | Valor propuesto | Qué cambia si estaba mal | Ticket |
|---|---|---|---|
| SUP-14 | primera localidad del CP | una línea del ACL | ERP-302 |
| SUP-15 | `particular`→1, `comercial`→2 | una constante | ERP-302 |
| SUP-17 | premio mensual; `periodo 1` = 1 mes | cálculo en `toCanonical` y rótulo en el front | ERP-302 |
| SUP-3 (`iva: 5`) | constante fija | una constante | ERP-302 |
| SUP-4 | comisión y bonificación 10, por variable de entorno | variable de entorno, sin código | ERP-303 |
| PA-12 | pruebas en local y staging; producción a definir | configuración | ERP-304 |
| PA-13 | error genérico «proveedor no disponible» | historia posterior | ERP-305 |
| PA-8 | credenciales versionadas sin tocar | tarea de seguridad aparte | ERP-301 |
| PA-9 | sin validación JWT | prerrequisito para exponer el servicio | ERP-300 |

Condición: no se despliega a un entorno expuesto hasta cerrar ERP-300 y confirmar SUP-4, SUP-14, SUP-15 y SUP-17.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Dejar Mercantil en `front/src/lib/mercantil/` | Viola ADR-002/ADR-004; el front no habla con APIs de compañías (ADR-014, opción 1). |
| Mega-adaptador compartido entre aseguradoras | Acopla y viola «cero código compartido entre ACLs» (ADR-002 opción 3; ADR-014 opción 3). |
| Un único `CotizacionCanonica` por proveedor | No permite mostrar varios planes (ADR-015 opción 1). |
| Que el front reciba todos los planes y filtre | El canónico es la fuente de verdad (ADR-015 opción 3). |
| Inyectar `SupabaseClient` en el servicio | Rompe ADR-001/ADR-011. |
| Persistir el token en base de datos o KV | No está en ADR/Jira; ADR-009 deja el estado en memoria del isolate. |
| Convertir USD a ARS automáticamente | Sin fuente de tipo de cambio autorizada (ADR-010). |
| Hacer `codigoPostal` obligatorio en el handler para ramo AU | Descartado por el usuario (2026-11-26): el campo debe seguir opcional en el canónico para otros ramos, y la falta se degrada en el ACL de Mercantil con un elemento de error sin llamar al proveedor. |
| Leer la configuración al importar el módulo (código actual) | Un faltante tira toda la función entera (B-6). |

## 9. Supuestos

Resueltos el 2026-11-26 se marcan `[x]`; los demás siguen abiertos.

- [x] SUP-1: Si `GET /vehiculos/v1/` devuelve varios resultados, se usa el primero (comportamiento del código actual, `prov_mercantil_andina.ts:148`); `q` se arma como «marca modelo». → *confirmado por: Yaco, 2026-11-30*
- [x] SUP-2: El wire de Mercantil no informa moneda y se asume ARS (no hay campo en `cotizar-palio.json`). → *confirmado por: Yaco, 2026-11-26 (bloque técnico)*
- [x] SUP-3: Las constantes `periodo 1`, `cuotas 1`, `pago.tipo_pago "C"`, `ajuste_suma 0`, `iva 5`, `desglose true`, `rastreo 0` salen del README del front, del fixture y de `SUBSCRIPCIONES.md:37`; el significado de `iva: 5` no está documentado en el repo (se consulta a Mercantil sin bloquear). Quedan fijas en el ACL, no configurables. → *confirmado por: Yaco, 2026-11-30*
- [ ] SUP-4: Los defaults de comisión y bonificación (10) de Jira ERP-244 son los valores de negocio vigentes. Se mantiene 10 configurable por variable de entorno (decidido), pero sigue como supuesto a confirmar con negocio (CU-19, CU-20). → *confirmado por: ___ (negocio)*
- [x] SUP-5: `expires_in` por defecto 3600 s si falta; renovación con una única promesa compartida por isolate y sin cachear fallos. → *confirmado por: Yaco, 2026-11-26 (bloque técnico)*
- [x] SUP-6: El catálogo de textos de `error` de §4.4 es adecuado para mostrar al PAS (UX copy; CU-18 SUP_5 sobre cuánto del motivo se muestra). → *confirmado por: Yaco, 2026-11-30 (el UX copy fino se ajusta en el front)*
- [x] SUP-7: `resultado` ausente o vacío se trata como falla del proveedor (un elemento de error). → *confirmado por: Yaco, 2026-11-26 (bloque técnico)*
- [x] SUP-8: Los datos del conductor no se envían a Mercantil en `POST /cotizaciones/v2/auto` porque el request documentado no tiene campos para ellos. → *confirmado por: Yaco, 2026-11-26 (bloque técnico)*
- [x] SUP-9: Composición por request en el handler, con registry de CB y caché de token a nivel de módulo; el orquestador recibe pares `{ proveedorId, acl }` (o el ACL expone `proveedorId`) para identificar al proveedor que rechazó, en vez de `constructor.name`. → *confirmado por: Yaco, 2026-11-26 (bloque técnico)*
- [x] SUP-10: Los tests adicionales de orquestador y handler (con dependencias inyectables) y el nombre `.test.ts` son parte del alcance. → *confirmado por: Yaco, 2026-11-26 (bloque técnico)*
- [x] SUP-11: El campo `advertencia` y los demás campos no mapeados del wire se ignoran en v1. → *confirmado por: Yaco, 2026-11-26 (bloque técnico)*
- [x] SUP-12: Un request de ramo distinto de AU o sin `vehiculo` genera un elemento de error de Mercantil con `estimado: true`. → *confirmado por: Yaco, 2026-11-26 (bloque técnico)*
- [x] SUP-13: Con el CB en esqueleto (`isOpen()` siempre `false`, ADR-003/ADR-009) «Circuit Breaker por proveedor» en v1 significa solo registry por proveedor y logs estructurados. → *confirmado por: Yaco, 2026-11-26 (bloque técnico)*
- [ ] SUP-14: Si el nombre y el CP devuelven varias localidades se toma la primera y se registra en el log; a confirmar con Mercantil que el primer resultado es el correcto (el ranking de `GET /generales/v1/localidades` no está documentado). ERP-327 midió que «Bahía Blanca» con CP 8000 devuelve dos localidades distintas con el mismo nombre y CP. → *confirmado por: ___ (Mercantil)*
- [ ] SUP-15: El mapeo `uso`: `particular` → `1`, `comercial` → `2` sale del prompt 06 y no está verificado contra la guía de Mercantil (`APIS/MercantilAndina/Guía para la Conexión a las APIs de Mercantil Andina.pdf`). → *confirmado por: ___*
- [x] SUP-16: `ceroKm` y `sumaAsegurada` se aceptan en el canónico pero no se envían a Mercantil porque el request documentado no tiene campo para ellos; se descartan en v1; queda por confirmar con Mercantil si el wire los admite. → *confirmado por: Yaco, 2026-11-30*
- [ ] SUP-17: El premio de `desglose.total.premio` con `periodo 1`/`cuotas 1` es **mensual** y `periodo 1` equivale a 1 mes (base de `vigenciaHasta`, PA-3, PA-4). → *confirmado por: ___ (Mercantil)*

## 10. Preguntas abiertas

- [x] PA-1: **Localidad.** Se agrega `codigoPostal` opcional a `SolicitudCotizacion`; el ACL resuelve la localidad con `GET /generales/v1/localidades?q=<CP>` y, si hay varias, toma la primera y lo registra en el log (verificación con Mercantil: SUP-14). → *respuesta / quién decide: Yaco, 2026-11-26*
  - **Corregida por ERP-327 (2026-12-08):** la API no busca por CP (`q=7000` devuelve vacío). Se agrega `localidad` (nombre) opcional a `SolicitudCotizacion`, que escribe el PAS junto al CP (ticket de front: ERP-329); el ACL busca por nombre y filtra por `codigoPostal`. → *decidió: Yaco, 2026-12-08*
- [x] PA-2: **Datos del riesgo.** Se amplía el canónico con campos opcionales (`uso`, `gnc`, `ceroKm`, `sumaAsegurada`) para no romper el contrato del front; el mapeo `particular`→1 / `comercial`→2 se verifica en SUP-15 y el envío de 0 km y suma asegurada en SUP-16. → *respuesta / quién decide: Yaco, 2026-11-26*
- [x] PA-3: **Qué es `prima` y su periodicidad.** `prima` = `desglose.total.premio` (con impuestos). Se asume premio **mensual** (CU-18 RN_6), a confirmar con Mercantil (SUP-17). → *respuesta / quién decide: Yaco, 2026-11-26 (prima) y Yaco, 2026-11-30 (periodicidad)*
- [x] PA-4: **Vigencias.** ¿`vigenciaDesde/Hasta` representan la vigencia de la póliza o de la oferta (caducidad, CU-18 SUP_6)? ¿Cuál es la unidad de `periodo` para calcular `vigenciaHasta`? ¿`fecha_cotizacion` es la fuente de `vigenciaDesde`? **Respuesta:** `vigenciaDesde` = `fecha_cotizacion`; `vigenciaHasta` = `vigenciaDesde` + 1 mes (`periodo 1` asumido mensual, SUP-17). → *respuesta / quién decide: Yaco, 2026-11-30*
- [x] PA-5: **Cobertura.** El backend devuelve todos los planes; el filtrado por cobertura deseada y el nombre común (CU-18 RN_12) se resuelven en el front (ADR-015). → *respuesta / quién decide: Yaco, 2026-11-26*
- [x] PA-6: **Estados de tarjeta y errores del proveedor.** CU-18 distingue «No disponible», «Sin respuesta» y «No cotiza» (con motivo); `CotizacionCanonica` solo tiene `error?: string`. ¿Se agrega un código de estado al canónico (cambia un contrato estable, ADR-008)? ¿Cómo se trata `resultado[i].error` no vacío (¿`estimado`?, ¿se muestra su texto, CU-18 SUP_5?)? **Respuesta:** v1 no cambia el contrato (ADR-008): los estados se distinguen solo por el texto del catálogo de `error`; `resultado[i].error` no vacío → elemento de error con texto fijo «proveedor no disponible» (sin pasar el texto de Mercantil, ADR-010). Un código de estado en el canónico queda para otra historia. → *respuesta / quién decide: Yaco, 2026-11-30*
- [x] PA-7: **Nombres de variables.** Jira ERP-244 usa `MERCANTIL_SUBSCRIPTION_KEY` y no lista `client_id` ni `grant_type`; ADR-014 y el código usan `MERCANTIL_API_KEY` y `MERCANTIL_CLIENT_ID` (más `MERCANTIL_GRANT_TYPE`). ¿Se adopta el nombre de Jira y se agregan `MERCANTIL_CLIENT_ID`/`MERCANTIL_GRANT_TYPE` a ERP-244, y se actualiza ADR-014? **Respuesta:** sí: se adopta `MERCANTIL_SUBSCRIPTION_KEY`; se agregan `MERCANTIL_CLIENT_ID` y `MERCANTIL_GRANT_TYPE` a ERP-244 y se corrige ADR-014 (hoy `MERCANTIL_API_KEY`). → *respuesta / quién decide: Yaco, 2026-11-30*
- [ ] PA-8: **Credenciales ya versionadas.** HEAD: copiadas a `.env` gitignored y redactadas (ERP-301, rama `clean-credenciales`, 2026-12-09). Rotación en el portal: titular (ERP-304). Historial git: ERP-332 (no filter-repo en 301). → *parcial; Yaco 2026-11-26 diferido; avance Mateo 2026-12-09*
- [x] PA-9: **Autenticación y CORS.** La validación del JWT del PAS (ADR-006) es prerrequisito para usar el servicio fuera de desarrollo y va como historia aparte, no en ERP-242; mientras tanto el endpoint queda solo para pruebas locales. El origen CORS sale de una variable de entorno (entra en ERP-242). → *respuesta / quién decide: Yaco, 2026-11-26*
- [x] PA-10: **Mocks de las demás compañías.** Quedan fuera de alcance por ahora; la lista de ACLs de ERP-242 es solo Mercantil (difiere del texto de Jira ERP-242). La inclusión de La Segunda queda para esa historia posterior. → *respuesta / quién decide: Yaco, 2026-11-26*
- [x] PA-11: **Token rechazado a mitad de camino.** El ACL reintenta una sola vez ante `401` invalidando el caché; `HttpClient` expone el status en el error. → *respuesta / quién decide: Yaco, 2026-11-26 (bloque técnico)*
- [x] PA-12: **Entornos y titularidad.** Local y staging usan el entorno de **pruebas** de Mercantil; titular de esa credencial: Mateo Garrido; rotación: invalidar lo que estuvo en git y cargar valores nuevos solo en `.env` / secrets de Edge (ERP-244). Producción: sin credencial en v1 hasta que negocio nombre titular y exista ERP-300; no se despliega `POST /cotizar` expuesto con la clave de prueba. CU-17 (credencial de un PAS/admin) no se contradice: la de prueba es de HOM, no de un PAS de producción. → *cerró: Mateo, 2026-12-09 (ERP-304); Yaco 2026-11-30 había dejado parcial*
- [x] PA-13: **Póliza vigente (CU-17 6.a/6.b).** ¿Cómo informa Mercantil que no cotiza porque el vehículo tiene póliza vigente de otro PAS (código de error en `resultado[].error`, status HTTP)? Hace falta para el mensaje «El vehículo posee pólizas vigentes». **Respuesta:** queda fuera de v1: se degrada a «proveedor no disponible»; el mensaje específico de CU-17 6.a/6.b va en una historia posterior cuando Mercantil documente el código. → *respuesta / quién decide: Yaco, 2026-11-30*
- [x] PA-14: **Presupuesto de 4 s.** Se acepta el timeout global (ADR-009) y se mide antes de ajustar. → *respuesta / quién decide: Yaco, 2026-11-26 (bloque técnico)*
  - **Medido por ERP-327 (2026-12-08):** cotizar tarda ~11 a 12 s y la prueba de punta a punta completa 14 a 16 s. Mercantil pasa a tener un timeout propio de 25 s; el de 4 s queda como valor por defecto. → *decidió: Yaco, 2026-12-08*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-11-26 | Versión inicial (borrador) | Diseño para ERP-241, 242, 243 y 244 | |
| 2026-11-26 | Se aplican decisiones del usuario: PA-1, PA-2, PA-5, PA-9, PA-10, PA-11, PA-14 y SUP-2, 5, 7, 8, 9, 10, 11, 12, 13 resueltos; PA-3 resuelto en parte (`prima` = `premio`; periodicidad abierta); PA-8 diferido; SUP-4 se mantiene como supuesto con valor configurable. Nuevos SUP-14, SUP-15 y SUP-16. | Revisión del usuario | |
| 2026-11-26 | Correcciones por contradicción: §2/§3/§4.1 y RN-1 (ERP-242 conecta solo Mercantil; se quitan los mocks), CA-15 y CA-16 reescritos, CA-25 acotado a lo nuevo, CA-26 a CA-28 nuevos, RN-11 nueva, fila «Solicitud AU sin `codigoPostal`» en §6; el límite de «no reintentar token» se reemplaza por reintento único. Discrepancia con Jira ERP-242 anotada en §2 y en la trazabilidad (CA-15); ADR-007/ADR-008 deben actualizarse para los campos opcionales nuevos. | Coherencia con las decisiones | |
| 2026-11-26 | Se confirma que una solicitud AU sin `codigoPostal` devuelve un elemento de error «falta el código postal» sin llamar al proveedor (CA-26, §6); se descarta en §8 hacerlo obligatorio en el handler. | Confirmación del usuario | |
| 2026-11-30 | Se cierran SUP-1, SUP-3, SUP-6, SUP-16 y PA-3, PA-4, PA-6, PA-7 (decisiones del usuario). Nuevo SUP-17 (periodicidad/unidad de `periodo`). Siguen abiertos: SUP-4, SUP-14, SUP-15, SUP-17, PA-8, PA-12, PA-13. | Cierre de abiertos | |
| 2026-11-30 | SUP-3 cerrado (constantes fijas). PA-13 cerrado (fuera de v1). PA-12 parcial. SUP-4, SUP-14, SUP-15 y SUP-17 siguen como supuestos abiertos. CA-12 completo. Tareas creadas: ERP-300 (JWT del PAS), ERP-301 (credenciales versionadas). | Cierre de abiertos | |
| 2026-11-30 | Spec aprobada con excepción a la guía (supuestos abiertos aceptados, revisor sin segundo integrante); se agrega TL;DR y «Riesgos aceptados»; tickets ERP-300 a ERP-305. | Avanzar con plan e implementación | #17 |
| 2026-12-09 | PA-9 implementado en ERP-300: el handler valida el JWT del PAS y exige rol `pas` activo (ver ADR-006, «Implementación»). Cambia la condición «no se despliega a un entorno expuesto»: ya no depende de ERP-300 (siguen SUP-4, SUP-14, SUP-15 y SUP-17). | ERP-300 | |
| 2026-12-08 | Enmienda por ERP-327: la API de Mercantil no busca la localidad por CP, envuelve las listas en `{ datos }`, y cotizar tarda ~11 a 12 s. PA-1 y PA-14 corregidas; SUP-14 ajustado; `SolicitudCotizacion` suma `localidad` y `vehiculo.infoauto` opcionales; Mercantil con timeout propio de 25 s. | Prueba de punta a punta contra apidev (`APIS/MercantilAndina/WIRE-REAL.md`) | |
| 2026-12-09 | PA-12 cerrada (ERP-304): local/staging = pruebas, titular Mateo; producción bloqueada; rotación fuera del git. ERP-244 alineada por nombres. | Titularidad y rotación tras leak en repo | |
