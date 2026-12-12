# API de Sancor Seguros para Automotor: qué ofrece, qué se pudo probar y cómo se compara con Mercantil

| | |
|---|---|
| **Autor** | Claude, a pedido de Yaco |
| **Fecha** | 2026-12-11 |
| **Entorno** | Solo «pre» (pruebas): `https://external-pre-api.gruposancorseguros.com/apissa/pre-catalog`. No se probó producción |
| **Estado** | Análisis **incompleto**: la cotización no se pudo probar (falta el usuario del token). Ver sección 1 |
| **Relacionado** | `mercantil-andina-automotor-byclaude.md` (mismo directorio), ERP-330, ERP-241 |

## TL;DR

- **Ya estamos suscriptos** a lo necesario. La aplicación `cotizacion-automotor` del portal tiene el «Default Plan» en tres productos: Automotores, Servicios de Autenticación y APIs Generales. No se suscribió nada nuevo.
- **No se pudo cotizar.** La cotización pide un token `Authorization` que se genera con un `username`, un `password` y un `app_client` **de Sancor** (no los del portal, no la clave de la aplicación). No los tenemos.
- **Sí se probó** la parte que solo pide nuestra clave de aplicación: `GET /modules/automotive` responde 200 con 18 módulos de cobertura.
- **Nombres de vehículo:** en Sancor el vehículo se identifica **solo por código InfoAuto** (`vehicleCode`), sin marca, modelo ni catálogo. Mercantil también usa el código InfoAuto como clave. Es la clave común, pero **no se verificó** que ambas aseguradoras acepten el mismo valor (ver sección 6).
- Sancor pide datos que Mercantil no pide: valor del vehículo, tipo y número de documento del cliente, condición ante el IVA, productor y organizador, 0 km, conductor menor de 25 años, más de 25 mil km por año, garage.
- Las variables mínimas están en `~/Escritorio/sancor-pre.env` (fuera del repo). Faltan las que se enumeran en la sección 7.

## 1. Cómo se midió y qué límites tiene

- Se entró al portal de desarrollador (IBM API Connect) con la cuenta que dio Yaco, **solo lectura**. Esa cuenta no se guardó en ningún archivo. Se leyeron productos, la aplicación existente, sus suscripciones y se bajaron las especificaciones OpenAPI (Swagger 2.0) de tres productos.
- La clave de la aplicación se copió directo a `~/Escritorio/sancor-pre.env` (permisos 600), sin imprimirla.
- Se llamó a la API de pre con esa clave. Hubo unas 25 llamadas, casi todas de error de forma, y solo una consulta útil.
- **Qué NO se probó:** la cotización, la emisión, el token, las localidades, el catálogo de vehículos, la moto. Todo lo que dependa del token queda por probar. Tampoco se miró el resto de los 22 productos (Hogar, Vida, Salud, Robo…) más allá de listarlos.
- Cada afirmación dice si es **medido**, **documentado** (lo dice la especificación) o **inferido**.

## 2. El portal

| Tema | Detalle |
|---|---|
| Plataforma | IBM API Connect, portal de desarrollador (Drupal). Ruta base `/apissa/pre-catalog` |
| Productos | 22: Automotores, Motovehiculos, APIs Generales, Servicios de Autenticación, Hogar (Protegido y Premium), Accidentes Personales (3), Amparo, Salud Max, Riesgos Varios, Robo (Movilidad, Bicicleta, Tecnología, Bolso, Cajero), Granizo, Anulación de póliza, Impresión de documento, Siniestro/Denuncia, Prestadores Siniestros |
| Nuestra aplicación | `cotizacion-automotor`, activada. **0 llamadas en los últimos 30 días** antes de estas pruebas (**medido** en su panel) |
| Suscripciones | Automotores 1.0.0, Servicios de Autenticación 1.0.0 y APIs Generales 1.0.0, todas en «Default Plan» |
| Credenciales de la aplicación | «Clave de API» visible y «Secreto de API» oculto (solo se puede verificar). La clave va en la cabecera `gss_apiclient_id` |

Trampas del portal (**medido**):

- **Falta el certificado intermedio.** El portal envía solo su certificado hoja (Sancor, emitido por GlobalSign) y sin el intermedio `GlobalSign RSA OV SSL CA 2018`. Algunos clientes (`curl`, `openssl`) lo rechazan con «unable to get local issuer certificate». Chromium lo completa solo. **El host de la API (`external-pre-api…`) sí envía la cadena completa.** Verificación OK.
- **Límite de sesiones:** el portal permite 2 sesiones activas por usuario. Una tercera cae en `/session-limit`, que obliga a terminar una. Hay que cerrar sesión siempre al terminar.
- Es intermitente: respuestas de 1 s mezcladas con otras que superan los 25 s.
- **La especificación descargada trae una clave embebida** dentro de su sección de seguridad. No coincide con la clave de nuestra aplicación. No es nuestra y no debe usarse ni guardarse.

