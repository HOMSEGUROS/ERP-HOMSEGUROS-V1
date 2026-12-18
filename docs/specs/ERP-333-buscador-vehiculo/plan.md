# Plan: Buscador de vehículo conectado al catálogo de Mercantil (ERP-333)

| | |
|---|---|
| **Spec** | [`spec.md`](spec.md) (borrador, todavía sin aprobar) |
| **US** | ERP-333 (Tarea) · https://garridomateosys.atlassian.net/browse/ERP-333 |
| **Estado** | Borrador |
| **Autor** | Yaco con IA |
| **Revisor** | Pendiente |

## TL;DR

- Diez rebanadas. Las cinco primeras tocan `supabase/functions/**` (nivel 3, `revisión-previa`, revisión de otra persona porque el criterio de cierre la pide). Las cinco últimas son front, nivel 2.
- Orden: primero mover lo compartido sin cambiar comportamiento (R1, R2), después la función `vehiculos` (R3, R4), el hub (R5), la librería del front (R6, R7), la pantalla (R8, R9) y el E2E (R10).
- **Este plan se escribió con la spec en Borrador y con PA-1 a PA-7 abiertas.** Va en el mismo PR que la spec por decisión de Yaco, apartándose de la guía (que los separa cuando la spec toca arquitectura). No se ejecuta nada hasta que la spec esté `Aprobada`.
- **Figma.** Los frames del buscador no existían. Un subagente los dibuja; el plan los enlaza recién con la conformidad de Yaco (sección 4, T-10). Sin esa conformidad no se implementa R8 ni R9.
- R3 y R4 agregan una función nueva: por el ADR-005 hay que actualizar el ADR en R3.
- R8 cambia CU-17 y los criterios de ERP-101 (PA-3). Los cambios en Jira se hacen solo con la confirmación de Yaco.
- R10 y cualquier prueba contra apidev registran cotizaciones reales de prueba en Mercantil: necesitan autorización expresa de Yaco y la ruta de la credencial.
- Riesgos principales: las Server Actions encolan consultas al escribir (SUP-6), el valor tarda hasta 13 s (SUP-2) y no se conoce el límite de llamadas de Mercantil (PA-7).

## 1. Resumen del enfoque

Se construye de abajo hacia arriba y cada paso se puede mergear solo. Primero se mueve el autenticador y el cliente de Mercantil a `_shared/` sin cambiar comportamiento, con los tests de `cotizar` como red (CA-14). Sobre esa base va la función `vehiculos`, y recién después el front: librería con mocks, modelo del vehículo y, al final, la pantalla con los frames aprobados. El E2E real cierra el ticket.

## 2. Antes de empezar

- [ ] Spec en estado `Aprobada`, sin supuestos ni preguntas abiertas (hoy: SUP-1 a SUP-6 y PA-1 a PA-7).
- [ ] Yaco clasificó o confirmó el nivel de los paths nuevos: `supabase/functions/vehiculos/**` y `supabase/functions/_shared/**` caen en `supabase/functions/**` (a confirmar en `docs/RISK.md`). El front reutiliza `front/src/lib/cotizar/**` y `front/src/components/cotizar/**` (nivel 2), así que no hay carpetas nuevas que clasificar.
- [ ] PR #81 (análisis de la API de Mercantil) mergeado, o la spec deja de enlazarlo. Hoy el documento solo existe en la rama `erp-330-doc-api-mercantil`.
- [ ] Para R8 y R9: frames aprobados por Yaco y enlazados en la sección 4 (T-10).
- [ ] Para R10: autorización de Yaco para apidev de Mercantil y la ruta de la credencial (`MERCANTIL_*`, fuera del repo).
- [ ] Una rama y un worktree por rebanada, desde `origin/main`: nombres en la sección 3.

## 3. Rebanadas (PRs)

> Cada rebanada es un PR, un slice vertical verificable y mergeable por sí solo, con su verificación. Una rama y un worktree por rebanada, desde `origin/main`.

