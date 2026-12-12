# Plan: Conectar el formulario del vehículo de Automotor con POST /cotizar (ERP-330)

| | |
|---|---|
| **Spec** | No se redacta. Yaco lo decidió el 2026-12-09 («solo el plan, no hace falta spec»). Las decisiones de diseño van en la sección 1 (D-n) y lo que falta decidir en la sección 2 (PA-n). Si una PA cambia el contrato del hub, se anota en la spec de ERP-241 (ver rebanada 1). |
| **Issue** | [ERP-330](https://garridomateosys.atlassian.net/browse/ERP-330), Tarea. Origen ERP-329 (PR #66), relacionada con ERP-327, ERP-300 y ERP-104 |
| **Estado** | En revisión |
| **Autor** | Yaco con IA |
| **Revisor** | Pendiente |

## TL;DR

- Seis rebanadas. La 1 toca el hub (nivel 3), la 3 toca `lib/auth` (nivel 3, con aprobación de otra persona). Las otras cuatro son front de nivel 2.
- «Calcular cotización» sigue sin consultar a nadie (CU-17 RN-7). La consulta la dispara la pantalla de resultado, que reemplaza a la provisoria `/cotizar/proximo-paso` (D-2).
- La llamada sale desde el servidor de Next, no desde el navegador. El hub rechaza `OPTIONS` con 405, así que un fetch del navegador fallaría en el preflight (D-1, medido en `supabase/functions/cotizar/index.ts`).
- **Hueco de contrato.** El hub exige `conductor.dni`, `conductor.fechaNacimiento` y `coberturaDeseada`. El formulario no tiene fecha de nacimiento ni cobertura, y el ACL de Mercantil no lee ninguno de los tres. Recomiendo volverlos opcionales en automotor (PA-1).
- **Figma.** No existían frames de resultado (revisado el 2026-12-09). Se dibujaron 28 frames provisorios, ya aprobados por Yaco, en la página de temporales `204:2266` (sección 2.1).
- **Cada llamada registra una cotización real en Mercantil** (`guardar: true`, ver `e2e_mercantil.ts`). El E2E real corre pocas veces y necesita tu autorización expresa para tocar apidev.
- Sin ERP-300 el hub no valida el JWT. Esto queda solo para local, como pide el issue.
- Respondidas PA-1 a PA-3. Queda la ruta de la credencial de PA-4. El orden manda: primero Figma, consulta de conformidad a Yaco y recién después se implementa.

## 1. Resumen del enfoque y decisiones

Primero el hub (para que acepte lo que el front puede mandar), después la librería del front con tests, después la pantalla. La exposición al PAS es un solo paso al final.

| ID | Decisión (propuesta) | Descartada y por qué |
|---|---|---|
| D-1 | La llamada al hub sale de una Server Action. La implementación de la interfaz usa `fetch` contra `${NEXT_PUBLIC_SUPABASE_URL}/functions/v1/cotizar`. No se agrega variable de entorno. | Fetch desde el navegador, porque el preflight da 405 y habría que tocar CORS. Variable nueva `HUB_URL`, porque `.env.local.example` es nivel 3 con aprobación y la URL ya se deduce de la existente. |
| D-2 | La consulta la dispara la pantalla de resultado al montarse, con una guarda contra doble disparo. El formulario no cambia de comportamiento. | Disparar desde el botón, porque rompería CU-17 RN-7 y el CA-10 de ERP-101. El doble disparo importa porque cada llamada crea una cotización en Mercantil. |
| D-3 | Interfaz `HubCotizaciones.cotizar(solicitud)` en `front/src/lib/cotizar/hub.ts`. Devuelve una unión etiquetada, no lanza (`ok`, `timeout`, `error_hub`, `sin_conexion`). Punto único de entrada en `lib/cotizar/index.ts`, igual que `clientesRepo`. | Importar el SDK de Supabase en la pantalla (lo prohíbe `CLAUDE.md`). |
| D-4 | `armarSolicitudHub(cliente, vehiculo)` es una función pura y probada. La Server Action vuelve a validar el vehículo con `validarVehiculo` antes de reenviar, porque los argumentos de una Server Action llegan del cliente. | Confiar en lo que manda el navegador. |
| D-5 | Timeout del cliente 30 s. El hub corta Mercantil a los 25 s (`TIEMPO_ESPERA_MERCANTIL_MS`) y la cotización tarda 11 a 15 s medidos. Así el degradado del hub llega antes que el corte del front. | Usar los 4 s globales del orquestador, porque Mercantil no entra. |
| D-6 | El resultado vive en el estado de sesión (`EstadoCotizacion`) y se descarta al cambiar ramo, cliente o vehículo. | Persistirlo, porque CU-12 está diferido. |
| D-7 | La pantalla de resultado es provisoria. La reemplaza «Comparar primas» (ERP-104), y sus frames viven en una página de temporales. Se descartan la pantalla, sus tests y los frames. Sobreviven el estado «Calculando…» del formulario, `HubCotizaciones`, la solicitud, la Server Action y el token. Relación con ERP-104. Esta Tarea entrega el cliente real del hub y una pantalla mínima. ERP-104 (spec en borrador en la rama `erp-104-spec-comparar`) define `ComparadorCotizaciones` por compañía y declara esta Tarea como su conexión real (su PA-1). `HubCotizaciones` es la costura: ERP-104 la envuelve en un adaptador. | Esperar a ERP-104, porque el cierre de este issue pide una cotización real de punta a punta. |

## 2. Preguntas y respuestas

Respondidas por Yaco el 2026-12-09.

- [x] **PA-1. `conductor` y `coberturaDeseada`.** Se vuelven opcionales en automotor (opción A). Antes de implementar, Figma (sección 2.1) y la consulta de conformidad a Yaco.
- [x] **PA-2. Autenticación.** Bearer con el access token del PAS (opción A, rebanada 3). La validación del JWT en el hub ya está definida en **ERP-300**, que se asignó a Yaco el 2026-12-09 (antes Mateo Garrido). Su estado lo maneja el agente: pasa a Finalizado solo cuando su criterio de cierre esté verificado. ERP-300 va en su propio PR (rama `erp-300-validar-jwt-cotizar`, nivel 3), después de la rebanada 3, porque su criterio de cierre pide probar un `200` con token válido de un PAS. El gateway que exige Bearer sigue siendo inferido hasta T-1.
- [x] **PA-3. Alcance de la pantalla.** Pantalla mínima de resultado hasta tener «Comparar primas» (ERP-104).
- [~] **PA-4. Mercantil apidev.** Autorizado el destino (apidev de Mercantil) y la operación (cotizar, que registra cotizaciones de prueba). **Falta indicar de dónde sale la credencial** (archivo `MERCANTIL_*` fuera del repo). Hasta que se indique, el agente no toca apidev y todo corre contra un hub falso.

### 2.1 Figma por tarea de front

Archivo `dqM3vmFc3i8F3FyKIqiXvD`, base `https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=` (con `-` en lugar de `:` en el ID). Se implementa la alta fidelidad. **Conformidad de Yaco el 2026-12-09** sobre los frames.

Los frames de resultado son **provisorios**. Viven en la página `204:2266` «Temporales (reemplaza ERP-104)», fuera de las páginas de diseño `17:2` y `1:5`, y se descartan cuando «Comparar primas» (ERP-104) los reemplace. Secciones: WF mobile `201:2`, WF escritorio `202:2`, AF mobile `199:1947`, AF escritorio `200:2209`.

Orden de columnas: WF mobile / WF escritorio / AF mobile / AF escritorio.

| Estado | Frames | Tarea |
|---|---|---|
| Cargá el vehículo, «Calculando…» (enviando) | 201:3 / 202:3 / 199:1948 / 200:2210 | T-10. Sobrevive a ERP-104 |
| Resultado, cargando | 201:72 / 202:85 / 199:2079 / 200:2345 | T-10 |
| Resultado, con planes | 201:133 / 202:159 / 199:2135 / 200:2434 | T-10 |
| Resultado, error de la compañía | 201:218 / 202:255 / 199:2215 / 200:2544 | T-10 |
| Resultado, respuesta parcial | 201:279 / 202:335 / 199:2271 / 200:2639 | T-10 |
| Resultado, ninguna compañía respondió | 201:356 / 202:429 / 199:2343 / 200:2748 | T-10 |
| Resultado, sin conexión o tiempo agotado | 201:416 / 202:502 / 199:2398 / 200:2836 | T-10 |
| Datos con errores de validación (existente) | 171:415 / 172:480 / 174:1917 / 175:2270 | sin cambios |
| Próximo paso, provisoria (existente, se retira) | 171:525 / 172:603 / 174:2034 / 175:2391 | T-11 |

Decisiones de los frames sin base previa, a tener en cuenta al implementar. Las dejó el subagente y quedan como propuesta aceptada por el OK general, salvo las dos marcadas.
- «Calculando…» deshabilita todos los campos, no solo el botón. «Volver» queda habilitado.
- Cargando dice «Puede tardar hasta 30 segundos» (coincide con D-5) y muestra un renglón por compañía.
- Mobile agrupa los planes en una tarjeta por compañía. Escritorio usa una tabla con Compañía, Cobertura, Prima, Vigencia desde y Vigencia hasta.
- «Reintentar» repite toda la consulta. Eso crea otra cotización en Mercantil.
- Timeout y sin conexión comparten un frame y un texto.
- **Sin confirmar:** el destino de «Volver» en el resultado. Los frames dicen «Cargá el vehículo, a confirmar si conserva los datos», y en ERP-101 ese «Volver» descarta el vehículo (RN-9). Se decide en la rebanada 5.
- **Sin confirmar:** los datos de ejemplo (coberturas, primas, vigencia de 6 meses) son inventados. El frame no aclara si la prima es mensual o del período. Se confirma con el dato real del hub en T-12.

## 3. Antes de empezar

- [x] PA-1 a PA-3 respondidas. PA-4 espera la ruta de la credencial.
- [x] Frames de Figma dibujados y aprobados por Yaco (2026-12-09). Ver 2.1.
- [ ] Tareas de Jira acordadas con tu confirmación (sección 8). Nada se crea sin ella.
- [ ] T-1, el spike de la sección 4. Cierra lo inferido en PA-2 y mide el tiempo real.
- [ ] Leer la guía de Next en `front/node_modules/next/dist/docs/01-app/02-guides/` (`server-actions.md`, `forms.md`, `data-security.md`) antes de las rebanadas 4 y 5.
- [ ] Una rama y un worktree por rebanada, desde `origin/main`.

## 4. Rebanadas (PR)

Los tamaños son estimaciones mías (inferido), no medidas. Cada una queda bajo ~400 líneas.

| # | Rama | Tareas | Verificación | Depende de | Nivel |
|---|---|---|---|---|---|
| 1 | `erp-330-hub-solicitud-minima` | T-2, T-3 | `deno test` del hub, test de handler | conformidad de Figma | 3 (`supabase/functions/**`, contrato público). `revisión-previa` |
| 2 | `erp-330-hub-cliente` | T-4, T-5, T-6 | `npm test`, lint, typecheck | 1 | 2 (`lib/cotizar/**`) |
| 3 | `erp-330-token-sesion` | T-7 | `npm test`, mutation (`npm run mutation`), CodeQL | conformidad de Figma | 3 (`lib/auth/**`). `revisión-previa`, aprobación de otra persona |
| 4 | `erp-330-cotizar-accion` | T-8 | `npm test`, lint, typecheck, build | 2 y 3 | 2 (`app/**`). Incluye acción de servidor que reenvía datos de cliente |
| 5 | `erp-330-resultado-pantalla` | T-9, T-10, T-11 | `npm test`, build, E2E con hub falso | 4 y Figma aprobado | 2. Flujo crítico: E2E obligatorio. Espera tu revisión (cambia lo que ve el PAS) |
| 6 | `erp-330-e2e-real` | T-12 | `E2E_MERCANTIL_REAL=1 npm run e2e -- cotizar-hub.spec.ts` contra hub local y apidev | 5 y PA-4 | 3 (`supabase/functions/cotizar/index.ts`) y 2 (`front/e2e/**`) |

Por pedido de Yaco, ninguna rebanada arranca antes de la conformidad sobre los frames, aunque las 1 a 4 no dependan de ellos. Después, las 1 y 2 pueden ir en paralelo (archivos distintos) y la 3 también. ERP-300 va aparte, después de la 3. La 4 espera a la 2 y a la 3, y la 5 a la 4 y a Figma.

## 5. Tareas

### Fase 0, spike

- [ ] **T-1. Medir el hub local de punta a punta.**
  - **Qué:** levantar `supabase functions serve cotizar` y comprobar tres cosas, con un comando guardado en el PR de la rebanada 1. Que el gateway acepta un Bearer válido y rechaza sin él. Que `OPTIONS` devuelve 405. Cuánto tarda Mercantil. Sin credenciales de Mercantil solo se prueban las dos primeras contra el hub con proveedor falso.
  - **Depende de:** PA-4 para la tercera.
  - **Cubre:** decisiones D-1, D-5, PA-2.
  - **Verificación:** salida de los `curl` pegada en la bitácora.

### Fase 1, hub (rebanada 1)

- [ ] **T-2. Volver opcionales `conductor` y `coberturaDeseada` en automotor.**
  - **Qué:** ajustar `SolicitudCotizacion`, el validador de `handler.ts` y `stub.ts`. Un test rojo primero (automotor sin esos campos hoy da 400), después verde. Anotar el desvío en la spec de ERP-241 y en ADR-007, en el mismo PR.
  - **Archivos:** `supabase/functions/_shared/types.ts`, `supabase/functions/cotizar/handler.ts`, `handler.test.ts`, `acl/mappers/stub.ts`, `docs/specs/ERP-241-acl-mercantil-andina/spec.md`, `docs/ADRs/ADR-007.md`.
  - **Verificación:** `deno test supabase/functions` pasa. Los tests existentes de hogar y de otros ramos no cambian.
- [ ] **T-3. Responder `OPTIONS` solo si PA-1 o T-1 lo piden.** Hoy no hace falta (D-1). Queda como tarea condicional para no hacerla por costumbre.

### Fase 2, cliente en el front (rebanada 2)

- [x] **T-4. Interfaz y tipos del hub.**
  - **Qué:** `HubCotizaciones`, el tipo `PlanCotizado` (espejo de `CotizacionCanonica`) y la unión de resultados (D-3).
  - **Archivos:** `front/src/lib/cotizar/hub.ts` (nuevo).
  - **Verificación:** `npm run typecheck`.
- [x] **T-5. Armar la solicitud.**
  - **Qué:** `armarSolicitudHub(vehiculo)`. Manda ramo, patente, marca, modelo, año, código postal, localidad, uso, GNC, 0 km y suma asegurada. No manda `conductor` ni `coberturaDeseada` (PA-1 = A).
  - **Archivos:** `front/src/lib/cotizar/solicitud-hub.ts`, `solicitud-hub.test.ts` (nuevos).
  - **Cubre:** el criterio de cierre «tests unitarios del armado de la solicitud».
  - **Verificación:** tests con un vehículo de ejemplo y casos GNC y 0 km en verdadero.
- [x] **T-6. Implementación HTTP.**
  - **Qué:** `fetch` con `AbortSignal.timeout(30_000)`, traducción de status y de `CotizacionCanonica[]` a la unión (200 con elementos que traen `error` es respuesta parcial, no falla). Nunca lanza.
  - **Archivos:** `front/src/lib/cotizar/hub.http.ts`, `hub.http.test.ts` (nuevos), `front/src/lib/cotizar/index.ts` (entrada única).
  - **Cubre:** el criterio de cierre «manejo de timeout y de error».
  - **Verificación:** tests con `fetch` simulado. 200 con planes, 200 con error en un plan, 400, 500, corte por timeout, red caída.

### Fase 3, identidad (rebanada 3)

- [x] **T-7. `getAccessToken()` en `lib/auth`.**
  - **Qué:** devolver el access token de la sesión actual o `null`, sin exponer el SDK fuera de `lib/auth`.
  - **Archivos:** `front/src/lib/auth/session.ts`, `session.test.ts`.
  - **Verificación:** tests. `npm run mutation` no baja de 60 %. CodeQL sin hallazgos nuevos.

### Fase 4, acción de servidor (rebanada 4)

- [x] **T-8. Server Action `cotizarVehiculo`.**
  - **Qué:** verifica la sesión (`verifySession`), valida el vehículo de nuevo, arma la solicitud, llama al hub con el token y devuelve la unión. No devuelve el token ni la URL.
  - **Archivos:** `front/src/app/(app)/cotizar/resultado/actions.ts`, `actions.test.ts` (nuevos).
  - **Verificación:** tests. Sin sesión no llama al hub. Con vehículo inválido no llama al hub.

### Fase 5, pantalla (rebanada 5, espera Figma)

- [x] **T-9. Estado de sesión del resultado.**
  - **Qué:** acción `guardarResultado` y descarte al cambiar ramo, cliente o vehículo (D-6).
  - **Archivos:** `front/src/lib/cotizar/estado.ts`, `estado.test.ts`.
  - **Verificación:** tests del reductor.
- [x] **T-10. Pantalla de resultado.**
  - **Qué:** ruta `/cotizar/resultado` con los estados cargando, con planes, error por proveedor, parcial, sin respuesta y reintentar. Disparo único (D-2). Una vista pura aparte, como en `formulario-vehiculo.tsx`.
  - **Archivos:** `front/src/app/(app)/cotizar/resultado/page.tsx`, `front/src/components/cotizar/resultado-cotizacion.tsx` y su test.
  - **Verificación:** tests de la vista pura por estado. Un doble montaje no llama dos veces.
- [x] **T-11. Conectar el flujo y retirar la provisoria.**
  - **Qué:** «Calcular cotización» navega a `/cotizar/resultado`. Se elimina `proximo-paso`. Si algún test existente cambia por esto (los de `proximo-paso` y el que espera esa URL), se avisa en el PR.
  - **Archivos:** `formulario-vehiculo.tsx`, `proximo-paso.tsx` y su test, `app/(app)/cotizar/proximo-paso/`, `front/e2e/cotizar-vehiculo.spec.ts`.
  - **Verificación:** build, tests y E2E con hub falso.

### Fase 6, evidencia (rebanada 6)

- [x] **T-12. E2E.**
  - **Qué:** un hub falso para los estados (planes, parcial, error, timeout) y una corrida real contra el hub local y Mercantil apidev, con el mapa criterio a prueba. Los datos son de prueba (la política de evidencia prohíbe datos reales en videos).
  - **Archivos:** `front/e2e/cotizar-hub.spec.ts`, `front/e2e/fixtures/hub-falso.ts` (nuevos).
  - **Verificación:** `npm run e2e -- cotizar-hub.spec.ts` en escritorio y mobile. Video y trace a la rama `evidencia` (`PR-<n>/cotizar-hub-<proyecto>/`). La corrida real se hace pocas veces y solo tras PA-4.

## 6. Criterio de cierre contra el plan

| Criterio del issue | Tareas |
|---|---|
| «Calcular cotización» envía los campos al hub (patente, marca, modelo, año, CP, localidad, uso, GNC, 0 km, suma asegurada) | T-5, T-8, T-10 |
| Acceso al hub solo por `front/src/lib/` | T-4, T-6 |
| Muestra el resultado, con estados cargando, error por proveedor y parcial | T-10 y los frames de la sección 2.1 |
| Cotización real de punta a punta contra el hub local, con E2E y evidencia reproducible | T-12 |
| Unit del armado de la solicitud, del timeout y del error | T-5, T-6 |
| Decisión pendiente de autenticación | PA-2, T-7 |

## 7. Riesgos y qué no se verifica

| Riesgo | Mitigación |
|---|---|
| Doble disparo (StrictMode, doble toque, recarga) crea cotizaciones duplicadas en Mercantil | D-2 con guarda, test de doble montaje, E2E real pocas veces |
| El hub sin JWT queda expuesto si se despliega | Solo local hasta ERP-300 (ERP-241 ya lo exige). El PR lo repite en «Qué NO se verificó» |
| Cambio de contrato rompe a otro consumidor del hub | Hoy el front no lo consume. Los tests de contrato Deno cubren hogar y stubs |
| Server Action de ~15 a 25 s choca con el límite del hosting | T-1 mide local. El despliegue real queda fuera (ERP-244) |
| Solape con la pantalla de ERP-104 | D-7. Se avisa a quien lleve ERP-104 antes de la rebanada 5 |
| Lo inferido en PA-2 (gateway pide Bearer) puede ser falso | T-1 lo verifica antes de la rebanada 3 |

No se verifica en este plan. Despliegue fuera de local, ERP-300, ERP-244, ERP-301, las demás compañías y la comparación por compañía de ERP-104.

## 8. Jira (propuestas, nada se crea sin confirmación)

- Comentar en ERP-330 las decisiones D-1 a D-7 y el hueco de contrato de PA-1.
- Hecho el 2026-12-09, a pedido de Yaco: ERP-300 asignada a Yaco. Pendiente de confirmación: una Tarea para la rebanada 1 (contrato del hub), relacionada con ERP-330 y ERP-241.
- Avisar en ERP-104 que su PA-1 queda cubierto por esta Tarea y por `HubCotizaciones`.
- Estados. ERP-330 pasa a En curso al empezar la rebanada 1 y a En revisión con cada PR. Finaliza solo con el criterio de cierre verificado.

## 9. Validación final

- [ ] `npm run lint`, `npm run typecheck`, `npm test` y `npm run build` sin errores en `front/`
- [ ] `deno test supabase/functions` sin errores
- [ ] Cada PR declara su nivel y su motivo, y lleva «Qué NO se verificó»
- [ ] E2E con comando, video y trace enlazados
- [ ] Spec de ERP-241 actualizada si cambió el contrato
- [ ] Tras cada merge, aviso para eliminar worktree y rama

## 10. Bitácora de ejecución

| Fecha | Tarea | Nota |
|---|---|---|
| 2026-12-09 | plan | Borrador. Sin spec por decisión de Yaco. Frames de resultado inexistentes en Figma (revisado en las páginas `17:2` y `1:5`). |
| 2026-12-09 | Figma | 28 frames dibujados y movidos a la página `204:2266`. Los IDs no cambiaron al mover. Conformidad de Yaco. |
| 2026-12-09 | T-6 | Desvío. `hub.http.ts` no se enchufa en `index.ts` en la rebanada 2. Nada lo consume todavía y el repo ya resuelve esto con una Server Action y una versión remota (`clientes.acciones.ts`, `clientes.remoto.ts`). El enchufe se hace en la rebanada 4 (T-8), junto con la acción. Los tests de timeout y de error quedan en la rebanada 2. |
| 2026-12-09 | T-8 | Desvío de ubicación. La acción vive en `front/src/lib/cotizar/cotizador.acciones.ts` y no en `app/(app)/cotizar/resultado/actions.ts`, como las acciones de clientes (`clientes.acciones.ts`). Se agregan la interfaz `CotizadorVehiculo`, su versión remota y `vehiculoDesdeEntrada` (revalida lo que llega del navegador reusando `resolverFormularioVehiculo`). La acción recibe el vehículo y no la solicitud: la solicitud, el token y la URL se arman en el servidor. Un vehículo inválido, la falta de token o de URL devuelven `error_hub` con status 400, 401 o 500 sin llamar al hub. T-6 queda cerrada con el enchufe en `index.ts` (`cotizadorVehiculo`). |
| 2026-12-09 | T-9 a T-11 | Un solo PR por decisión de Yaco (el plan lo preveía así, aunque pasa de ~400 líneas). `Volver` en el resultado lleva a «Datos del asegurado» conservando al cliente y descartando vehículo y resultado (decisión de Yaco). `resultado` es opcional en `EstadoCotizacion` (ausente = sin respuesta) para no tocar los tests existentes. La guarda de disparo único vive en `lib/cotizar/consulta.ts` (un `WeakSet` por vehículo, sobrevive al doble montaje) y no en un `useRef`; `guardarResultado` ignora la respuesta si el vehículo cambió. No hay tests de componente con efectos (el repo no tiene jsdom ni testing-library y no se agregan dependencias): el efecto lo cubre el E2E. |
| 2026-12-09 | T-11 | Desvío de verificación. Todavía no hay hub falso (T-12, rebanada 6): el E2E de esta rebanada corre contra el Supabase local sin la Edge Function servida, así que la consulta termina en «Ninguna compañía respondió». Los estados con planes, parcial y error se prueban con tests de la vista pura y se recorren de punta a punta en la rebanada 6. |
| 2026-12-09 | T-10 | Hallazgo. El hub arma la vigencia como fecha de cotización más un mes (`calcularVigenciaHasta` en el ACL), no los seis meses del ejemplo de Figma, y `vigenciaDesde` es lo que devuelve Mercantil en `fecha_cotizacion`. La pantalla muestra lo que llega. Los textos, nombres y primas de los frames son ejemplos. |
| 2026-12-09 | T-12 | Desvío. Sin hub falso: el E2E real contra apidev cubre el camino completo y los estados parcial y error ya se prueban con tests de la vista pura (decisión de Yaco). El spec `cotizar-hub.spec.ts` se omite sin `E2E_MERCANTIL_REAL=1`, porque cada corrida registra una cotización en apidev. Los videos van en la descripción del PR, no en la rama `evidencia`. |
| 2026-12-09 | T-1 / T-12 | Hallazgo. `supabase/functions/cotizar/index.ts` exportaba el handler pero no llamaba a `Deno.serve`: con `supabase functions serve` toda llamada quedaba colgada. Se agregó `Deno.serve(handler)` (ADR-005), por eso la rebanada sube a nivel 3. Medido contra apidev con el Palio de ERP-327: 12 s y 21 s hasta 7 planes reales. Con el Gol de las notas el hub devuelve `proveedor no disponible` (sin diagnosticar). |
