# Plan: Comparar cotizaciones de las compañías (ERP-104)

| | |
|---|---|
| **Spec** | [`spec.md`](spec.md) (aprobada por Yaco el 2026-12-12, PR #80; este plan no se mergea hasta que ese PR esté mergeado) |
| **US** | ERP-104 |
| **Estado** | Ejecutado. Las 7 rebanadas están en `main` (2026-12-13) |
| **Autor** | Yaco con IA |
| **Revisor** | Pendiente |

## TL;DR

- Siete rebanadas, todas de front y nivel 2. Ninguna toca `supabase/functions/**`, migraciones, configuración ni dependencias.
- Orden: 1) lógica pura de la comparación, 2) estado con selección, 3) tarjeta, 4) propuesta provisoria, 5) pantalla en `/cotizar/resultado`, 6) retirar la provisoria de ERP-330, 7) «Volver» al formulario.
- La 5 cambia lo que ve el PAS y la 7 cambia el destino de «Volver». Las dos esperan tu revisión antes del merge.
- Nada espera a ERP-101 ni a ERP-330: el formulario, el cliente del hub y la Server Action ya están en `main` (medido en `git log`).
- PA-6 y PA-8 respondidos el 2026-12-10: el botón de cada tarjeta reintenta todo, y «Volver» abre el formulario con los datos.
- Cambian tests existentes: `estado.test.ts` (campo `en`), `e2e/cotizar-vehiculo.spec.ts` (título y «Volver») y se borran los de la provisoria. Cada PR lo avisa.
- El E2E de selección y vigencia necesita el hub falso de ERP-330 T-12, que no existe. Medido, no hay `front/e2e/fixtures/`. Sin él, esos caminos quedan en tests de la vista pura y se declaran en «Qué NO se verificó».
- Los tamaños son estimaciones mías (inferido), no medidas.

## 1. Resumen del enfoque

Primero lo puro, que todo lo demás consume y se prueba sin navegador. Son tarjetas, traducción, claves, destacada, vigencia y estado. Después las piezas de pantalla sin enlaces que lleguen a ellas. La rebanada 5 cambia la pantalla de `/cotizar/resultado` en un solo paso revisable. La 6 solo borra. La 7 cambia el «Volver» cuando PA-8 esté respondida.

## 2. Antes de empezar

- [x] Spec en estado `Aprobada`, sin supuestos ni preguntas abiertas. Aprobada por Yaco el 2026-12-12 y mergeada en el PR #80.
- [x] PA-7 respondida y el criterio de ERP-104 actualizado en Jira el 2026-12-13, por pedido de Yaco. CA-3 cambia «Reintentar solo esa tarjeta» por un reintento global.
- [x] Frames de «Comparar primas» aprobados por Yaco el 2026-12-09 (ver 2.1). PA-6 decide cómo se leen «Parcial», «Reintentando» y el «Reintentar» por tarjeta.
- [x] ERP-101 y ERP-330 hasta su rebanada 5 en `main` (`3f36fbb`, `efd850e`). Nada de este plan los espera.
- [x] Hub falso de ERP-330 T-12 no existe. Se aceptó que el E2E de la rebanada 5 cubra solo «Ninguna cotiza» (ver riesgos).
- [x] Antes de las rebanadas con rutas (4, 5, 7), leer la guía de Next en `front/node_modules/next/dist/docs/` (regla de `CLAUDE.md`).
- [x] Una rama y un worktree por rebanada, desde `origin/main`. La spec va en `erp-104-spec-comparar` y el plan en su propio PR, porque la spec toca una integración (`docs/guia-spec-driven.md`, paso 5).

### 2.1 Figma por tarea de front

Archivo `dqM3vmFc3i8F3FyKIqiXvD`, base `https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/`. Orden de IDs: wireframe mobile, wireframe escritorio, alta fidelidad mobile, alta fidelidad escritorio. Se implementa la alta fidelidad.