| # | Rama | Tareas | Verificación | Depende de | Crítica (ítem) |
|---|---|---|---|---|---|
| 1 | `erp-333-shared-auth` | T-1 | `deno test` de `cotizar` sin cambios en los tests; `deno check` | spec aprobada | sí (2, seguridad) |
| 2 | `erp-333-shared-mercantil` | T-2 | tests del ACL de Mercantil sin modificar; `deno test` | spec aprobada | sí (3) |
| 3 | `erp-333-vehiculos-buscar` | T-3, T-4 | `deno test` de `vehiculos`; ADR-005 actualizado | R1, R2 | sí (3, contrato; 2, autenticación) |
| 4 | `erp-333-vehiculos-catalogo` | T-5, T-6 | `deno test` de `vehiculos` | R3 | sí (3) |
| 5 | `erp-333-hub-infoauto` | T-7 | `deno test` de `cotizar`; test nuevo del handler | R2 y la respuesta a PA-1 | sí (3, contrato) |
| 6 | `erp-333-front-catalogo` | T-8 | `npm run test`, `tsc`, `lint` en `front/` | R3, R4 (contrato) | no |
| 7 | `erp-333-front-vehiculo` | T-9 | `npm run test`, `tsc`, `lint`, `build` | R5, R6 | no |
| 8 | `erp-333-buscador-ui` | T-11 | tests de componente, `build`, revisión contra los frames | R7, T-10 (Figma) | no (cambia comportamiento visible) |
| 9 | `erp-333-cascada-ui` | T-12 | tests de componente, `build`, revisión contra los frames | R8 | no |
| 10 | `erp-333-buscador-e2e` | T-13 | `npm run e2e -- buscador-vehiculo.spec.ts`, contra hub local y apidev | R9 | no (flujo crítico: datos de cotización) |

R1 y R2 son independientes y pueden ir en paralelo (archivos distintos). R5 puede ir en paralelo con R3 y R4. Lo demás es secuencial.

## 4. Tareas

> Orden = orden de ejecución. Marcar `[x]` al terminar cada una.

### Fase 1 – Base compartida (sin cambio de comportamiento)

- [ ] **T-1 – Mover el autenticador del PAS a `_shared/`**
  - **Qué:** mover `cotizar/auth.ts` y `cotizar/auth.test.ts` a `_shared/`, y actualizar los imports de `handler.ts`, `index.ts`, `e2e_auth_local.ts` y sus tests. Sin cambios de lógica.
  - **Archivos:** `supabase/functions/_shared/auth.ts` y `auth.test.ts` (movidos), `supabase/functions/cotizar/{handler,index,handler.test,e2e_auth_local}.ts` (imports)
  - **Depende de:** —
  - **Cubre:** CA-14
  - **Verificación:** `deno test supabase/functions/cotizar supabase/functions/_shared` pasa y `git diff -M --stat` muestra el movimiento como renombre.

- [ ] **T-2 – Extraer el cliente de Mercantil del ACL**
  - **Qué:** llevar a `_shared/mercantil.ts` el login, el token en memoria con su vencimiento, el reintento del 504 y el GET autenticado que hoy están dentro de `prov_mercantil_andina.ts`. El ACL pasa a usarlo. Mismo comportamiento y mismos tiempos.
  - **Archivos:** `supabase/functions/_shared/mercantil.ts` (nuevo) y su test, `supabase/functions/cotizar/acl/mappers/prov_mercantil_andina.ts` (modificar)
  - **Depende de:** —
  - **Cubre:** CA-14
  - **Verificación:** `prov_mercantil_andina_test.ts` pasa **sin modificarse**; test nuevo del cliente (token reutilizado, renovado al vencer, 504 reintentado una vez).

### Fase 2 – Función `vehiculos` y hub

- [ ] **T-3 – Esqueleto de `vehiculos` y normalización del texto**
  - **Qué:** `index.ts` (solo `GET`, 405 con `Allow`), handler con autenticación (401/403/503), envelope de error del ADR-005 y la normalización del texto (tildes, guiones, puntos, espacios, 30 caracteres, mínimo 2 letras) como función pura.
  - **Archivos:** `supabase/functions/vehiculos/{index,handler,normalizar}.ts` y sus tests
  - **Depende de:** T-1
  - **Cubre:** CA-2, CA-3, CA-4, CA-13
  - **Verificación:** `deno test supabase/functions/vehiculos`; tabla de casos de normalización (con «Citroën C3», «Mercedes-Benz», «Honda CR-V», un texto de 40 caracteres).

- [ ] **T-4 – `GET /vehiculos/buscar` y ADR-005**
  - **Qué:** buscar en `/vehiculos/v1/?q=&anio=&limit=20&tipo=AUTO` con el cliente compartido, circuit breaker propio y tiempos de SUP-2. Devuelve `{resultados:[{infoauto,nombre}], total}`. Agregar `vehiculos/` y su contrato a ADR-005.
  - **Archivos:** `supabase/functions/vehiculos/{servicio,handler}.ts`, tests, `docs/ADRs/ADR-005.md`
  - **Depende de:** T-2, T-3
  - **Cubre:** CA-1, CA-8, CA-13
  - **Verificación:** `deno test` con Mercantil simulado: 200 con resultados, 200 vacío, 400 por `anio` faltante o `q` largo, 502, 504, circuito abierto.

