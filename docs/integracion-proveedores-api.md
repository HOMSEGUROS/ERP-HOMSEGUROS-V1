# Integración paulatina de APIs de aseguradoras

El hub `POST /cotizar` habla un solo contrato interno. Cada compañía asociada impone **su** protocolo y se aísla detrás de **su** ACL. El orquestador no conoce SOAP ni REST: solo `IProveedorACL`.

Compañías con API directa **hoy** (índice de CU, CU-18 RN_1): Mercantil Andina, Sancor Seguros, Zurich, La Segunda y Allianz. El conjunto **no está cerrado**: una compañía futura entra con el mismo checklist, sin reescribir el fan-out ni los tipos canónicos.

Consultá el [estado de las aseguradoras de Automotor](integraciones/estado-aseguradoras-automotor.md) para ver las pruebas realizadas, los bloqueos y los próximos pasos.

## Quick path

1. Recibir el contrato de la compañía (OpenAPI/Postman o WSDL/XSD) y el protocolo (REST/JSON o SOAP/XML).
2. Implementar un ACL nuevo en `supabase/functions/cotizar/acl/mappers/` que cumpla `IProveedorACL`.
3. Completar el resto del checklist de esta página (transporte, secretos, lookups, errores, tests, alta en el orquestador).
4. Sumar ese ACL a la lista del `Orquestador`. Timeout global 4 s, `Promise.allSettled`, Circuit Breaker **por** proveedor (ADR-002, ADR-003 diferido).

## Qué exige cada compañía (no solo protocolo y ACL)

| Pieza | Compartida o por compañía | Para qué |
| --- | --- | --- |
| Tipos canónicos (`SolicitudCotizacion`, `CotizacionCanonica`) e `IProveedorACL` | **Compartida** (`_shared/types.ts`) | Misma información capturada para todas. Códigos de ramo de la compañía (`AU`, `HO`, …) no entran acá. |
| Orquestador fan-out | **Compartida** | N proveedores en paralelo; respuesta parcial si uno falla. |
| **Protocolo y contrato** (REST+JSON u SOAP+XML; OpenAPI o WSDL) | **Por compañía** | Lo impone la aseguradora. |
| **ACL** (`IProveedorACL`) | **Por compañía**, sin código compartido entre mappers | Traduce canónico ↔ wire. |
| Transporte | REST: `HttpClient` compartido. SOAP: cliente **junto al ACL**, no en `_shared/` | Zurich es SOAP; Mercantil es REST. |
| Circuit Breaker | **Instancia por compañía** | Un proveedor caído no tumba al resto (esqueleto ADR-003). |
| Credenciales y URL | **Por compañía**, `Deno.env.get`, nunca en el repo | PIC/AEC, JWT, subscription keys, etc. |
| Código de productor | **Por compañía**, formato impuesto por esa aseguradora | El mismo PAS tiene un número distinto en cada compañía. No reutilizar el de Mercantil en Sancor ni el CUIT. Ver [Código de productor por compañía](#código-de-productor-por-compañía). |
| Lookups / catálogos | **Por compañía** | InfoAuto, CP, medios de pago, conceptos de premio, planes. |
| Errores de negocio | **Por compañía** → forma canónica | Incluye HTTP 200 con falla en el body (Zurich). Un ítem con `error`, `prima: 0`, `estimado: true`; no relanzar (ADR-015). |
| Alta en la lista del orquestador | **Por compañía**, cuando el ACL es real | Objetivo: ACLs reales, no mocks en el fan-out. |
| Tests de contrato | **Por compañía**, sin red | Skill `deno-contract-tests`. |
| Prueba de conectividad (sandbox/preprod) | **Por compañía** | Whitelist IP, credenciales, WSDL o colección. |

Sin esas piezas el ACL no es integrable: protocolo + clase vacía no alcanza.

## Orden de integración (paulatina)

ACLs **reales**, de a uno, mismo orquestador:

1. Mercantil Andina (ERP-241 / ERP-242)
2. Zurich (ERP-308 / ERP-309)
3. Sancor Seguros (ticket de ACL propio cuando haya contrato en mano)
4. Allianz (igual)
5. Cualquier aseguradora asociada **futura** que entregue API

**La Segunda:** listada en CU-18. ADR-016: aún no hay web services; se muestra en la app y **no** se agrega ACL que la llame hasta que existan. Eso no cierra el conjunto: cuando entreguen API, entra por el checklist y un ADR que reemplace ADR-016.

Mocks de walking skeleton (`estimado: true`, “No disponible”) no son el estado objetivo del orquestador (HISTORIAS.md Historia 2 y PA-10 “solo Mercantil” quedan sustituidos por esta política).

## Código de productor por compañía

Un productor de HOM **no tiene un único número**. Cada aseguradora le asigna el suyo y exige **su** formato. El usuario con el que se autentica la API tampoco es ese número.

| Compañía | Número de productor | Usuario de login / API |
| --- | --- | --- |
| Mercantil Andina | 5 dígitos (`productor.id`, env `MERCANTIL_PRODUCTOR_ID`) | `M` + esos 5 dígitos: `MXXXXX` (`MERCANTIL_USERNAME`) |
| Sancor Seguros | 6 dígitos (`intermediary.prodProducerCode`, env `SANCOR_PROD_PRODUCER_CODE`) | Usuario de intermediario Auth0 (`SANCOR_INTERMEDIARIO_USER`): otro valor. El organizador (`upperProducerCode`) es un código aparte de Sancor |

No padear el código de Mercantil para “convertirlo” en el de Sancor. No mandar el CUIT como `prodProducerCode`.

## Qué no se hace

- Inventar un puerto paralelo (`ICotizacionRepository` u otro). El contrato es `IProveedorACL.cotizar`.
- Meter XML/JSON de una compañía en `_shared/types.ts`.
- Compartir mappers entre ACLs.
- Reescribir el orquestador por cada alta.
- Tratar Allianz (u otra compañía con API del índice) como fuera de alcance.

## Next step

Lista operativa en Jira: ERP-242 y subtarea ERP-251. Zurich: ERP-308–320. Sancor y Allianz: mismo molde que ERP-308 cuando exista contrato.