| Tarea | Frames |
|---|---|
| T-4 (tarjeta) | Estados de tarjeta tomados de Cargando `210-3`, `212-3`, `212-2854`, `212-3860` · Con selección `210-202`, `212-228`, `212-3106`, `212-4120` · Fallas `210-330`, `212-369`, `212-3256`, `212-4274` |
| T-5 (propuesta provisoria) | Próximo paso (provisoria) · Con selección `210-740`, `212-831`, `212-3772`, `212-4806` |
| T-6, T-7 (pantalla) | Cargando `210-3`, `212-3`, `212-2854`, `212-3860` · Con selección `210-202`, `212-228`, `212-3106`, `212-4120` · Fallas `210-330`, `212-369`, `212-3256`, `212-4274` · Ninguna cotiza `210-549`, `212-614`, `212-3525`, `212-4551` · Precios caducados `210-646`, `212-724`, `212-3650`, `212-4680` |
| T-10 («Volver» al formulario) | Formulario de ERP-101, Datos decodificados `171-205`, `172-244`, `174-1683`, `175-2028` | *(ERP-334, 2026-12-18: esos cuatro frames «Datos decodificados» se borraron de Figma el 2026-12-17. Los reemplaza el frame «Formulario, patente completa» de ERP-334: `269:73` / `269:299` / `270:3912` / `270:4068`, y los de versión elegida `284:7879` / `284:7949` / `284:5297` / `284:5361`.)*
| Ninguna (no se implementan) | Parcial `210-95`, `212-108`, `212-2974`, `212-3984` y Reintentando `210-440`, `212-492`, `212-3391`, `212-4413`. Con un pedido único esos estados no ocurren (spec 4.2, PA-6) |

Estados sin frame propio:
- Falla de la consulta entera (`timeout`, `sin_conexion`, `error_hub`) y lista vacía. Se dibujan con el frame «Ninguna cotiza» y las tarjetas de `COMPANIAS_CONSULTADAS`. Yaco aprobó no dibujarlo (PA-4).
- Formulario del vehículo abierto desde «Volver» con todos los campos completos. Propuesta. Es el mismo formulario de «Datos decodificados» con más campos llenos. Necesita tu excepción explícita o un frame antes de la rebanada 7. *(ERP-334: «Datos decodificados» ya no existe en Figma; ver T-10.)*

Antes de la rebanada 3 se verifica con `get_metadata` que los frames siguen existiendo y que cubren textos y variantes mobile y escritorio. El 2026-12-10 se revisaron `212:2974`, `212:3256`, `212:3391`, `212:3525` y `212:3650`.

## 3. Rebanadas (PRs)

> Cada rebanada es un PR, un slice vertical verificable y mergeable por sí solo. Una rama y un worktree por rebanada, desde `origin/main`.

| # | Rama | Tareas | Verificación | Depende de | Crítica |
|---|---|---|---|---|---|
| 1 | `erp-104-comparacion-lib` | T-1, T-2 | `npm test -- comparacion`, lint, typecheck | spec Aprobada | no. Nivel 2 (`lib/cotizar/**`) |
| 2 | `erp-104-estado-seleccion` | T-3 | `npm test -- estado`, lint, typecheck | 1 | no. Nivel 2. Toca tests existentes |
| 3 | `erp-104-tarjeta-compania` | T-4 | `npm test -- tarjeta-compania`, lint, typecheck | 1 | no. Nivel 2 (`components/cotizar/**`) |
| 4 | `erp-104-propuesta-provisoria` | T-5 | `npm test -- propuesta`, lint, typecheck, build | 1 y 2 | no. Nivel 2 (`app/**`) |
| 5 | `erp-104-comparar-pantalla` | T-6, T-7, T-8 | `npm test`, lint, typecheck, build, `npm run e2e -- cotizar-vehiculo.spec.ts` | 2, 3 y 4 | no. Nivel 2, flujo crítico con E2E. Espera tu revisión porque cambia lo que ve el PAS |
| 6 | `erp-104-retirar-provisoria` | T-9 | `npm test`, lint, typecheck, build | 5 | no. Nivel 2. Solo borra |
| 7 | `erp-104-volver-formulario` | T-10 | `npm test`, lint, typecheck, build, `npm run e2e -- cotizar-vehiculo.spec.ts` | 5 y PA-8 | no. Nivel 2, flujo crítico con E2E. Espera tu revisión porque cambia el destino de «Volver» |