## 3. Autenticación

Dos credenciales distintas en cada llamada (**documentado**):

| Qué | Cómo | Para qué |
|---|---|---|
| Clave de la aplicación | Cabecera `gss_apiclient_id: <clave>` | Identifica la aplicación. Tenemos esta |
| Token de usuario | Cabecera `Authorization: Bearer <access_token>` | Identifica al usuario de Sancor. **No lo tenemos** |

El token se pide a `TokenGenerator-V2` (Auth0):

```
POST /v2/security/auth0/token
{ "username": "...", "password": "...", "app_client": "..." }
→ { access_token, id_token, scope, expires_in: 3600, token_type: "Bearer" }
```

También existen `GET /security/generate/authorization/esb` (GetAuthESB) y `GET`/`POST /v2/security/auth0/token/validate` (TokenIntrospection). Estas dos no se leyeron en detalle.

Medido:

- Sin la cabecera `gss_apiclient_id` (aunque haya `Authorization`) la API devuelve 401.
- Con la clave pero sin los parámetros obligatorios devuelve 400 `{"httpCode":"400","httpMessage":"Bad Request","moreInformation":"One or more required API parameters are missing in the API request."}`. Esto incluye la cotización sin `Authorization`.
- `POST /v2/security/auth0/token` con datos falsos devolvió **500** `Internal Error` en 0,15 s. Un 500 ante credenciales malas es engañoso: no distingue «credenciales inválidas» de «caído».
- **Pruebas del token con el usuario y la clave del portal** (4 intentos en total, espaciados para evitar un bloqueo):
  - `app_client = cotizacion-automotor` (el nombre de nuestra aplicación): una vez sin respuesta en 60 s y otra con **500** en 0,18 s.
  - `app_client = Ceibo` (el ejemplo de la especificación): **403** `{"error":"invalid_grant","error_description":"Usuario o contraseña incorrecta."}` en 2 s.
  - Lectura (**inferida**): con un `app_client` desconocido el servicio falla con 500, y con `Ceibo` llega a validar el usuario. Por eso `Ceibo` parece un `app_client` válido y lo que no sirve son el usuario y la clave. **Las credenciales del portal no son las del token.**
  - No se probó más: los intentos fallidos con un usuario real pueden bloquear la cuenta.

## 4. Qué funciona (medido)

`GET /modules/automotive` con solo la clave de la aplicación responde 200 en 1,4 a 2,7 s. Devuelve 18 módulos de cobertura `{id, description}` (con espacios al final en la descripción, que hay que recortar). Los parámetros `organizer`, `producer` y `statistical_code` son opcionales y no cambiaron el resultado en las pruebas.

| id | Descripción |
|---|---|
| 1 | RC Cosas-Pers. y Pasj. Transp. |
| 3 | RC + I + RT+- AVyP |
| 5 | RC + I + RP + RT + AT + AVyP |
| 11 | I + RT |
| 12 | PREMIUM |
| 14 | RC + I + RP + RT + AVyP |
| 17 | RC + IT + RT + AT |
| 19 | RC + IT + RT + AVyP |
| 26 a 35 | TODO RIESGO con franquicia de 1 %, 2 %, 3 %, 4 %, 5 %, 6 % y 8 % (separados para «Autos Pick Up» y «Resto de Unid») |

La sigla de cada módulo no está explicada en la especificación. RC es responsabilidad civil. El resto (I, IT, RT, RP, AT, AVyP) es **inferido** (incendio, incendio total, robo total, robo parcial, accidente total, aprovisionamiento) y hay que confirmarlo con Sancor.

## 5. La cotización (documentado)

`POST /quotations/vehicle/automotive`, cabeceras `gss_apiclient_id`, `Authorization` y opcional `X-dynaTrace`. Respuestas documentadas: 200, 204, 400, 401, 403, 415, 422, 500 y 504.

### 5.1 Request: `vehicleQuotation`