- [ ] **T-5 – Catálogo: marcas, modelos y versiones**
  - **Qué:** `GET /vehiculos/marcas` (filtra el separador, guarda 1 hora en memoria, SUP-5), `/modelos?marca=&anio=` y `/versiones?marca=&anio=&modelo=`.
  - **Archivos:** `supabase/functions/vehiculos/{servicio,handler}.ts` y tests
  - **Depende de:** T-4
  - **Cubre:** CA-7, CA-8
  - **Verificación:** `deno test`; marca inexistente da 400 y no se cuelga.

- [ ] **T-6 – `GET /vehiculos/valor`**
  - **Qué:** pasar de `infoauto` a `id` (`/vehiculos/v1/infoauto/{infoauto}`, tomando el primero) y pedir `/valores`, devolviendo el valor del año o `null`.
  - **Archivos:** `supabase/functions/vehiculos/{servicio,handler}.ts` y tests
  - **Depende de:** T-4
  - **Cubre:** CA-9
  - **Verificación:** `deno test` con varios registros para un mismo `infoauto`, año sin valor, y tiempo de 15 s.

- [ ] **T-7 – Hub: `marca` y `modelo` opcionales con `infoauto`**
  - **Qué:** según la respuesta a PA-1. El handler acepta `vehiculo` sin `marca` ni `modelo` si trae `infoauto`; sin `infoauto` sigue exigiéndolos. Se actualiza el contrato en ADR-005 y en `SolicitudCotizacion`.
  - **Archivos:** `supabase/functions/cotizar/handler.ts`, `handler.test.ts`, `supabase/functions/_shared/types.ts`, `docs/ADRs/ADR-005.md`
  - **Depende de:** PA-1 resuelta
  - **Cubre:** CA-12
  - **Verificación:** `deno test`; casos nuevos con `infoauto` sin marca ni modelo (200) y sin `infoauto` ni marca (400).

### Fase 3 – Librería del front

- [ ] **T-8 – Interfaz `CatalogoVehiculos`, normalización y Server Actions**
  - **Qué:** la interfaz con su resultado sin excepciones, la implementación HTTP hacia `vehiculos` con el token del PAS, la normalización del texto (misma tabla de casos que T-3) y las Server Actions que revalidan la entrada. Exportar desde `lib/cotizar/index.ts`.
  - **Archivos:** `front/src/lib/cotizar/{catalogo,catalogo.http,catalogo.acciones,normalizar}.ts` y sus tests, `front/src/lib/cotizar/index.ts`
  - **Depende de:** T-4 a T-6 (contrato)
  - **Cubre:** CA-2, CA-3, CA-4, CA-8, CA-15
  - **Verificación:** `npm run test` (con `fetch` simulado: ok, timeout, sin conexión, error), `tsc` y `lint`; búsqueda `rg "@supabase" front/src` no muestra nada nuevo fuera de `lib/`.

- [ ] **T-9 – Vehículo con `infoauto` y suma opcional**
  - **Qué:** `VehiculoCotizacion` y `ValoresFormularioVehiculo` pasan a llevar `infoauto` y el nombre; `marca` y `modelo` según PA-1; la suma deja de validarse. `vehiculo-entrada.ts` y `armarSolicitudHub` mandan `infoauto`. Los tests se actualizan **avisando**: cambian porque cambian los criterios de la spec (PA-3).
  - **Archivos:** `front/src/lib/cotizar/{vehiculo,vehiculo-entrada,solicitud-hub,hub}.ts` y sus tests
  - **Depende de:** T-7, T-8
  - **Cubre:** CA-10, CA-12
  - **Verificación:** `npm run test`, `tsc`, `lint`, `build`. La lista de tests existentes modificados va en el PR.

### Fase 4 – Interfaz