Dependencias. La 1 sale de `main`. La 2 y la 3 esperan a la 1 y pueden ir en paralelo, porque tocan archivos distintos. La 4 espera a la 1 y la 2. La 5 espera a la 2, la 3 y la 4. La 6 y la 7 esperan a la 5 y pueden ir en paralelo.

Archivos por rebanada:
- 1: `front/src/lib/cotizar/comparacion.ts`, `comparacion.test.ts`.
- 2: `front/src/lib/cotizar/estado.ts`, `estado.test.ts`, `front/src/components/cotizar/resultado-cotizacion.tsx` (una línea, el campo `en`).
- 3: `front/src/components/cotizar/tarjeta-compania.tsx`, `tarjeta-compania.test.tsx`.
- 4: `front/src/app/(app)/cotizar/propuesta/page.tsx`, `page.test.tsx`, `front/src/components/cotizar/propuesta-provisoria.tsx`, `propuesta-provisoria.test.tsx`.
- 5: `front/src/components/cotizar/comparar-primas.tsx`, `comparar-primas.test.tsx`, `front/src/app/(app)/cotizar/resultado/page.tsx`, `page.test.tsx`, `front/e2e/cotizar-vehiculo.spec.ts`.
- 6: borra `front/src/components/cotizar/resultado-cotizacion.tsx`, `resultado-cotizacion.test.tsx`, y en `front/src/lib/cotizar/resultado.ts` y `resultado.test.ts` borra `vistaDeResultado`, `VistaResultado`, `formatearFecha` y `formatearVigencia`.
- 7: `front/src/components/cotizar/cargar-vehiculo.tsx`, `cargar-vehiculo.test.tsx`, `comparar-primas.tsx`, `comparar-primas.test.tsx`, `front/e2e/cotizar-vehiculo.spec.ts`.

Tamaños estimados (inferido): 1 ~300 líneas, 2 ~150, 3 ~300, 4 ~200, 5 ~400, 6 ~650 líneas borradas y ninguna agregada, 7 ~150. El tamaño no obliga a partir ninguna rebanada.

## 4. Tareas

### Fase 1, lógica pura

- [x] **T-1. Tarjetas y traducción de la respuesta**
  - **Qué:** tipos `EstadoTarjeta`, `PlanComparable`, `TarjetaCompania`, `VistaComparacion` y la función `vistaDeComparacion(resultado?)` según las dos tablas de la spec (4, «Traducción»). Agrupa por `proveedorId` en el orden de la respuesta. Las fallas de la consulta entera usan `COMPANIAS_CONSULTADAS`.
  - **Archivos:** `front/src/lib/cotizar/comparacion.ts` (nuevo), `comparacion.test.ts` (nuevo).
  - **Depende de:** ninguna.
  - **Cubre:** CA-2, CA-4, CA-7, RN-4, RN-5, RN-14.
  - **Verificación:** un test por fila de cada tabla. Grupo con planes válidos y con error, cada texto de error, estimado sin error, prima 0, lista vacía, `timeout`, `sin_conexion`, `error_hub`, dos compañías en orden y `ningunaCotiza`. `npm test -- comparacion` pasa.

- [x] **T-2. Claves, destacada, vigencia y qué hacer al entrar**
  - **Qué:** clave de plan (SUP-12), `planesElegidos`, `destacada` (menor prima, empate por orden de la respuesta), `VIGENCIA_COTIZACION_MS`, `vigente(consultadaEn, ahora)` y `alEntrar(estado, ahora)`.
  - **Archivos:** `front/src/lib/cotizar/comparacion.ts`, `comparacion.test.ts`.
  - **Depende de:** T-1.
  - **Cubre:** CA-5, CA-6, CA-8, CA-10, RN-8, RN-9.
  - **Verificación:** tests de empate, un solo marcado, ninguno marcado, clave inexistente, vigencia a 29:59 y a 30:00, y `alEntrar` sin resultado, con resultado vigente y vencido.

### Fase 2, estado