| Campo | Obligatorio | Tipo y valores | Notas |
|---|---|---|---|
| `person.identificationType` | Sí | `D` DNI, `C` LC, `L` LE, `I` CI, `J` CUIT | Con un espacio no separable (`\xa0`) antes de algunas letras en la especificación: cuidado al copiar |
| `person.identificationNumber` | No | entero | Ejemplo 42055099 |
| `person.isJuridicPerson` | Sí | booleano | |
| `currencyCode` | Sí | entero | Ejemplo 1 |
| `productCode` | Sí | entero | Ejemplo 24. No se documenta la lista |
| `policyPeriodStartEffectiveDate` | Sí | fecha-hora | **La vigencia es una entrada** |
| `policyPeriodEndEffectiveDate` | No | fecha-hora | |
| `policyVigencyCode` | Sí | 1 anual, 2 semestral, 3 trimestral | |
| `policyPaymentPeriodicityCode` | Sí | 5 mensual, 7 cuotas | |
| `policyQuotas` | Sí | entero | |
| `intermediary.prodProducerCode` | Sí | entero | Código del productor. No lo tenemos |
| `intermediary.upperProducerCode` | Sí | entero | Código del organizador. No lo tenemos |
| `intermediary.statisticCode` | No | entero | Grupo estadístico |
| `zone.postalCode` | Sí | entero | Código postal |
| `zone.cityCode` | No | entero | ID de localidad |
| `vehicle.vehicleCode` | Sí | **string**, código InfoAuto | Pide una suscripción vigente a InfoAuto |
| `vehicle.vehicleYear` | Sí | entero | |
| `vehicle.yearSuggestedValue` | Sí | número | **Valor del vehículo: lo manda el cliente** |
| `vehicle.vehicleUseTypeCode` | Sí | 2 particular, 4 particular y/o comercial, 7 transporte general rutero | |
| `vehicle.vehicleTrackingEquipment` | Sí | booleano | Equipo de telemática |
| `vehicle.gncInformation` | No | `hasGNC`, `accesoryInsuredSum` | |
| `vehicle.assistance` | No | `assistance`: `sa_02`, `sa1_plus`, `sa2_plus`; `assistanceProvider`: `ibero` | |
| `vehicle.zeroKM`, `zeroKMPurchaseDate`, `hasAuxiliaryTires` | No | booleano, fecha, booleano | Sancor sí tiene 0 km |
| `coverModuleCodes[].offeringCode` | No | entero | Módulos pedidos (los de la sección 4) |
| `conditionCode` | No | 1 RI, 2 RNI, 3 exento, 4 consumidor final, 5 no declarado, 6 no alcanzado, 7 monotributo, 8 sujeto no categorizado | Condición ante el IVA |
| `respectClientIvaCondition` | No | booleano | |
| `coveredItemInsuredSum` | No | número | |
| `discountCustomizations[]` | No | `discountCode` 58, 90 o 173, y `percentage` | |
| `driversUnder25`, `anualKM`, `garageParking` | No | booleanos | Factores de tarifa |
| `relationQuotationCode` | No | entero | |

### 5.2 Respuesta 200

`vehicleQuotation.quotationCode`, `relationQuotationCode` y `plans[]`. Cada plan trae:

- `module` (`coverageCode`, `coverageName`, `coverageAbbreviatedName`, `message`, `observations`).
- `premium` (premio según la vigencia pedida) y `quotaPremiumMonthly` (premio mensual o por cuota).
- `premiumTotals.quotaAmount` y `premiumTotals.quotationPremium`.
- `quotes[]`, `taxBases[]`, `additionalsCalculation[]`, `vehicleInsuredSum`, `success` y `validationResults`.

Además: `paging` (`offset`, `limit`, `total`) y `messages[]` (`status`, `code`, `text`, `help`).

A diferencia de Mercantil, **la respuesta separa el premio de la vigencia y el mensual**, así que no queda la duda de si es mensual.

### 5.3 Errores (documentado, sin probar)

- Gateway: `{"httpCode","httpMessage","moreInformation"}` (se vio el 400 y el 500 medidos).
- Servicio: `{"messages":[{"status","code","text","help"}]}`, con códigos del estilo `GSS-400-002` («Error de esquema») y `GSS-401-001`.
- 422 es «parámetros inválidos» y 204 es «sin resultado».

## 6. Convención de nombres de vehículo entre Mercantil y Sancor

**Resumen:** ambas usan el **código InfoAuto como identificador**. Ninguna de las dos pide marca y modelo para cotizar. Es la única clave común.

