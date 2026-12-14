# Zurich PIC — wire Automotor (`CotizarAutomovilStruct`)

Fuente: WSDL preprod `servicioscanales.asmx?WSDL` bajado 2026-12-14 (HTTP 200). Copia local: [`servicioscanales.wsdl`](servicioscanales.wsdl). Sin secretos.

## Endpoint

| | |
|---|---|
| URL (preprod) | `https://serviciostest.zurich.com.ar/preprod/wsintegracioncanales/servicioscanales.asmx` |
| Namespace | `http://www.servicioszurich.com.ar/` |
| SOAPAction | `http://www.servicioszurich.com.ar/CotizarAutomovilStruct` |
| Operación v1 | `CotizarAutomovilStruct` |
| No usar en v1 | `CotizarAutomovil` (`pXML` string), `EmisionOrdenStruct`, hogar/comercio/agro |

## Auth y trazabilidad (wrapper)

`pUsuario`, `pPassword`, `pUsuarioAec`, `pPasswordAec`, `pIdTransaccionExterno`, `cotizacionIn`.

## Request (`DocCanalINCotizacionMotor`)

`cotizacionIn.Orden`:

`OrdenID`, `IDRiesgo`, `FamiliaID`, `SociedadID`, `PlanID`, `IDTipoPoliza`, `IDTipoPersona`, `IDCondicionIVA`, `EsRenovacion`, `Comision`, `BonificacionComercial`, `BonificacionViacobro`, `FechaVigenciaDesde`, `FechaVigenciaHasta`, `IDViaCobro`, `IDPlanPago`, `IDProducto`, `IDSegmento`, `IDProvincia`, `CantItem`, `AdmiteExcepciones`, `IDBeneficio`, `Items`.

Cada `DocCanalINCotizacionMotorItem` (desglose masivo: `PerteneceDesglose=true`, `PaqueteID=-1`):

`ItemID`, `OrdenID`, `IDLocalidad`, `CodigoPostal`, `AsistenciaID`, `PaqueteID`, `AniosSinSiniestro`, `FechaNacAsegurado` (WSDL `minOccurs=1`), `CodigoInfoauto`, `IDTipoCombustible`, `MesAnioFacturacion`, `Es0km`, `Anio`, `ModeloCodigo`, `MarcaCodigo`, `IDClausula`, `IDRastreoVehicular`, `IDUso`, `IDSexoAsegurado`, `IDEstadoCivilAsegurado`, `Detalles`.

`FechaNacAsegurado` (WSDL `minOccurs=1`): v1 sale de `conductor.fechaNacimiento` (alta → `asegurado` → POST). **Se envía.** ERP-308 no espera el PR de formulario. No inventar.

`IDSexoAsegurado` / `IDEstadoCivilAsegurado` (Excel): `F`/`M`; civil `1` Soltero, `2` Casado, `3` Divorciado, `4` Viudo. v1: salen de `conductor` en el POST (alta de cliente → registro `asegurado` → body). Si faltan, no se inventan.

`IDTipoCombustible` (Excel): `N` Nafta, `D` Diesel, `G` GNC. v1 HOM: `G` si `gnc`, si no `N`.

`Detalles` (`minOccurs=0`). v1: omitir si no hay GNC. Si hay GNC, un `DocCanalINCotizacionMotorItemcoberturaDetalle`: `IDAccesorio=3` (Equipo de GNC), `IDCobertura=252`, `SA=50000` (`Monto_Minimo` Excel), `ItemcoberturaDetalleID=1`, `ItemIDCanal=1` (WSDL `minOccurs=1`). No usar `sumaAsegurada` canónica como `SA`.

Fechas: `xs:dateTime`. Decimales: punto, sin miles.

## Response

`ResultadoIntegracionCanalesOfDocCanalOUTCotizacionMotor`:

- `estado`: `OK` \| `Warning` \| `Error`
- `mensajeResultado`
- `datosResultado.Orden` (`Items`, `OrdenCostos`, **`Desglose`**)
- `datosResultado.MensajeCanal` (`Tipo`, `Codigo`, `Mensaje`)
- `datosResultado.RespuestaCanal` (`Codigo` int, `Mensaje`)

Cada `DocCanalOUTCotizacionMotorDesglose`: `PaqueteID`, `Descripcion`, `Franquicia`, `Prima`, `Premio`, `PremioAnual`, `IVA`, `Impuestos`, `DerechoEmision`, `DescripcionLarga`, `Suscripcion`, `PaqueteExcepcion`, …

`OrdenCosto.IDConcepto` (catálogo Jira ERP-308): `1` prima técnica, `52` premio total, `1001` valor cuota, `11` IVA.

HTTP 200 no implica éxito: hay que leer `estado` y `RespuestaCanal`.

## Lookups

Excel ya en el repo: `Excel de parametros MOTOR Produccion Familia(12995).xlsx` (provincia, localidad, CP, estado civil, coberturas, accesorios). No trae Familia/Sociedad/Plan en la hoja Generales.

## Env (nombres)

`ZURICH_SOAP_URL`, `ZURICH_PIC_USER`, `ZURICH_PIC_PASSWORD`, `ZURICH_AEC_USER`, `ZURICH_AEC_PASSWORD`, `ZURICH_FAMILIA_ID`, `ZURICH_SOCIEDAD_ID`, `ZURICH_PLAN_ID`.