- [x] **T-10 – Confirmar los frames de Figma**
  - **Qué:** antes de R8 y R9, confirmar con Figma que los frames existentes cubren las 14 pantallas de abajo, en wireframe y alta fidelidad, mobile y escritorio, con sus textos. Lo que falte se dibuja o se aprueba como excepción por Yaco. Enlazar los IDs aprobados en esta tabla.
  - **Archivos:** este plan (tabla de abajo)
  - **Depende de:** conformidad de Yaco
  - **Cubre:** CA-18
  - **Verificación:** `get_metadata` de cada ID; Yaco responde que está conforme.

  Frames del buscador. Archivo `dqM3vmFc3i8F3FyKIqiXvD`, base `https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=` (con `-` en lugar de `:`). Orden: WF mobile / WF escritorio / AF mobile / AF escritorio. Vecinos de referencia: «Datos decodificados» `171:205` / `172:244` / `174:1683` / `175:2028`. *(ERP-334, 2026-12-18: el vecino «Datos decodificados» y los 56 frames del buscador con «Cambiar patente» se borraron de Figma el 2026-12-17. Los reemplazan los 56 de ERP-334, en las secciones `269:2` y `270:3871`, con la patente editable y el orden de campos nuevo.)*

  | # | Pantalla | Frames | Tarea |
  |---|---|---|---|
  | 1 | Sin año | `234:3` / `234:1299` / `231:2420` / `233:3349` | T-11 |
  | 2 | Listo para escribir | `234:87` / `234:1396` / `231:2532` / `233:3465` | T-11 |
  | 3 | Buscando | `234:171` / `234:1493` / `231:2644` / `233:3581` | T-11 |
  | 4 | Con resultados | `234:260` / `234:1595` / `231:2761` / `233:3702` | T-11 |
  | 5 | Sin resultados | `234:357` / `234:1705` / `231:2886` / `233:3831` | T-11 |
  | 6 | Error de búsqueda | `234:444` / `234:1805` / `231:3001` / `233:3950` | T-11 |
  | 7 | Cascada, marca | `234:532` / `234:1906` / `231:3117` / `233:4070` | T-12 |
  | 8 | Cascada, modelo | `234:650` / `234:2037` / `231:3265` / `233:4222` | T-12 |
  | 9 | Cascada, versión | `234:758` / `234:2158` / `231:3403` / `233:4364` | T-12 |
  | 10 | Cascada, sin modelos para ese año | `234:864` / `234:2277` / `231:3539` / `233:4504` | T-12 |
  | 11 | Versión elegida, valor cargando | `234:960` / `234:2386` / `231:3665` / `233:4634` | T-12 |
  | 12 | Versión elegida, con valor | `234:1044` / `234:2483` / `231:3776` / `233:4749` | T-12 |
  | 13 | Versión elegida, valor no disponible | `234:1128` / `234:2580` / `231:3887` / `233:4864` | T-12 |
  | 14 | Errores de validación | `234:1212` / `234:2677` / `231:3998` / `233:4979` | T-11 |

  **Estados sin frame hoy:** Ninguno (14/14 confirmados por Yaco el 2026-12-14).

- [x] **T-11 – Buscador de texto en el formulario**
  - **Qué:** componente `BuscadorVehiculo` (año primero, campo con espera de 300 ms, descarte de respuestas viejas, lista, estados vacío, cargando, sin resultados y error) y su integración en `formulario-vehiculo.tsx` y `cargar-vehiculo.tsx`. Precarga del año y del texto desde la patente (SUP-3). Medir si las Server Actions encolan (SUP-6, PA-4). Actualizar CU-17 y la spec de ERP-101 en el mismo PR (PA-3).
  - **Archivos:** `front/src/components/cotizar/{buscador-vehiculo,formulario-vehiculo,cargar-vehiculo}.tsx` y sus tests, `docs/casos-de-uso/PAS/multicotizador/masivo/automotor/CU-17-AUT-Multicotizador_Cargar_Riesgo.md`, `docs/specs/ERP-101-cargar-riesgo-automotor/spec.md`
  - **Depende de:** T-9, T-10
  - **Cubre:** CA-1, CA-5, CA-6, CA-8, CA-10, CA-11, CA-18
  - **Verificación:** `npm run test` con relojes simulados (espera y descarte), `build`, y revisión pantalla por pantalla contra los frames aprobados.

- [x] **T-12 – Cascada y valor de referencia**
  - **Qué:** cascada marca, modelo y versión como respaldo del buscador; campo «Suma asegurada (referencia)» de solo lectura con sus tres estados; «0 km» según la respuesta a PA-2.
  - **Archivos:** `front/src/components/cotizar/{buscador-vehiculo,cascada-vehiculo,formulario-vehiculo}.tsx` y sus tests
  - **Depende de:** T-11
  - **Cubre:** CA-7, CA-9, CA-11, CA-18
  - **Verificación:** `npm run test`, `build`, y revisión contra los frames aprobados.

### Fase 5 – Cierre