- [x] **T-3. Selección y momento de la consulta**
  - **Qué:** `seleccion?` y `consultadaEn?` en `EstadoCotizacion`. `guardarResultado` suma `en` y borra la selección. `quitarResultado` y `sinResultado` borran los dos campos. Acción nueva `alternarPlan` que ignora claves que no son de un plan «Listo» del resultado actual. En `resultado-cotizacion.tsx` se agrega `en: Date.now()` al despacho existente, para que compile.
  - **Archivos:** `front/src/lib/cotizar/estado.ts`, `estado.test.ts`, `front/src/components/cotizar/resultado-cotizacion.tsx`.
  - **Depende de:** T-2.
  - **Cubre:** CA-3 (borra selección), CA-5, CA-9, CA-12, CA-13, RN-10.
  - **Verificación:** tests nuevos de cada acción, de que ramo, cliente y vehículo borran los tres campos, de que una respuesta tardía no toca la selección y de que una clave no marcable se ignora. Los tests existentes que despachan `guardarResultado` (`estado.test.ts:139`, `145`, `151`, `157`) suman el campo `en` y nada más. El PR lo marca como test existente modificado.

### Fase 3, piezas de pantalla

- [x] **T-4. Tarjeta de compañía**
  - **Qué:** vista pura `VistaTarjetaCompania` con los cinco estados, una fila con casilla por plan, rótulos «Opción destacada» y «Alternativa», motivo de «No cotiza» o el motivo por defecto, y «Reintentar» en «No disponible» y «Sin respuesta», que llama a un `onReintentar`.
  - **Archivos:** `front/src/components/cotizar/tarjeta-compania.tsx` (nuevo), `tarjeta-compania.test.tsx` (nuevo).
  - **Depende de:** T-1, frames verificados.
  - **Figma:** ver 2.1, fila T-4.
  - **Cubre:** CA-2, CA-4, CA-5, CA-6, RN-4, RN-6.
  - **Verificación:** tests con `renderToStaticMarkup` por estado. Sin botón en «Listo», «Cargando» ni «No cotiza». Casilla solo en «Listo». El motivo se escapa como texto. `npm test -- tarjeta-compania` pasa.

- [x] **T-5. Propuesta provisoria**
  - **Qué:** ruta `/cotizar/propuesta` con `verifySession` y rol PAS, igual que `resultado/page.tsx`. Muestra los planes elegidos con su compañía y precio, avisa que armar la propuesta viene después y tiene «Volver» a `/cotizar/resultado`. Sin selección vuelve a `/cotizar/resultado`. Nada enlaza a esta ruta hasta la rebanada 5.
  - **Archivos:** `front/src/app/(app)/cotizar/propuesta/page.tsx`, `page.test.tsx`, `front/src/components/cotizar/propuesta-provisoria.tsx`, `propuesta-provisoria.test.tsx` (nuevos).
  - **Depende de:** T-3.
  - **Figma:** ver 2.1, fila T-5.
  - **Cubre:** CA-8.
  - **Verificación:** tests de la página por rol y de la vista con dos planes elegidos y sin selección.

### Fase 4, pantalla

- [x] **T-6. Vista pura de «Comparar primas»**
  - **Qué:** `VistaCompararPrimas` con título, subtítulo, nota de precio, aviso de precios caducados, aviso de «Ninguna cotiza», grilla de tarjetas, «‹ Volver» y «Armar propuesta» deshabilitado sin selección. Recibe `VistaComparacion`, `seleccion`, la destacada y los callbacks.
  - **Archivos:** `front/src/components/cotizar/comparar-primas.tsx` (nuevo), `comparar-primas.test.tsx` (nuevo).
  - **Depende de:** T-4.
  - **Figma:** ver 2.1, fila T-6, T-7.
  - **Cubre:** CA-1, CA-2, CA-5, CA-6, CA-7, RN-3, RN-7.
  - **Verificación:** tests por estado de la vista. Cargando sin «Armar propuesta» habilitado, con selección y destacada, fallas con tarjetas «Listo», ninguna cotiza y precios caducados.

