# Spec: ACL de Zurich PIC/SOAP (ERP-308)

| | |
|---|---|
| **US** | [ERP-308](https://garridomateosys.atlassian.net/browse/ERP-308) (ACL). Relacionadas: [ERP-310](https://garridomateosys.atlassian.net/browse/ERP-310) (WSDL/env), [ERP-311](https://garridomateosys.atlassian.net/browse/ERP-311) (tests), [ERP-309](https://garridomateosys.atlassian.net/browse/ERP-309) (alta en el orquestador, **después** de este ACL), [ERP-343](https://garridomateosys.atlassian.net/browse/ERP-343) (contrato de éxito 200, Q6), [ERP-344](https://garridomateosys.atlassian.net/browse/ERP-344) (formato InfoAuto, Q8) |
| **Épica** | ERP-238 (hub multicotizador), cuando aplique |
| **CU origen** | CU-18-AUT `docs/casos-de-uso/PAS/multicotizador/masivo/automotor/CU-18-AUT-Multicotizador_Comparar_Cotizaciones.md` |
| **Tipo** | Integración |
| **Estado** | En revisión (PA-1 a PA-6 respondidas; falta aprobación humana de la spec) |
| **Autor** | Agente (IA) para Mateo Garrido |
| **Revisor** | Mateo / Yaco |
| **Fecha** | 2026-12-14 |

> **TL;DR**
> - **Decisiones:** reescribir el mock `ProvZurichACL` a un ACL SOAP real, solo Automotor, operación `CotizarAutomovilStruct`; SOAP junto al mapper (`zurich_soap_client.ts`), no en `_shared/`; un `CotizacionCanonica` por fila de `<Desglose>` con `estimado: false`; fallas → un ítem `error` + `prima: 0` + `estimado: true` (ADR-015), sin relanzar; no registrar el ACL en `aclsAutomotorPorDefecto` (eso es ERP-309).
> - **Contrato:** WSDL preprod bajado el 2026-12-14 a `APIS/ZURICH/servicioscanales.wsdl`. Wire resumido en [`WIRE-MOTOR.md`](../../../APIS/ZURICH/WIRE-MOTOR.md).
> - **Riesgo ALTO:** credenciales PIC/AEC, XML con PII, `supabase/functions/**` es nivel 3. No desplegar `POST /cotizar` expuesto hasta ERP-300.
> - **PA-1 a PA-6 y Q1–Q4, Q7, Q9, Q10:** cerradas 2026-12-14. Localidades: tabla vacía `zurich_localidad` + [ADR-017](../../ADRs/ADR-017.md); seed Excel aparte. GNC v1: combustible G/N; si GNC, accesorio 3 con `SA=50000`. Sexo, estado civil y fecha de nacimiento: obligatorios en alta; el POST `/cotizar` los copia del asegurado. Comisión y ambas bonificaciones = `0`. Uso ausente = particular.
> - **Abiertas / diferidas:** Q5 (`IDProducto`/`IDRiesgo`/`IDSegmento`: tabla propuesta, **sin confirmar**). Q6 → ERP-343. Q8 → ERP-344 (sin pad). Q11 (`IDClausula` / omitir Asistencia y Rastreo: **sin confirmar**).
> - **Fuera:** emisión (`EmisionOrdenStruct`, ERP-312), hogar/comercio, alta en el fan-out (ERP-309), `secrets set` (ERP-310).

## 1. Contexto y objetivo

`POST /cotizar` ya fan-outea ACLs reales (Mercantil, y Sancor si está en main). Zurich sigue en `prov_zurich.ts` como mock (`prima: 0`, `error: "No disponible"`). El checklist `docs/integracion-proveedores-api.md` pone Zurich como segundo ACL **real** (tickets ERP-308–320). El orquestador no debe conocer SOAP.

**Objetivo:** `ProvZurichACL.cotizar` traduce `SolicitudCotizacion` → `CotizarAutomovilStruct` y `<Desglose>` → `CotizacionCanonica[]`, con tests Deno sin red (ERP-311). Compila con `deno check`. No se suma a la lista del handler en este corte.

**Clasificación de riesgo: ALTO.** Motivos: secretos de un tercero; contrato SOAP; posible PII en el XML (`FechaNacAsegurado`); paths `supabase/functions/**` nivel 3.

## 2. Alcance

**Dentro:**
- Reescritura de `supabase/functions/cotizar/acl/mappers/prov_zurich.ts` (ERP-308, subtareas 313–317).
- Cliente SOAP en el mismo directorio: `zurich_soap_client.ts` (envelope, auth PIC/AEC, `pIdTransaccionExterno`). No va en `_shared/`. `HttpClient` REST no transporta este XML.
- Tests de contrato sin red: `prov_zurich_test.ts` (ERP-311).
- Nombres de env (sin valores) alineados a ERP-310.
- WSDL de preprod versionado como referencia de contrato (ERP-318, parte documental).

**Fuera de alcance:**
- Registrar `ProvZurichACL` en `aclsAutomotorPorDefecto` (ERP-309).
- `supabase secrets set` y conectividad SoapUI (ERP-310 / ERP-319 / ERP-320).
- Emisión (ERP-312).
- Ramos hogar, comercio, agro, robo.
- Compartir helpers con Mercantil o Sancor.
- Códigos de ramo Zurich `AU`/`HO` no entran a `_shared/types.ts`. **Sí** se agranda `conductor` con `sexo`, `estadoCivil` y se **envía** `fechaNacimiento` (Q4, Q10). El alta de cliente y las columnas de `asegurado` son un PR distinto (CU-10); **ERP-308 no espera ese PR** para escribir el mapper.
- Circuit breaker con trip (ADR-003 diferido): se inyecta `HttpClient`/`CB` como en los otros ACL solo si el SOAP reutiliza fetch; el cliente SOAP usa `fetch` propio con `AbortSignal`.

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| ACL Zurich | `supabase/functions/cotizar/acl/mappers/prov_zurich.ts` | reescritura (deja de ser mock) |
| Cliente SOAP | `.../acl/mappers/zurich_soap_client.ts` | nuevo |
| Tests | `.../acl/mappers/prov_zurich_test.ts` | reescritura |
| Handler / orquestador | `handler.ts` / `orquestador.ts` | **sin cambio** en ERP-308 |
| Contratos canónicos | `_shared/types.ts` | `conductor.sexo`, `conductor.estadoCivil`, `conductor.fechaNacimiento` (Q4, Q10). El ACL no lee `asegurado` (ADR-011). |
| WSDL | `APIS/ZURICH/servicioscanales.wsdl` | nuevo (contrato, sin secretos) |
| Wire resumido | `APIS/ZURICH/WIRE-MOTOR.md` | nuevo |

## 4. Diseño

### 4.1 Flujo de `ProvZurichACL.cotizar`

1. Si `signal.aborted`: un ítem de error (`aborted` / catálogo ADR-010), no throw.
2. Si `ramo !== "automotor"` o falta `vehiculo`: un ítem de error.
3. Leer env **dentro de `cotizar`** (`Deno.env.get`). Si falta una obligatoria: un ítem de error, sin lanzar.
4. `toProveedorRequest` (privado) arma `DocCanalINCotizacionMotor`.
5. `ZurichSoapClient` POSTea SOAP 1.1 a `ZURICH_SOAP_URL` con `SOAPAction: http://www.servicioszurich.com.ar/CotizarAutomovilStruct`.
6. Si HTTP no 200, timeout, XML inválido, `estado` = `Error`, o `RespuestaCanal.Codigo` de falla: un ítem de error. **HTTP 200 no es éxito de negocio.**
7. `toCanonical` (privado): una fila canónica por `DocCanalOUTCotizacionMotorDesglose` con `estimado: false`.
8. Nunca relanzar. Nunca loguear XML, PIC/AEC, ni PII (ADR-010).

`toProveedorRequest` y `toCanonical` no se exportan.

### 4.2 Transporte SOAP

| | |
|---|---|
| Endpoint preprod | `https://serviciostest.zurich.com.ar/preprod/wsintegracioncanales/servicioscanales.asmx` |
| `targetNamespace` | `http://www.servicioszurich.com.ar/` |
| Operación v1 | `CotizarAutomovilStruct` (struct tipado; no `CotizarAutomovil` + `pXML`) |
| Auth | `pUsuario` / `pPassword` (PIC) y `pUsuarioAec` / `pPasswordAec` (AEC) |
| Trazabilidad | `pIdTransaccionExterno` (UUID por request, generado en el ACL) |
| Fechas | `xs:dateTime` (`YYYY-MM-DDTHH:mm:ss`) |
| Decimales | punto, sin miles |

Desglose masivo (criterio ERP-308): `PerteneceDesglose = true`, `PaqueteID = -1`.

### 4.3 Mapeo canónico → wire (propuesta; PA-1, PA-2, PA-5)

Campos de `Orden` que **no** salen de `SolicitudCotizacion` y van por env o constante documentada:

| Wire | Fuente propuesta |
|---|---|
| `FamiliaID`, `SociedadID`, `PlanID` | env obligatorias, **sin default** (PA-1) |
| `OrdenID`, `ItemID` | `1` |
| `EsRenovacion` | `false` |
| `AdmiteExcepciones` | `false` |
| `Comision`, `BonificacionComercial`, `BonificacionViacobro` | **`0`** (Q9, confirmado). WSDL `xs:decimal` `minOccurs=1`. No env. No 10 de Mercantil. No 30 de Luciani |
| `IDBeneficio` | `0`, o env `ZURICH_ID_BENEFICIO` (Q2, 2026-12-14) |
| `AniosSinSiniestro` | `0` (el hub no tiene historial; Q2) |
| `MesAnioFacturacion` | primer día del mes actual, `xs:dateTime` (Q2) |
| `FechaVigenciaDesde` / `Hasta` | hoy / +1 mes (mismo criterio que Mercantil, **SUP-1**) |
| `IDTipoPersona` | `P` (Persona). `E` (Empresa) fuera de v1 (PA-5) |
| `IDCondicionIVA` | `1` (CONSUMIDOR FINAL) (PA-5) |
| `IDViaCobro` / `IDPlanPago` | `4` / `61` (tarjeta, 1 cuota), override por env (PA-5) |
| `IDTipoPoliza` | `M` (PA-5) |
| `IDUso` | `particular` o **ausente** → `1` (Q7). `comercial` → error «uso no mapeado» (PA-5) |
| `IDProvincia`, `IDLocalidad`, `CodigoPostal` | Tabla `zurich_localidad` (ADR-017). Seed desde el Excel; búsqueda `codigo_postal` + nombre. 0 o >1 filas → error, sin SOAP. No inventar IDs (Q1, 2026-12-14). |
| `CodigoInfoauto` | `String(solicitud.vehiculo.infoauto)` **sin pad** (Q8, recomendado). Si falta, error (PA-4). Verificación de tipo/ancho vs Mercantil y Sancor: Jira (Q8) |
| `Anio` | `solicitud.vehiculo.anio` |
| `Es0km` | `solicitud.ceroKm` o `false` |
| `FechaNacAsegurado` | `conductor.fechaNacimiento` leída del **asegurado** (Q10). **Se envía.** WSDL `minOccurs=1`. No inventar. El handler no vuelve obligatorio `conductor` para Mercantil (ERP-330); el ACL Zurich sí lo exige para SOAP |
| `IDSexoAsegurado` | `conductor.sexo`: `F` / `M` (Excel). Si falta, error «faltan datos del asegurado». No inventar (Q4) |
| `IDEstadoCivilAsegurado` | `conductor.estadoCivil` → Excel `1` Soltero, `2` Casado, `3` Divorciado, `4` Viudo. Si falta, el mismo error. No inventar (Q4) |
| `IDProducto`, `IDRiesgo`, `IDSegmento` | **Q5 sin confirmar.** Propuesta: tabla Postgres vacía (misma idea que ADR-017), no env. El Excel Luciani tiene un único triple `9/9/107`; no se usa como HOM. Hasta confirmación + seed HOM, el mapper no inventa esos IDs. |
| `IDTipoCombustible` | `solicitud.gnc === true` → `G`; si no → `N`. No hay diesel en el formulario HOM (Q3) |
| `Detalles` | Solo si `gnc === true`: un ítem de **Equipo de GNC**. Si no hay GNC, **omitir** el elemento (`minOccurs=0`). No mapear `sumaAsegurada` canónica a `SA` (Q3) |
| `IDClausula`, `AsistenciaID`, `IDRastreoVehicular` | **Q11 sin confirmar.** Propuesta: `IDClausula=N`; omitir `AsistenciaID` e `IDRastreoVehicular` si el WSDL lo permite. |

Bifurcación GNC (`gnc === true`). Completar obligatorios del WSDL y los de esa rama (Excel Generales, no inventados):

| Campo `DocCanalINCotizacionMotorItemcoberturaDetalle` | Valor | Por qué |
|---|---|---|
| `IDAccesorio` | `3` | Equipo de GNC |
| `IDCobertura` | `252` | Accesorio GNC (pareja del accesorio 3) |
| `SA` | `50000` | `Monto_Minimo` del Excel (no la suma del vehículo) |
| `ItemcoberturaDetalleID` | `1` | WSDL `minOccurs=1`; primer (y único) detalle del ítem |
| `ItemIDCanal` | `1` | WSDL `minOccurs=1`; mismo valor que `ItemID` |

No se envían otros accesorios. `sumaAsegurada` canónica no entra al SOAP de Zurich en v1: Zurich valúa el auto por InfoAuto.

Datos del asegurado (Q4, Q10): **obligatorios en el alta** (CU-10, persona física): sexo, estado civil y **fecha de nacimiento**. Se persisten en `asegurado`. En la cotización el **front** copia al body (`conductor.sexo`, `conductor.estadoCivil`, `conductor.fechaNacimiento`). El ACL **envía** `FechaNacAsegurado` (y sexo/civil). No consulta Postgres. **ERP-308 no queda bloqueado** por el PR de formulario: el mapper se escribe ahora. Hoy esos campos no existen en form/DB; ese corte (Figma + CU-10 + migración nivel 3) corre en paralelo. Sin fecha no se inventa: el ítem Zurich falla por datos, el ACL no se postergan. Clientes viejos: sin backfill.

### 4.4 Mapeo Desglose → `CotizacionCanonica` (propuesta; PA-6)

| Canónico | Wire |
|---|---|
| `proveedorId` | `"prov_zurich"` |
| `prima` | `Desglose.Premio`; si falta o no es número, `OrdenCosto` con `IDConcepto=52` (PA-6) |
| `moneda` | `"ARS"` (Orden.IDMoneda si viene y es ARS; si no, ARS) |
| `cobertura` | `Desglose.Descripcion` (si vacío, `DescripcionLarga`) |
| `vigenciaDesde` / `Hasta` | `Orden.FechaVigenciaDesde` / `Hasta` |
| `estimado` | `false` |
| `error` | ausente en éxito |

Catálogo `IDConcepto` (Jira, para `OrdenCostos` si PA-6 elige costos y no `Desglose.Premio`): Prima Técnica `1`, Premio Total `52`, Valor Cuota `1001`, IVA `11`.

### 4.5 Errores de negocio en HTTP 200 (ERP-317)

Inspeccionar, en este orden:

1. `estado` (`OK` \| `Warning` \| `Error`). `Error` → ítem de error. `Warning` con `Desglose` no vacío: devolver planes y **no** copiar el warning al `error` canónico (**SUP-2**).
2. `RespuestaCanal.Codigo` / `Mensaje`. **Q6 diferida a [ERP-343](https://garridomateosys.atlassian.net/browse/ERP-343):** no se cierra el catálogo de códigos de éxito en este ACL. Hasta ERP-343, `estado=Error` → ítem de error; `OK`/`Warning` con `Desglose` no vacío se mapea como hoy (`Desglose.Premio`). HTTP 200 **no** es éxito. El `Codigo` no se usa como única fuente de verdad y no se loguea el `Mensaje` (ADR-010).
3. `Desglose` vacío con `estado=OK` → un ítem de error «sin planes».

Textos de `error` canónico: catálogo ADR-010 / el mismo estilo que Mercantil («proveedor no disponible», «sin respuesta del proveedor»). Nunca el XML crudo ni `RespuestaCanal.Mensaje` si trae PII; si el mensaje de canal es técnico y corto, se puede mapear a un código fijo.

### 4.6 Variables de entorno (ERP-310; sin valores)

Obligatorias para intentar el SOAP:

- `ZURICH_SOAP_URL`
- `ZURICH_PIC_USER`, `ZURICH_PIC_PASSWORD`
- `ZURICH_AEC_USER`, `ZURICH_AEC_PASSWORD`

Parametrización de canal (PA-1, **sin default en código**; el Excel documenta familia 12995 / sociedad 119403 / plan 971 de **Luciani Otano**, no de HOM):

- `ZURICH_FAMILIA_ID`, `ZURICH_SOCIEDAD_ID`, `ZURICH_PLAN_ID`

Nunca en el repo. Local: `.env` gitignored. Despliegue: ERP-310.

## 5. Criterios de aceptación

Tomados de ERP-308; testeables:

- [ ] CA-01: `prov_zurich.ts` existe y `deno check` pasa.
- [ ] CA-02: implementa `IProveedorACL.cotizar(solicitud, signal): Promise<CotizacionCanonica[]>`.
- [ ] CA-03: cada paquete de `<Desglose>` es un `CotizacionCanonica` con `estimado: false`.
- [ ] CA-04: falla de transporte o negocio → un elemento `error`, `prima: 0`, `estimado: true`; no relanza.
- [ ] CA-05: no importa ni comparte código con otros archivos bajo `acl/mappers/`.
- [ ] CA-06: `toProveedorRequest` y `toCanonical` son privados.
- [ ] CA-07: ramos canónicos `automotor` \| `hogar`; códigos Zurich no entran a `_shared/types.ts`.
- [ ] CA-08 (ERP-311): Deno.test sin red cubre éxito con N filas de Desglose, HTTP 200 + `estado=Error`, abort, env faltante.
- [ ] CA-09: `aclsAutomotorPorDefecto` **no** incluye Zurich en este PR.

## 6. Supuestos

- **SUP-1:** vigencia +1 mes si el canónico no trae fechas (alineado a Mercantil).
- **SUP-2:** `estado=Warning` con Desglose se trata como éxito parcial (planes sí, warning no sale al PAS).
- **SUP-3:** el Excel `APIS/ZURICH/Excel de parametros MOTOR Produccion Familia(12995).xlsx` es la fuente del catálogo de provincia/localidad/CP (y otros lookups). Se carga a una tabla nueva; el ACL no hardcodea IDs. Familia/Sociedad/Plan de ese archivo son de Luciani Otano, no de HOM.

## 7. Preguntas abiertas

Cerradas 2026-12-14. La spec sigue **En revisión** hasta que un humano la apruebe.

- **PA-1 (cerrada):** `FamiliaID` / `SociedadID` / `PlanID` solo por env, sin default. El Excel `Familia(12995)` es Luciani Otano (`12995` / `119403` / `971`); no se hardcodea como HOM. Sin esas tres env → ítem de error, sin SOAP.
- **PA-2 (enmendada Q10, 2026-12-14):** `FechaNacAsegurado` sale de `conductor.fechaNacimiento`, copiada del registro del asegurado. **Se envía.** No se inventa. ERP-308 **no** se bloquea a un ticket de front. El handler no exige `conductor` (ERP-330, Mercantil). Sin fecha, ese ítem Zurich es error de datos; el mapper igual se implementa. No se loguea (ADR-010).
- **PA-3 (cerrada para el ACL):** el mapper solo respeta `AbortSignal`. No elige timeout. **ADR-004 (4 s) sigue vigente.** El handler ya usa 25 s para Mercantil (`TIEMPO_ESPERA_MERCANTIL_MS`); al registrar Zurich (ERP-309) se **propone** el mismo presupuesto, con **enmienda de ADR-004** (Mercantil ~11–12 s, Sancor 19,3 s). Esta spec no anula los 4 s. Medición Zurich: ERP-320.
- **PA-4 (cerrada):** hace falta `vehiculo.infoauto`. Se envía en `CodigoInfoauto`. Si falta → error «falta InfoAuto». No se inventan `MarcaCodigo`/`ModeloCodigo`. Tablas Zurich de marca/modelo = ERP-316, después.
- **PA-5 (cerrada):** catálogos del Excel (hojas Generales / ViaCobro / Tipo Pza), no del productor Luciani: `IDTipoPersona=P`, `IDCondicionIVA=1`, `IDUso=1` si `uso` es particular o ausente (Q7; si es `comercial`, error «uso no mapeado»), `IDViaCobro=4` y `IDPlanPago=61` (1 cuota tarjeta; override por env), `IDTipoPoliza=M`.
- **PA-6 (cerrada):** `prima` = `Desglose.Premio`. Si falta, `OrdenCosto` con `IDConcepto=52`. No se usa Prima Técnica (`1`) como prima canónica.
- **Q1 (cerrada, 2026-12-14):** localidades del Excel → tabla Postgres `zurich_localidad` (vacía en la migración) + ADR-017. Lookup `codigo_postal` + nombre; 0 o >1 filas → error, sin SOAP. No inventar IDs.
- **Q2 (cerrada, 2026-12-14):** `AniosSinSiniestro=0`; `MesAnioFacturacion` = primer día del mes actual; `IDBeneficio=0` o env `ZURICH_ID_BENEFICIO`.
- **Q3 (cerrada, 2026-12-14):** v1 confirmada. `IDTipoCombustible` = `G` si `gnc`, si no `N`. Sin GNC no hay `Detalles`. Con GNC, un detalle: accesorio `3`, cobertura `252`, `SA=50000` (`Monto_Minimo`), más `ItemcoberturaDetalleID` e `ItemIDCanal` = `1` (obligatorios del WSDL). No se usa `sumaAsegurada` canónica ni se inventa otro monto.
- **Q4 (cerrada, 2026-12-14):** sexo y estado civil son **necesarios en el alta** y en cotización se leen del **registro del cliente**. Canónico: `conductor.sexo` (`F`\|`M`) y `conductor.estadoCivil` (`soltero`\|`casado`\|`divorciado`\|`viudo`) → `IDSexoAsegurado` / `IDEstadoCivilAsegurado` (`1`–`4`). El ACL no consulta `asegurado`. Si faltan en la solicitud → error «faltan datos del asegurado». Formulario + columnas = otro PR (CU-10); no se implementan en el mapper.
- **Q5 (propuesta, sin confirmar):** `.env` **no** mapea `IDProducto` / `IDRiesgo` / `IDSegmento`. Alternativa: tabla Postgres vacía (catálogo HOM, no Luciani), leída por puerto como ADR-017. No hay seed hasta Cond. Plan de HOM. Comentario en ERP-343: identificar esos IDs sigue pendiente.
- **Q6 (diferida, 2026-12-14):** el éxito semántico de un `200` (códigos de `RespuestaCanal`, suma asegurada que usó Zurich, precios por cobertura) **no se cierra en ERP-308**. Tarea: [ERP-343](https://garridomateosys.atlassian.net/browse/ERP-343). ERP-317 sigue cubriendo solo `estado=Error`.
- **Q7 (cerrada, 2026-12-14):** `uso` ausente se asume **particular** → `IDUso=1`. Comercial → error «uso no mapeado». El handler no se vuelve más estricto.
- **Q8 (diferida, 2026-12-14):** Zurich v1 envía `String(infoauto)` **sin pad**. Verificar tipo y longitud vs Mercantil y Sancor: [ERP-344](https://garridomateosys.atlassian.net/browse/ERP-344). No copiar el pad a 7 de Sancor hasta esa evidencia.
- **Q9 (cerrada, 2026-12-14):** `Comision`, `BonificacionComercial` y `BonificacionViacobro` van en **`0`**. Confirmado: comisión y bonificación en cero. Son `xs:decimal` obligatorios; no se usa env ni el 10 de Mercantil ni el `Comision_max` de Luciani.
- **Q10 (cerrada, 2026-12-14):** la fecha de nacimiento se lee del **asegurado** y **se envía** en `FechaNacAsegurado`. Zurich **no** queda bloqueado a un ticket de front: el ACL se implementa en ERP-308. Alta + columna `fecha_nacimiento` = mismo corte CU-10 que sexo/estado civil. No se inventa fecha.
- **Q11 (propuesta, sin confirmar):** `IDClausula=N`; omitir `AsistenciaID` e `IDRastreoVehicular` en v1 si el WSDL lo permite.

## 8. Riesgos

- Nivel 3 al tocar `supabase/functions/**` y secretos. Plan y PR de código: etiqueta `revisión-previa`; avisar a Yaco **antes** de codear el mapper.
- WSDL de **test**. No usar URL ni claves de producción.
- El WSDL exige fecha de nacimiento: tensiona ADR-010 (no loguear PII; minimizar envío).
- ERP-308 está bloqueado en Jira por ERP-310: el código puede leer env y degradar si faltan; el `secrets set` no es este PR.

## Changelog

| Fecha | Cambio |
|---|---|
| 2026-12-14 | Borrador inicial. WSDL preprod verificado (HTTP 200). Rama `erp-308-acl-zurich`. |
| 2026-12-14 | PA-1 a PA-6 cerradas con evidencia Excel/WSDL/hub. Spec En revisión. |
| 2026-12-14 | Q1: tabla `zurich_localidad` + ADR-017. Q2: defaults de wire `AniosSinSiniestro=0`, `MesAnioFacturacion=mes actual`, `IDBeneficio=0`. |
| 2026-12-14 | Q3: GNC → combustible `G` + `Detalles` accesorio 3 con `SA` mínimo 50.000; sin GNC omitir `Detalles`. |
| 2026-12-14 | Q4: sexo y estado civil obligatorios en alta; el hub los recibe en `conductor` copiados del cliente; ACL no lee la DB. |
| 2026-12-14 | Q6 diferida a ERP-343: contrato de 200 semánticamente válido (suma, precios por cobertura, catálogo de Código). |
| 2026-12-14 | Q7: `uso` ausente = particular. Q8: sin pad; verificación de formato InfoAuto en ERP-344. |
| 2026-12-14 | Q9: comisión y bonificación fijas en `0`. |
| 2026-12-14 | Q10: fecha de nacimiento del asegurado se envía; ERP-308 no se bloquea por el form. |
| 2026-12-14 | Q1 y Q2 escritas en §7. Q5 y Q11 quedan como propuesta sin confirmar (no env para producto/riesgo). |
| 2026-12-14 | PA-3: el ACL no anula ADR-004; 25 s para Zurich queda como propuesta de ERP-309 + enmienda ADR. |