| | Mercantil | Sancor |
|---|---|---|
| Identificador para cotizar | `vehiculo.infoauto` (entero), por ejemplo 170502 | `vehicle.vehicleCode` (**string**), «según InfoAuto» |
| Dónde se obtiene el código | Mercantil lo da: catálogo `/vehiculos/v1/marcas/...`, búsqueda de texto o `/vehiculos/v1/infoauto/{código}` | **No hay endpoint** en los productos que tenemos. Hay que obtenerlo de InfoAuto, y Sancor exige una suscripción vigente a InfoAuto |
| Nombre del vehículo en la API | Sí (`nombre`, por ejemplo `FIAT PALIO 1.4 5P FIRE ELX TOP II`) | **No hay**. Solo el código |
| Valor del vehículo | Lo calcula Mercantil (`vehiculo.valor` se ignora) | Lo manda el cliente (`yearSuggestedValue`, obligatorio) |
| Año | `vehiculo.anio` | `vehicle.vehicleYear` |
| Siniestros (otra API) | n/a | Usa `brand`, `model`, `manufacturingYear` y `vehicleTypeCode` como texto libre, no el código |

**Qué se pudo verificar y qué no:**

- Medido: Mercantil devuelve códigos InfoAuto enteros y de varias longitudes (170502 para un Palio, 180781 para una Raptor, 8810078 para una moto).
- **No verificado:** que Sancor acepte esos mismos números como `vehicleCode`. Podrían usar otra variante (por ejemplo con ceros a la izquierda o el código CODIA). **No hay forma de probarlo sin el token.**
- **Valor del vehículo, una oportunidad:** Mercantil expone el valor InfoAuto de cada vehículo por año (`GET /vehiculos/v1/{id}/valores`). Ese dato puede servir para completar `yearSuggestedValue` en Sancor. Hay que confirmar con Sancor si espera ese mismo valor o el que ingresa el PAS.

**Propuesta de modelo común (a decidir):**

```
VehiculoComun {
  infoauto: string        // clave canónica, la misma para Mercantil y Sancor
  anio: number
  nombre?: string         // solo de lectura, viene del catálogo de Mercantil
  valor?: number          // de /valores de Mercantil, para Sancor
}
```

El front elige el vehículo con el catálogo de Mercantil y le pasa el `infoauto` a cada aseguradora. Cada ACL lo convierte a su formato (entero o string).

## 7. Variables

Archivo creado: `~/Escritorio/sancor-pre.env`, permisos 600, fuera del repo.

| Variable | Estado | Origen |
|---|---|---|
| `SANCOR_API_BASE` | Hecha | Especificación (`external-pre-api…/apissa/pre-catalog`) |
| `SANCOR_CLIENT_ID` | Hecha | Clave de la aplicación `cotizacion-automotor` (32 caracteres) |
| `SANCOR_USERNAME` | **Falta** | Usuario de Sancor para el token (`username`). **No es el del portal** (medido: 403) |
| `SANCOR_PASSWORD` | **Falta** | Clave de ese usuario |
| `SANCOR_APP_CLIENT` | **Probable: `Ceibo`** | Valor de `app_client` del token. Con `Ceibo` el servicio llegó a validar el usuario (ver sección 3). Falta confirmarlo con Sancor |
| `SANCOR_PRODUCER_CODE` | **Falta** | `prodProducerCode` |
| `SANCOR_UPPER_PRODUCER_CODE` | **Falta** | `upperProducerCode` (organizador) |
| `SANCOR_STATISTIC_CODE` | Opcional | `statisticCode` |
| `SANCOR_PRODUCT_CODE` | **Falta** | `productCode` (la especificación ejemplifica 24) |
| Suscripción a InfoAuto | **Falta confirmar** | La exige Sancor para usar `vehicleCode` |

El «Secreto de API» de la aplicación no se puede leer en el portal (solo verificar). No se reseteó. No hace falta para las llamadas documentadas, que solo usan la clave.

**Reglas:** estas variables nunca van al repo, a un PR ni a un mensaje. Se cargan en la Edge Function con `supabase secrets` o con `--env-file` en local.

## 8. Mercantil frente a Sancor