- [x] **T-7. Contenedor y ruta**
  - **Qué:** `CompararPrimas` lee el estado, aplica `alEntrar`, consulta con `consultarCotizacion(vehiculo, cotizadorVehiculo)` y guarda con `guardarResultado` y `en: Date.now()`. «Reintentar» despacha `quitarResultado`. Las casillas despachan `alternarPlan`. «Armar propuesta» navega a `/cotizar/propuesta`. «Volver» conserva el comportamiento actual de ERP-330 hasta la rebanada 7. `resultado/page.tsx` monta `CompararPrimas`.
  - **Archivos:** `comparar-primas.tsx`, `comparar-primas.test.tsx`, `front/src/app/(app)/cotizar/resultado/page.tsx`, `page.test.tsx`.
  - **Depende de:** T-6, T-5.
  - **Figma:** ver 2.1, fila T-6, T-7.
  - **Cubre:** CA-1, CA-3, CA-8, CA-10, CA-14, RN-15, RN-16.
  - **Verificación:** tests con `renderToStaticMarkup` y `CotizacionProvider inicial`, como `resultado-cotizacion.test.tsx`. Sin resultado se ve «Cargando». Con resultado vigente se ve la comparación. Sin cliente o sin vehículo no se ve nada. El repo no tiene jsdom ni testing-library (ERP-330 bitácora), así que el efecto y los toques se prueban en T-8.

- [x] **T-8. E2E del flujo**
  - **Qué:** actualizar `cotizar-vehiculo.spec.ts`. El título pasa a «Comparar primas» (hoy lo espera en la línea 255). Sumar un recorrido «Calcular cotización» a «Ninguna cotiza» contra el Supabase local sin la Edge Function, que es lo que hoy termina en falla (ERP-330 bitácora T-11). Con el hub falso de ERP-330 T-12, sumar selección, destacada, «Armar propuesta», «Volver» desde la propuesta y precios caducados con `page.clock`.
  - **Archivos:** `front/e2e/cotizar-vehiculo.spec.ts`.
  - **Depende de:** T-7. Hub falso para los recorridos con planes.
  - **Cubre:** CA-1, CA-3, CA-7, CA-8, CA-10, CA-13, CA-14.
  - **Verificación:** `npm run e2e -- cotizar-vehiculo.spec.ts` en escritorio y mobile. Video y trace en la rama `evidencia` (`PR-<n>/cotizar-vehiculo-<proyecto>/`). Recorrido live: entrar con cliente y vehículo, ver «Cargando», ver «Ninguna cotiza» con «Armar propuesta» deshabilitado, tocar «Reintentar» y comprobar con el registro de pedidos del test que salió una sola Server Action. Pasa si hay exactamente una consulta por entrada y una por reintento.

### Fase 5, limpieza

- [x] **T-9. Retirar la pantalla provisoria de ERP-330**
  - **Qué:** borrar `resultado-cotizacion.tsx`, su test y, de `resultado.ts`, `vistaDeResultado`, `VistaResultado`, `formatearFecha` y `formatearVigencia` con sus tests. Quedan `COMPANIAS_CONSULTADAS`, `nombreCompania` y `formatearPrima`. Corregir el comentario de `index.ts:16-17`, que dice que nada usa `cotizadorVehiculo`. Avisar a Yaco para que borre los frames de la página `204:2266`, salvo «Calculando…».
  - **Archivos:** los de la rebanada 6 y `front/src/lib/cotizar/index.ts` (comentario).
  - **Depende de:** T-7.
  - **Cubre:** alcance de la spec (retiro de la provisoria).
  - **Verificación:** `rg "resultado-cotizacion|vistaDeResultado|formatearVigencia|formatearFecha" front/src` sin resultados. `npm test`, lint, typecheck y build pasan. El PR lista los tests borrados.

### Fase 6, volver

- [x] **T-10. «Volver» abre el formulario con los datos**
  - **Qué:** con un vehículo en el estado, `CargarVehiculo` arranca en la etapa del formulario con la patente y los valores de ese vehículo. «Volver» de «Comparar primas» navega a `/cotizar/vehiculo` sin quitar el vehículo. Solo si PA-8 se responde a favor del CU.
  - **Archivos:** `front/src/components/cotizar/cargar-vehiculo.tsx`, `cargar-vehiculo.test.tsx`, `comparar-primas.tsx`, `comparar-primas.test.tsx`, `front/e2e/cotizar-vehiculo.spec.ts`.
  - **Depende de:** T-7, PA-8, frame o excepción del formulario completo (2.1).
  - **Figma:** ver 2.1, fila T-10.
  - **Cubre:** CA-9, CA-11, RN-11.
  - **Verificación:** test de que, con un vehículo en el estado, el formulario muestra sus valores. E2E que vuelve desde «Comparar primas», ve los campos completos, cambia el código postal, toca «Calcular cotización» y ve una consulta nueva. El test E2E «elegir otro cliente borra el vehículo cargado» (`cotizar-vehiculo.spec.ts:273-289`) cambia, porque hoy pasa por «Volver» a «Datos del asegurado». El PR lo marca.

