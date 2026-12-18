# Sancor Seguros, cotizar Automotor: cómo se conecta y qué hay que tener en cuenta

| | |
|---|---|
| **Fecha de las pruebas** | 2026-12-14 |
| **Entorno** | Solo pre-producción: `https://external-pre-api.gruposancorseguros.com/apissa/pre-catalog` |
| **Estado** | Notas de conexión. No es una spec ni cambia criterios de ningún ticket |
| **Ticket** | ERP-341 |
| **Complementa** | `docs/integracion-proveedores-api.md` (checklist por compañía), `APIS/SancorSeguros/` (contratos), `sancor-automotor-byclaude.md` (análisis de ERP-330) y [`sancor-automotor-casos.md`](sancor-automotor-casos.md) (tabla de casos de referencia) |
| **Reemplaza en parte** | El análisis de ERP-330 dice que la cotización «no se pudo probar» y que faltaba el usuario del token. Eso quedó superado: acá hay token, localidades y una cotización con 200 |

Cada afirmación lleva una etiqueta. **Medido** es lo que se vio en una respuesta de pre. **Documentado** es lo que dice un contrato OpenAPI. **Inferido** es una deducción que no se confirmó con Sancor.

## TL;DR

- La cotización de autos funciona de punta a punta. Un Palio 2007 en Tandil devolvió 12 planes con prima anual y cuota mensual (medido).
- El código de productor es **de Sancor (6 dígitos)**. No es el de Mercantil (5 dígitos, usuario `MXXXXX`) ni el usuario Auth0 del intermediario.
- El cuerpo va envuelto en `vehicleQuotation`. `cityCode` es obligatorio y sale de `GET /localities` (medido).
- `vehicleCode` va con **7 dígitos y ceros a la izquierda** (medido con un auto de 6 dígitos).
- La cotización tardó **19,3 s**. El timeout del hub es 4 s.
- Sancor no tiene campos de comisión ni de adquisición en la cotización. Lo que Mercantil recibe como `comision` y `bonificacion` no tiene equivalente (documentado).
- Pendientes con Sancor: ver la sección 9.

## 1. Qué hace falta tener