- [ ] **T-13 – E2E del flujo de cotización con buscador**
  - **Qué:** Playwright: escribir «palio 1.4», elegir año y versión y cotizar contra el hub local y contra apidev; un vehículo de nombre largo y uno con tilde. Se guardan video y trace en la rama `evidencia` (`docs/politica-evidencia.md`). Solo datos de prueba.
  - **Archivos:** `front/e2e/buscador-vehiculo.spec.ts`
  - **Depende de:** T-12 y la autorización de Yaco para apidev
  - **Cubre:** CA-16, CA-17
  - **Verificación:** `npm run e2e -- buscador-vehiculo.spec.ts` en escritorio y mobile, con el comando, el video y el trace enlazados en el PR.

## 5. Trazabilidad con la spec

| Criterio de la spec | Tareas |
|---|---|
| CA-1 | T-4, T-11 |
| CA-2 | T-3, T-8 |
| CA-3 | T-3, T-8 |
| CA-4 | T-3, T-8 |
| CA-5 | T-11 |
| CA-6 | T-11 |
| CA-7 | T-5, T-12 |
| CA-8 | T-4, T-5, T-8, T-11 |
| CA-9 | T-6, T-12 |
| CA-10 | T-9, T-11 |
| CA-11 | T-11, T-12 |
| CA-12 | T-7, T-9 |
| CA-13 | T-3, T-4 |
| CA-14 | T-1, T-2 |
| CA-15 | T-8 |
| CA-16 | T-13 |
| CA-17 | T-13 |
| CA-18 | T-10, T-11, T-12 |

## 6. Riesgos y puntos de atención

| Riesgo | Mitigación / cómo detectarlo |
|---|---|
| Mover el cliente de Mercantil rompe la cotización | Los tests del ACL y de `cotizar` no se tocan en R1 y R2; si hay que tocarlos, se frena y se avisa |
| Las Server Actions encolan y escribir se siente lento (SUP-6) | Descartar respuestas viejas; medir en T-11; si molesta, decidir PA-4 |
| El valor tarda hasta 13 s (`/infoauto/{x}` es el paso lento) | Se pide aparte y no bloquea; estado «Cargando» y «No disponible» |
| Límite de llamadas de Mercantil desconocido, con una consulta por pausa al escribir | Espera de 300 ms, mínimo 2 letras, memoria de marcas; PA-7 a Mercantil |
| Cada cotización de prueba queda registrada en Mercantil | El E2E real corre pocas veces y con autorización expresa |
| Cambia el contrato del hub (T-7) | Es opcional, no rompe a quien manda marca y modelo; test en ambos sentidos |
| Se solapa con ERP-328 (año, modelo y vehículo contra la patente) y ERP-316 (tablas de mapeo InfoAuto) | Fuera de alcance de la spec; revisar al empezar R8 que no se pisen |
| El nombre del vehículo no se puede separar en marca y modelo | PA-1; no se infiere con heurísticas |

## 7. Validación final

- [ ] `deno test` y `deno check` de `supabase/functions` sin errores
- [ ] `npm run lint`, `tsc`, `npm run test` y `npm run build` sin errores (en `front/`)
- [ ] Todos los criterios de aceptación de la spec recorridos y marcados
- [ ] Spec, CU-17 y ADR-005 actualizados si el diseño cambió
- [ ] Criterios de ERP-101 actualizados en Jira, solo con la confirmación de Yaco
- [ ] Cada PR abierto, con su nivel de riesgo, «Qué NO se verificó» y revisado por otra persona en las rebanadas 1 a 5
- [ ] Tras el merge de cada rebanada: worktree y rama eliminados (con confirmación)

## 8. Bitácora de ejecución

| Fecha | Tarea | Nota |
|---|---|---|
| 2026-12-12 | — | Plan escrito junto con la spec en un solo PR, por decisión de Yaco (la guía los separa cuando toca arquitectura) |
| 2026-12-14 | T-10 | Yaco confirmó los 56 frames de Figma (14 pantallas en WFm/WFe/AFm/AFe), PA-2 y PA-3 (actualización de CU-17 y spec de ERP-101) |
| 2026-12-16 | T-12, T-13 | Por decisión de Yaco, R9 (`CascadaVehiculo` y valor de referencia) y la spec de Playwright de R10 (`front/e2e/buscador-vehiculo.spec.ts`) se implementaron en un mismo PR. La ejecución real con `E2E_MERCANTIL_REAL=1` contra apidev queda pendiente de credenciales y autorización expresa |