## 5. Trazabilidad con la spec

| Criterio de la spec | Tareas |
|---|---|
| CA-1 | T-6, T-7, T-8 |
| CA-2 | T-1, T-4, T-6 |
| CA-3 | T-3, T-7, T-8 |
| CA-4 | T-1, T-4 |
| CA-5 | T-2, T-3, T-4, T-6 |
| CA-6 | T-2, T-4, T-6 |
| CA-7 | T-1, T-6, T-8 |
| CA-8 | T-2, T-5, T-7, T-8 |
| CA-9 | T-3, T-10 |
| CA-10 | T-2, T-7, T-8 |
| CA-11 | T-10 |
| CA-12 | T-3 |
| CA-13 | T-3, T-8 |
| CA-14 | T-7, T-8 |

## 6. Riesgos y puntos de atención

| Riesgo | Mitigación / cómo detectarlo |
|---|---|
| Cada consulta registra una cotización real en Mercantil y «Reintentar» suma otra | RN-16 con `consultarCotizacion`, CA-14 con E2E que cuenta Server Actions. El E2E real contra apidev no se corre en este plan |
| No hay hub falso y el E2E solo llega a «Ninguna cotiza» | Selección, destacada y vigencia quedan en tests puros (T-2, T-6). El PR lo declara en «Qué NO se verificó». Si ERP-330 T-12 llega antes de la rebanada 5, se suman los recorridos |
| PA-6 se responde con un rediseño de «Reintentar» | Solo cambian T-4 y T-6. La lógica de T-1 a T-3 no depende de dónde esté el botón |
| PA-8 se responde a favor de ERP-330 | Se descarta T-10 y la rebanada 7, y la spec retira CA-11 y RN-11 |
| «Reintentar» borra tarjetas «Listo» de otras compañías | Hoy no se ve, la respuesta trae una sola compañía. Se revisa al sumar la segunda ACL |
| La provisoria de ERP-330 queda sin uso entre la 5 y la 6 | La 6 sale inmediatamente después y solo borra |
| Un texto de error nuevo del hub cae en «No disponible» | Es el comportamiento elegido para lo desconocido. PA-2 lo resuelve con un código de estado |

## 7. Validación final