| Pieza | Dónde se consigue | Notas |
|---|---|---|
| Clave de la aplicación (`gss_apiclient_id`) | Developer Portal, aplicación registrada y suscripta a Automotores, Servicios de Autenticación y APIs Generales | Va en todas las llamadas, incluida la del token. El Secreto de la aplicación no se usa en estas llamadas (medido) |
| Usuario y clave de intermediario | Los crea Sancor. Se piden con un SOLHDG en el Portal de Intermediarios, módulo Contacto, Herramientas de Gestión | No son los del Developer Portal. Si el usuario se bloquea, Sancor lo desbloquea y exige generar una clave nueva con «¿Olvidaste tu contraseña?» |
| `app_client` | Valor fijo `Ceibo` | Es el valor de ejemplo del contrato y es el que la API acepta (medido). El nombre de la aplicación del portal da 500 |
| Código de productor y de organizador | Portal de Intermediarios, Preferencias de contacto, desplegable «Intermediario» | En Sancor el productor es **6 dígitos** (`prodProducerCode`). No es el sufijo numérico del usuario Auth0. El par que cotiza para esta cuenta es **215268** / **152264** (`upperProducerCode`). Con el otro organizador, **153028**, la API responde «El productor no pertenece a la organización» (medido). Mandar 52264 (el sufijo del usuario) da `GSS-400-004` «Vehicle Code is not valid» aunque el InfoAuto sea el de los ejemplos. Mercantil en estas pruebas usa el productor **83645**, otra matrícula: los precios no son de la misma persona. Formato por compañía: [`integracion-proveedores-api.md`](../integracion-proveedores-api.md#código-de-productor-por-compañía) |
| `productCode` | El ejemplo del contrato es 24 | 24 pasó la cotización de autos (medido). Sancor no publica la lista de productos |
| Código de vehículo | InfoAuto | Ver la sección 5 |

Las credenciales viven en variables de entorno (`SANCOR_CLIENT_ID`, `SANCOR_INTERMEDIARIO_USER`, `SANCOR_INTERMEDIARIO_PASSWORD`, `SANCOR_APP_CLIENT`) y nunca en el repo.

## 2. Autenticación

```
POST /v2/security/auth0/token
Headers: gss_apiclient_id
Body: { "username": "...", "password": "...", "app_client": "Ceibo" }
→ 200 { access_token, id_token, scope, expires_in, token_type }
```

- **Medido.** `expires_in` es 86400 (24 horas). El ejemplo del contrato decía 3600. El ACL tiene que leer el valor de la respuesta.
- **Medido.** Para cotizar y para consultar localidades se manda `Authorization: Bearer <id_token>`. Con el `access_token` la cotización responde 401, y `GET /v2/security/auth0/token/validate` solo acepta el `id_token`. El contrato no lo dice.
- **Medido.** Un usuario o clave incorrectos dan 403 `invalid_grant` («Usuario o contraseña incorrecta»). Un `app_client` desconocido da 500. Un 500 en el token no distingue «credenciales malas» de «caído».
- **Inferido.** Los intentos fallidos pueden bloquear al usuario. Conviene no reintentar a ciegas y no probar con claves viejas.

## 3. Localidades

```
GET /localities?zipCode=7000&countryCode=AR
Headers: gss_apiclient_id, Authorization: Bearer <id_token>
→ 200 { localities: [{ cityId, cityName, zipCode, stateCode, stateName, countryCode, countryName }], paging, messages }
```

- **Documentado.** `zipCode` y `countryCode` son obligatorios **los dos**. Con uno solo el gateway responde 400 «required API parameters are missing», que no dice cuál falta.
- **Medido.** El CP 7000 devuelve 10 localidades. **Tandil es `cityId` 14857.** Los códigos de ciudad de Sancor no coinciden con los de Mercantil (20512 para Tandil).
- Un mismo CP abarca varias localidades. Hay que dejar elegir al PAS y mandar `cityCode` junto con `postalCode`.
- `cityCode` figura como opcional en el contrato de cotización, pero la API lo exige y valida que coincida con el CP (medido: «CityID doesnt match with PostalCode»).

## 4. Cotizar

```
POST /quotations/vehicle/automotive
Headers: gss_apiclient_id, Authorization: Bearer <id_token>
Body: { "vehicleQuotation": { ... } }
```

**El cuerpo va envuelto en `vehicleQuotation`.** Sin el envoltorio el gateway cae con 500 («Cannot read properties of undefined (reading 'zone')»).

Cuerpo mínimo que respondió 200 (medido):

```json
{
  "vehicleQuotation": {
    "person": { "identificationType": "D", "identificationNumber": 30123456, "isJuridicPerson": false },
    "currencyCode": 1,
    "productCode": 24,
    "policyPeriodStartEffectiveDate": "2026-12-14T00:00:00",
    "policyVigencyCode": 1,
    "policyPaymentPeriodicityCode": 5,
    "policyQuotas": 12,
    "intermediary": { "prodProducerCode": <productor>, "upperProducerCode": <organizador> },
    "zone": { "postalCode": 7000, "cityCode": 14857 },
    "vehicle": {
      "vehicleCode": "0170502",
      "vehicleYear": 2007,
      "yearSuggestedValue": 7524000,
      "vehicleUseTypeCode": 2,
      "vehicleTrackingEquipment": false
    },
    "conditionCode": 4
  }
}
```

Códigos del contrato (documentado): vigencia 1 anual, 2 semestral, 3 trimestral. Periodicidad de pago 5 mensual, 7 cuotas. Uso 2 particular, 4 particular y/o comercial, 7 transporte general rutero. Condición de IVA 1 a 8 (4 es consumidor final). Tipos de documento `D`, `C`, `L`, `I`, `J`.

Nota de copia. En el contrato, algunos valores de los enums del tipo de documento traen un espacio no separable (`\xa0`) delante. No copiarlos tal cual.

### Respuesta (medido)

`vehicleQuotation.plans[]`, cada plan con `module.coverageName`, `premium` (prima de la vigencia), `quotaPremiumMonthly` (cuota mensual) y `success`. Con vigencia anual y 12 cuotas, `premium` es 12 veces la cuota mensual. Los 12 planes del Palio vinieron con `success: true`.

Ejemplo, Palio 1.4 5P FIRE ELX TOP II 2007, valor 7.524.000, Tandil, particular:

| Plan | Prima anual | Cuota mensual |
|---|---|---|
| Auto Max 1 (RC solo) | 513.497 | 42.792 |
| Garage | 30.668 | 2.556 |
| Auto Max 16 (RC/IP/IT) | 762.418 | 63.535 |
| Auto Max 15 (RC/IT/RT) | 841.903 | 70.159 |
| Auto Max 3 (RC/IP/IT/RT/RP) | 883.380 | 73.615 |
| Auto Max 6 (RC/AT/IP/IT/RP/RT) | 978.093 | 81.508 |
| Auto Max 13 (RC/AT/IT/RT) | 1.081.812 | 90.151 |
| Auto Premium Max | 1.100.562 | 91.714 |
| Todo Riesgo 8 % | 1.379.114 | 114.926 |
| Todo Riesgo 5 % | 1.457.795 | 121.483 |
| Todo Riesgo 2 % | 2.185.599 | 182.133 |
| Todo Riesgo 1 % | 2.795.381 | 232.948 |

## 5. Código de vehículo

- `vehicleCode` es un **string con el código InfoAuto en 7 dígitos**. `"0170502"` funcionó y `"170502"` dio 400 «Parámetros de entrada inválidos/mal escritos» (medido).
- Los códigos InfoAuto de Mercantil sirven como fuente. El 170502 de Mercantil es el mismo auto en Sancor (medido).
- **Inferido, sin probar.** Los autos más nuevos tienen códigos de 6 dígitos (por ejemplo 450255, Hilux 2020). Probé sin el cero y dio el mismo error de esquema. Falta probar con el cero agregado.
- Sancor no ofrece catálogo de vehículos en los productos que tenemos. El catálogo de Mercantil (`/vehiculos/v1/...`) es la fuente común.
- Sancor pide el valor del vehículo (`yearSuggestedValue`, obligatorio). Mercantil lo calcula por su cuenta y expone el valor InfoAuto en `/vehiculos/v1/{id}/valores`.
- Un auto fuera del producto da 400 «El vehículo que intenta cotizar no está permitido». Esto apareció con un organizador equivocado, así que no se sabe cuándo es del auto.

## 6. Errores

| HTTP | Forma | Qué quiere decir (medido salvo aviso) |
|---|---|---|
| 401 | `{"httpCode","httpMessage","moreInformation":"OperationError"}` | Token inválido para ese endpoint (por ejemplo el `access_token`) |
| 400 | `{"httpCode","httpMessage","moreInformation"}` | El gateway rechaza antes de llegar al servicio. Incluye «cityCode is missing» y «required API parameters are missing» |
| 400 | `{"messages":[{status,code,text,help}]}` con `GSS-400-003` | Error de esquema: algún campo mal escrito (por ejemplo `vehicleCode` sin ceros) |
| 400 | Igual, con `GSS-400-004` | Error de negocio. El `help` dice el motivo: «CityID doesnt match with PostalCode», «El productor no pertenece a la organización», «El vehículo que intenta cotizar no está permitido», «Vehicle Code is not valid» (este último, medido al mandar 52264 en vez de 215268) |
| 500 | `{"httpCode","httpMessage","moreInformation"}` | Cuerpo sin `vehicleQuotation` o `app_client` desconocido |
| 403 | `{"error":"invalid_grant",...}` | Token: usuario o clave incorrectos |

Hay **dos formas de error** conviviendo: la del gateway y la del servicio (`messages[]`). El cliente tiene que tolerar las dos. El ACL tiene que convertir ambas a la forma canónica (ADR-015): un ítem con `error`, `prima: 0` y `estimado: true`, sin relanzar.

## 7. Tiempos y límites

- Cotización: **19,3 s** (una medición). Token: 1,7 a 2,7 s. Localidades: 0,5 s. Módulos: 0,2 s.
- El hub tiene timeout global de 4 s y Circuit Breaker por proveedor (ADR-002, ADR-003). A este ritmo Sancor siempre cortaría. Hay que decidir con Sancor si la cotización tiene una variante más rápida o si el flujo necesita ser asíncrono.
- El portal de desarrolladores permite 2 sesiones activas por usuario.
- No se midió ningún límite de llamadas por minuto.

## 8. Diferencias con Mercantil que afectan al contrato canónico

| Tema | Mercantil | Sancor |
|---|---|---|
| Comisión y descuento | `comision` y `bonificacion` en el request, limitados por esquemas del productor | No existen en el request. Hay `discountCustomizations` con códigos 58, 90 y 173 que no sabemos qué descuentos son |
| Prima | Un solo `premio` por plan (parece mensual, inferido) | `premium` anual y `quotaPremiumMonthly` por separado |
| Valor del vehículo | Lo calcula Mercantil e ignora el que se le manda | Obligatorio y lo manda el cliente |
| Localidad | `localidad.id` y `codigo_postal` | `zone.cityCode` y `zone.postalCode`, con códigos propios |
| Código de vehículo | InfoAuto como entero | InfoAuto como string de 7 dígitos |
| Vigencia | No la informa | La manda el cliente y la API la respeta |
| Token | JWT único | `id_token` y `access_token`, se manda el `id_token` |
| Cuotas | Solo 1 habilitada con el productor de prueba | `policyQuotas: 12` mensual funcionó |
| Número de productor | 5 dígitos; el usuario de API es `M` + esos dígitos (`MXXXXX`) | 6 dígitos en `prodProducerCode`; usuario Auth0 distinto; organizador aparte |

## 9. Preguntas abiertas para Sancor

1. ¿Cuándo un auto «no está permitido»? ¿Hay una lista de marcas, años o antigüedad máxima?
2. ¿El `vehicleCode` siempre lleva 7 dígitos? ¿Qué pasa con códigos de 6 dígitos?
3. ¿Qué son los `discountCustomizations` 58, 90 y 173? ¿Hay un porcentaje de adquisición o de comisión que se pueda indicar en la cotización?
4. ¿Qué `productCode` corresponde a cada producto (autos, pick up, motos) y a cada plan?
5. ¿Por qué tarda 19 s la cotización? ¿Hay un modo más rápido?
6. ¿Pre-producción exige whitelist de IP? No se vio ninguna restricción, pero no lo confirmamos.
7. ¿Hay que tener una suscripción a InfoAuto para usar `vehicleCode` en producción?
8. ¿Los endpoints de producción son los mismos y con qué credenciales?

## 10. Qué no se probó

- Producción, la emisión y la emisión de otros ramos.
- Autos de 6 dígitos con el cero agregado, otros usos, 0 km, GNC, rastreador, asistencia y descuentos.
- Otras vigencias (semestral, trimestral) y `policyQuotas` distinto de 12.
- Otros códigos postales además del 7000.
- Tipos de persona jurídica y otros tipos de documento.
- Concurrencia: no se sabe cómo responde con varias cotizaciones a la vez.

## 11. Dónde está cada cosa

- Contratos OpenAPI: `APIS/SancorSeguros/Automotores/` (cotización, emisión), `APIS/SancorSeguros/Servicio_Autenticacion/` y `APIS/SancorSeguros/APIs_Generales/` (localidades, módulos, cartera de pólizas, despacho digital).
- El ACL de Sancor sigue siendo un mock: `supabase/functions/cotizar/acl/mappers/prov_sancor_seguros.ts`.
- Reemplazarlo requiere ticket de Jira, spec y plan (`docs/guia-spec-driven.md`).