| Tema | Mercantil | Sancor |
|---|---|---|
| Autenticación | Login con usuario y clave → JWT de 1 h, más clave de suscripción | Clave de aplicación + token Auth0 de 1 h con usuario, clave y `app_client` |
| Entorno de pruebas | `apidev.mercantilandina.com.ar` | `external-pre-api.gruposancorseguros.com` |
| Cuántas llamadas hasta cotizar | 4 (login, localidad, vehículo, cotizar) | 2 (token y cotizar), pero con más datos de entrada |
| Cliente | No pide datos del cliente | Pide tipo y número de documento y si es persona jurídica |
| Vigencia | No la informa ni la pide | La pide (`policyVigencyCode` y fecha de inicio) |
| Valor del vehículo | Lo calcula Mercantil | Lo manda el cliente |
| Coberturas | Planes fijos (A, B, B0, B1, B3, M, D2…) | Módulos que se piden (`coverModuleCodes`) |
| Prima | `desglose.total.premio`, sin aclarar período | `premium` (vigencia) y `quotaPremiumMonthly` (mensual) |
| Productor | Fijo (83645), esquema de comisión y bonificación | Productor, organizador y grupo estadístico |
| Rating | Localidad, GNC, rastreador, IVA, bonificación | Además 0 km, conductor menor de 25, km anuales, garage, asistencia y descuentos |
| Errores | 4 formas distintas | 2 formas (gateway y servicio) |
| Moto | `POST /moto` aparte | Producto «Motovehiculos» aparte (no analizado) |

## 9. Qué implica para el front y el hub

- **El formulario de cotizar tiene que pedir más datos** si se va a cotizar en Sancor: documento del cliente, vigencia y condición ante el IVA, entre otros. Hoy el formulario del vehículo no los pide.
- **Una sola clave de vehículo:** usar el InfoAuto de Mercantil como identificador común, y que cada ACL lo convierta.
- **El ACL de Sancor que ya está en el hub es un mock** (`prov_sancor_seguros.ts`): devuelve siempre «No disponible» y no está registrado (`aclsAutomotorPorDefecto` solo lista a Mercantil). Hay que reemplazarlo.
- **El hub necesita un ACL real de Sancor** (`prov_sancor.ts`) con su propio token en memoria (1 h) y manejo de 401. El orquestador ya soporta varios proveedores (ADR-005).
- **Comparación de primas:** Sancor devuelve prima por vigencia y mensual, así que hay que decidir qué se compara. Mercantil no aclara el período.
- **Tiempos y errores:** Sancor es de 2 formas de error; hay que mapearlas igual que se hizo para Mercantil.

## 10. Preguntas para Sancor

1. ¿Qué usuario y clave del repositorio de usuarios corresponden a HOM para el token? ¿Es `Ceibo` el `app_client` correcto?
2. ¿Cuáles son nuestros `prodProducerCode`, `upperProducerCode` y `statisticCode`, y el `productCode` de automotor?
3. ¿Qué formato exacto tiene `vehicleCode`? ¿Es el InfoAuto numérico o el CODIA? ¿Hay un endpoint de catálogo?
4. ¿Es obligatoria nuestra suscripción propia a InfoAuto? ¿Qué pasa si no se tiene?
5. ¿Qué espera `yearSuggestedValue`: el valor InfoAuto del año o el valor que declare el cliente?
6. ¿Qué significan las siglas de los módulos y cuáles corresponden a cada plan comercial?
7. ¿Qué parámetros obligatorios tiene `GET /localities`? La especificación no los lista.
8. ¿Por qué el generador de token devuelve 500 ante credenciales inválidas?
9. ¿Qué límites de llamadas hay por aplicación y cuándo se pasa a producción? ¿Cuál es el host de producción?
10. ¿Se puede reemplazar el «Secreto de API» o hay que resetearlo? ¿Se usa en alguna API?

## 11. Pendiente de probar cuando haya token

1. Obtener el token y renovarlo antes de la hora.
2. Cotizar un Palio 2007 (infoauto 170502) con los códigos de Mercantil para ver si Sancor los acepta.
3. Comparar con el mismo vehículo en Mercantil (precios, módulos, diferencias de valor).
4. Probar 10 a 20 vehículos distintos (autos, pickups, utilitarios, caros y baratos), con el catálogo de Mercantil como fuente de códigos.
5. Variar uso, GNC, 0 km, rastreo, localidad, edad del conductor y garage, y medir el efecto en la prima.
6. Medir tiempos y la tasa de errores transitorios.
7. Catalogar errores 204, 400, 401, 403, 415, 422, 500 y 504.
8. Revisar `GET /localities` y `GetAuthESB`.

## 12. Cómo reproducir

Las llamadas se repiten con `curl` y las variables de `~/Escritorio/sancor-pre.env`:

```
curl -s -H "gss_apiclient_id: $SANCOR_CLIENT_ID" "$SANCOR_API_BASE/modules/automotive"
```

Referencias: especificaciones OpenAPI descargadas del portal en el producto Automotores (ids de producto 1935, 1144 y 2026), `docs/integraciones/mercantil-andina-automotor-byclaude.md` y `docs/ADRs/ADR-005.md`.