- [x] `npm run lint`, `npm run typecheck`, `npm test` y `npm run build` pasan en cada rebanada (CI verde en #84, #87, #89 a #93).
- [x] Todos los criterios de aceptación de la spec recorridos. CA-1 a CA-12 y CA-14 marcados, CA-8 y CA-10 solo con tests unitarios, CA-13 sin prueba explícita (spec 7).
- [x] Spec actualizada si el diseño cambió durante la implementación (SUP-18, estado Aprobada, referencias al CU).
- [x] Cada PR declara su nivel de riesgo (propuesto: 2) con su motivo, el mapa criterio a prueba y «Qué NO se verificó».
- [x] E2E: aplica en las rebanadas 5 y 7, porque tocan el flujo de cotizar, que ERP-330 trató como crítico. Comando, video y trace enlazados.
- [x] Rendimiento. No aplica. La pantalla hace la misma consulta que ERP-330 y no agrega trabajo medible.
- [ ] Jira. Hecho el 2026-12-13: criterio actualizado tras PA-7, decisiones y verificación en la descripción, `[Diseño] Spec` y `[Diseño] Revisión` Finalizadas. Pendiente con tu confirmación: subtareas `[Dev]` y `[QA]`, el estado de ERP-104 y las Tareas para PA-2, PA-3 y el filtro por compañía. La corrección del CU (PA-5) es el PR #94.
- [ ] Aviso a Yaco para borrar los frames de «Temporales» tras la rebanada 6.
- [x] Tras el merge de cada rebanada, aviso para eliminar worktree y rama. Eliminados el 2026-12-13 con tu confirmación.

## 8. Bitácora de ejecución

| Fecha | Tarea | Nota |
|---|---|---|
| 2026-12-12 | T-4 | El componente se llama `VistaTarjetaCompania` y no `TarjetaCompania`, que es también el tipo de `comparacion.ts`. Sigue el nombre de `VistaFormularioCliente`. |
| 2026-12-12 | T-2 (corrección de la rebanada 1, PR #84) | `alEntrar` devolvía `mostrar` para `timeout`, `sin_conexion` y `error_hub` vigentes. Ahora devuelve `consultar` (spec SUP-18). Desvío de la spec escrita, resuelto con Yaco. Se reemplazó un test existente por tres casos y uno de «ninguna cotiza» que se sigue mostrando. |
| 2026-12-12 | T-8 | El E2E de ERP-101 «muestra el cliente y el vehículo consultado (CA-9)» se reemplaza por el recorrido de «Ninguna cotiza» con «Reintentar». Los frames de «Comparar primas» no muestran cliente ni vehículo, así que esas aserciones de la pantalla provisoria no tienen equivalente. «‹ Volver» pasa a ser un enlace del encabezado y cambia su selector en «elegir otro cliente borra el vehículo cargado». `resultado/page.test.tsx` no cambia: la página no renderiza el componente en el test. |
| 2026-12-12 | T-6 | Con «Ninguna cotiza» no se muestran subtítulo ni nota de precio, como en `212:3525` y `212:4551`. El aviso de precios caducados se ve solo mientras se consulta de nuevo. |
| 2026-12-13 | T-3 (rebanada 2, PR #87) | El plan decía que los 4 tests existentes de `estado.test.ts` solo sumaban el campo `en`. Con eso solo falló la aserción de la línea 141, que comparaba el estado completo y ahora el estado guarda `consultadaEn` (spec 4.3). Pasó a `toEqual({ ...conResultado, consultadaEn: EN })`, que sigue siendo igualdad exacta. Las otras 3 no cambiaron. |
| 2026-12-13 | T-4 (rebanada 3, PR #89) | «Cargando» no es un `EstadoTarjeta` sino de la pantalla: la vista lo recibe con el tipo `TarjetaVisible`. El motivo de «No cotiza» se muestra como lo manda el hub, en minúscula y sin punto. La tarjeta con un plan marcado lleva borde de la marca y la de la destacada también el fondo, tomado de `212:3106`. |
| 2026-12-13 | T-5 (rebanada 4, PR #90) | «Volver» de la propuesta es un `Link` y no un botón con `router.push`. La destacada se muestra primera. |
| 2026-12-13 | T-9 (rebanada 6, PR #92) | Borró 678 líneas y agregó 3, sobre las ~650 estimadas. Se conservaron `COMPANIAS_CONSULTADAS`, `nombreCompania` y `formatearPrima`, que usan las pantallas nuevas. |
| 2026-12-13 | T-10 (rebanada 7, PR #93) | Excepción de frame aprobada por Yaco el 2026-12-12: el formulario completo al volver reusa «Datos decodificados» (`171-205`, `172-244`, `174-1683`, `175-2028`). «Volver» pasa a ser un enlace a `/cotizar/vehiculo`; se borran `onVolver` y `saliendo`. El E2E «elegir otro cliente borra el vehículo cargado» pasa ahora por el formulario. |
| 2026-12-13 | T-12 de ERP-330 | El hub falso no existe. Los caminos con cotizaciones reales (selección, destacada, vigencia, «Armar propuesta») quedan en tests unitarios. |
| 2026-12-18 | T-10 (ERP-334) | Los frames «Datos decodificados» que reusó T-10 (`171-205`, `172-244`, `174-1683`, `175-2028`) se borraron de Figma el 2026-12-17 al retirar la decodificación. Los reemplazan los frames de ERP-334. El código ya mergeado no cambia, salvo que el formulario muestra la patente en un campo editable. |
