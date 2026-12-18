# Plan: Sacar el decodificador de patente del formulario de Automotor (ERP-334)

| | |
|---|---|
| **Spec** | [`spec.md`](spec.md) (aprobada el 2026-12-18) |
| **US** | ERP-334 (Tarea) · https://garridomateosys.atlassian.net/browse/ERP-334 |
| **Estado** | Aprobado |
| **Autor** | Yaco con IA |
| **Revisor** | Yaco (2026-12-18) |

## TL;DR

- Una sola rebanada de front, un PR, nivel 2, sin migraciones, Supabase ni dependencias. Pasa el formulario a una etapa, borra el módulo del decodificador y alinea tests, E2E y documentos.
- No se divide por tamaño: el objetivo es uno solo y verificable (sacar el decodificador) y el volumen de código no obliga a dividir (AGENTS.md).
- **Spec y plan no llevan PR propio.** Van en el PR de la rebanada (política de 2026-12-18). Quien implementa los incluye ahí.
- **Spec `Aprobada` el 2026-12-18** por Yaco. Las tres preguntas (PA-1, PA-2 y PA-3) están resueltas. Se puede implementar.
- **Figma.** Un subagente `pstack:poteto-agent` (Opus, esfuerzo alto) dibujó 12 frames y completó los 56 (14 estados por 4 variantes) con la patente editable y el orden de campos nuevo. Yaco los aprobó el 2026-12-17.
- Toca un flujo crítico (cotizar lee clientes), nivel 2: la rebanada actualiza los E2E y deja el comando, el resultado y el video en el PR.
- La rebanada cambia tests existentes (los que prueban la decodificación y «Cambiar patente»). El PR los lista y los marca.
- Jira: cerrar ERP-323, reformular ERP-328 y reescribir tres criterios de ERP-101. Todo con confirmación de Yaco, nada se hace de oficio (sección 8).

## 1. Resumen del enfoque

Primero se resuelven el diseño y las preguntas, porque la pantalla cambia. Después la rebanada hace el cambio visible: el formulario pasa a una etapa, se borra el código del decodificador que ya no usa nadie y los tests, E2E y documentos se alinean en el mismo PR, para que la spec no quede desactualizada. El borrado se verifica con `grep` y los tests.

## 2. Antes de empezar

- [x] Spec en estado `Aprobada`, sin supuestos ni preguntas abiertas (2026-12-18).
- [x] Frames dibujados (sección 4, T-0), con la conformidad de Yaco y los IDs enlazados en la spec.
- [ ] ERP-333 mergeado (ya lo está) y con su estado actualizado en Jira (lo hace Yaco).
- [ ] Rama y worktree de la rebanada, desde `origin/main`: nombre en la sección 3.

## 3. Rebanada (PR)

> Un objetivo funcional verificable, un PR, mergeable por sí solo. El tamaño no obliga a dividir.

| # | Rama | Tareas | Verificación | Depende de | Crítica (ítem) |
|---|---|---|---|---|---|
| 1 | `erp-334-sacar-decodificador` | T-1 a T-5 | `./scripts/verify.sh front` (lint, tipos, Vitest y build), `grep -ri decodific front/src front/e2e` vacío, `npm run e2e` (cotizar, escritorio y mobile) | spec aprobada y frames con conformidad | no (nivel 2) |

Nivel de riesgo: 2, por `front/src/lib/cotizar/**`, `front/src/components/cotizar/**`, `front/e2e/**` y `docs/specs/**` (según `docs/RISK.md`).

## 4. Tareas

### Fase 0: diseño y preguntas

- [x] **T-0 – Dibujar los frames que faltan en Figma** (hecho el 2026-12-17: 56 frames, aprobados por Yaco)
  - **Qué:** 12 frames nuevos en el archivo `dqM3vmFc3i8F3FyKIqiXvD`: formulario con patente vacía, con patente completa y con errores de validación (el de la patente incluido), cada uno en wireframe y alta fidelidad, mobile y escritorio. Se imitan los frames vecinos y se usan el sistema de diseño (`1:2`) y los componentes (`1:3`). No se editan ni mueven frames existentes.
  - **Quién:** subagente `pstack:poteto-agent`, `model: "opus"`, `effort: "high"`. Verifica cada frame con `get_screenshot` y devuelve una tabla con node IDs y decisiones sin base en la spec.
  - **Depende de:** —
  - **Cubre:** CA-2, CA-3, CA-4
  - **Verificación:** Yaco revisa los frames y da su conformidad. Hasta entonces cuentan como propuesta. Con la conformidad se enlazan los IDs en la spec y en la tarea T-1.

#### Mapa de frames por tarea de front

| Tarea | Estado | WF mobile | WF escritorio | AF mobile | AF escritorio |
|---|---|---|---|---|---|
| T-1, T-2 | Formulario, patente vacía | `269:3` | `269:216` | `270:3872` | `270:3995` |
| T-1, T-2 | Formulario, patente completa | `269:73` | `269:299` | `270:3912` | `270:4068` |
| T-1, T-2 | Buscando | `284:6268` | `284:6343` | `284:3736` | `284:3802` |
| T-1, T-2 | Con resultados | `284:6431` | `284:6514` | `284:3901` | `284:3975` |
| T-1, T-2 | Sin resultados | `284:6610` | `284:6683` | `284:4082` | `284:4146` |
| T-1, T-2 | Error de búsqueda | `284:6769` | `284:6843` | `284:4243` | `284:4307` |
| T-1, T-2 | Cascada, marca | `284:6930` | `284:7034` | `284:4404` | `284:4490` |
| T-1, T-2 | Cascada, modelo | `284:7151` | `284:7245` | `284:4609` | `284:4685` |
| T-1, T-2 | Cascada, versión | `284:7352` | `284:7444` | `284:4794` | `284:4868` |
| T-1, T-2 | Cascada, sin modelos para ese año | `284:7549` | `284:7631` | `284:4975` | `284:5039` |
| T-1, T-2 | Versión elegida, valor cargando | `284:7726` | `284:7796` | `284:5136` | `284:5200` |
| T-1, T-2 | Versión elegida, con valor | `284:7879` | `284:7949` | `284:5297` | `284:5361` |
| T-1, T-2 | Versión elegida, valor no disponible | `284:8032` | `284:8102` | `284:5458` | `284:5522` |
| T-1, T-2 | Errores de validación con patente | `269:143` | `269:382` | `270:3956` | `270:4145` |

Estados sin frame hoy: ninguno nuevo. Cargando y enviando no cambian y los cubre ERP-333. Los 56 frames de ERP-333 con «Cambiar patente» y el orden viejo se borraron de Figma el 2026-12-17, por pedido de Yaco.

Se borraron de Figma, por pedido de Yaco, los 24 frames de ERP-101 con decodificación (etapa de patente, «Datos decodificados», «Datos sin decodificar» y los «Errores de validación» anteriores). Por eso las referencias a sus IDs en otras specs se actualizan en T-4.

### Fase 1: formulario en una etapa

- [x] **T-1 – La patente pasa a ser un campo del formulario**
  - **Qué:** la patente viaja con los demás valores. `ValoresFormularioVehiculo` incluye `patente` y `resolverFormularioVehiculo` la toma de ahí. El formulario muestra un campo `Patente` (etiqueta y placeholder de ERP-101, `autoCapitalize="characters"`) con su error, y los campos pasan al orden de la spec (4.2): Patente, Año, Vehículo, Uso y Suma, GNC y 0 km, Código postal y Localidad. Se van `onEditarPatente`, el bloque «Patente + Cambiar patente» y el parámetro de `valoresIniciales`.
  - **Archivos:** `front/src/lib/cotizar/vehiculo.ts`, `front/src/components/cotizar/formulario-vehiculo.tsx`, `vehiculo.test.ts`, `formulario-vehiculo.test.tsx`
  - **Depende de:** T-0
  - **Cubre:** CA-2, CA-3, CA-4, CA-6, CA-12, RN-1, RN-3, RN-4
  - **Verificación:** `npm test -- vehiculo formulario-vehiculo`. El test de `validarVehiculo` con patente inválida y vacía pasa. El test de la vista muestra el campo, no muestra «Cambiar patente» y verifica el orden de los campos en el HTML (CA-12).

- [x] **T-2 – El contenedor deja de decodificar y de tener etapas**
  - **Qué:** `CargarVehiculo` muestra siempre el formulario. Se van la etapa `patente`, `procesarPatente`, `fusionarDecodificado`, el estado `decodificando`, `VistaCargarVehiculo`, `ERROR_PATENTE` (si nadie más lo usa) y la prop `decodificador`. Con vehículo cargado, el formulario abre con la patente.
  - **Archivos:** `front/src/components/cotizar/cargar-vehiculo.tsx`, `cargar-vehiculo.test.tsx`
  - **Depende de:** T-1
  - **Cubre:** CA-1, CA-2, CA-3, CA-5, CA-7
  - **Verificación:** `npm test -- cargar-vehiculo`. Un test prueba que editar la patente no cambia año, versión ni valor. Otro, que con vehículo cargado la patente viene precargada.

- [x] **T-3 – Actualizar los E2E**
  - **Qué:** el recorrido llena la patente en el formulario y no pasa por «Continuar». Se borran los tests de «patente válida precarga marca, modelo y año», de cambiar de patente y de confirmar la misma (CA-3 y CA-12 de ERP-101). Se agrega uno que verifica que con una patente válida el año y el vehículo quedan vacíos. Se ajusta el helper `llegarAFormulario` y se quita del comentario de `cotizar-hub.spec.ts` la mención al decodificador.
  - **Archivos:** `front/e2e/cotizar-vehiculo.spec.ts`, `front/e2e/cotizar-hub.spec.ts`, `front/e2e/buscador-vehiculo.spec.ts`
  - **Depende de:** T-2
  - **Cubre:** CA-1, CA-2, CA-4, CA-5, CA-6, CA-7, CA-9, CA-10
  - **Verificación:** `npm run e2e -- cotizar-vehiculo.spec.ts` en escritorio y mobile (comando exacto y resultado en el PR). Video y trace en la rama `evidencia`, carpeta `PR-<n>/cotizar-vehiculo-<proyecto>/`, con datos de prueba. Los tests existentes que se borran o cambian se listan en el PR.

- [x] **T-4 – Actualizar CU-17 y las specs**
  - **Qué:**
    - CU-17: pasos 1 a 4 (formulario en una etapa), `2a` (la patente se valida al calcular), borrar `3a`, RN_3, RN_4, SUP_1 y SUP_2, y ajustar la referencia de `2b` y SUP_7 según PA-2: la advertencia aparece al completarse una patente válida y la define ERP-306.
    - Spec de ERP-101: CA-2, CA-3, CA-4 y CA-12, secciones 4.1 y 4.2, RN-2, RN-3, SUP-1 y SUP-2, con nota de historial.
    - Spec de ERP-333: SUP-3 y el paso 1 de 4.1 (sin precarga desde la patente).
    - `docs/casos-de-uso/lista-casos-de-uso-HOM-ERP.md`, fila 17.
    - Referencias a los frames borrados de Figma (`171:3`…, `171:205`, `172:244`, `174:1683`, `175:2028` y sus pares): lista de frames de 4.2 en la spec de ERP-101, plan de ERP-101, el mapa de frames del plan de ERP-104 (T-10, ya mergeado: se anota en su bitácora que esos frames ya no existen y qué los reemplaza) y los «vecinos de referencia» de la spec y el plan de ERP-333.
  - **Archivos:** los de arriba.
  - **Depende de:** T-2
  - **Cubre:** CA-11
  - **Verificación:** `grep -ri "decodific" docs/specs/ERP-101-cargar-riesgo-automotor/spec.md docs/specs/ERP-333-buscador-vehiculo/spec.md docs/casos-de-uso` solo devuelve menciones históricas marcadas como tales (historial o «reemplazado por ERP-334»). Revisión de Yaco.

### Fase 2: borrar el código muerto

- [x] **T-5 – Borrar el módulo del decodificador**
  - **Qué:** se borran `decodificador.ts`, `decodificador.ejemplo.ts`, `decodificador.test.ts`, el export `decodificador` y su import en `index.ts`, `fusionarDecodificado` y sus tests en `vehiculo.ts` y `vehiculo.test.ts`, y los imports de `VehiculoDecodificado` que queden.
  - **Archivos:** `front/src/lib/cotizar/decodificador.ts`, `decodificador.ejemplo.ts`, `decodificador.test.ts`, `index.ts`, `vehiculo.ts`, `vehiculo.test.ts`
  - **Depende de:** T-2 y T-3
  - **Cubre:** CA-8, CA-9
  - **Verificación:** `grep -ri decodific front/src front/e2e` vacío. `npm test`, `npm run typecheck`, `npm run lint` y `npm run build` pasan. Solo se borran tests del módulo eliminado y el PR lo declara.

## 5. Trazabilidad con la spec

| Criterio de la spec | Tareas |
|---|---|
| CA-1 | T-2, T-3 |
| CA-2 | T-0, T-1, T-2, T-3 |
| CA-3 | T-0, T-1, T-2 |
| CA-4 | T-0, T-1, T-3 |
| CA-5 | T-2, T-3 |
| CA-6 | T-1, T-3 |
| CA-7 | T-2, T-3 |
| CA-8 | T-5 |
| CA-9 | T-3, T-5 |
| CA-10 | T-3 |
| CA-11 | T-4 |
| CA-12 | T-0, T-1, T-3 |

## 6. Riesgos y puntos de atención

| Riesgo | Mitigación / cómo detectarlo |
|---|---|
| ERP-104 («Volver» desde «Comparar primas») y los E2E de ERP-330 dependen del recorrido por la etapa 1 | Correr todo `e2e/cotizar-*.spec.ts` y `buscador-vehiculo.spec.ts`, no solo `cotizar-vehiculo` |
| ERP-306 se diseñó sobre el paso de la patente | PA-2 resuelta: la advertencia al completar la patente la define ERP-306, que todavía no está implementado |
| Los E2E de apidev (`cotizar-hub.spec.ts`) registran cotizaciones reales de prueba | No se corren contra apidev sin autorización de Yaco y la ruta de la credencial. Se corren los que van contra el hub local |
| Un criterio de ERP-101 cambia con la historia en Finalizado | Se edita solo con confirmación de Yaco (sección 8) y la historia no se reabre |

## 7. Validación final

- [x] `./scripts/verify.sh front` pasa (lint, tipos, Vitest y build). Equivale a los cuatro controles siguientes; se listan para registrar cada resultado en el PR (2026-12-18)
- [x] `npm run lint` sin errores (borrar `playwright-report` antes) (2026-12-18)
- [x] `npm run typecheck` pasa (2026-12-18)
- [x] `npm test` pasa (2026-12-18)
- [x] `npm run build` pasa (2026-12-18)
- [x] `npm run e2e` de cotizar pasa en escritorio y mobile. Con Mercantil apidev (2026-12-18, `E2E_MERCANTIL_REAL=1`, un worker): `cotizar-vehiculo.spec.ts` 34 pasados y 0 saltados (los 12 que eligen versión corren con el catálogo y los «sin hub» con el hub apagado), `cotizar-hub.spec.ts` 2 pasados con planes y precios reales, `buscador-vehiculo.spec.ts` 4 de 6 (falla «nombre largo» en escritorio y mobile, ver Bitácora). Falta el video y el trace en la rama `evidencia`, que exige push
- [ ] Todos los criterios de aceptación de la spec recorridos y marcados. Falta CA-11 (revisión de Yaco) y que «nombre largo» pase o se acepte como límite
- [ ] Spec actualizada si el diseño cambió durante la implementación
- [ ] PR con la plantilla de `.github/pull_request_template.md`: ticket, spec, plan, nivel 2 con su motivo, qué se verificó, «Qué NO se verificó» y la lista de tests existentes modificados
- [ ] Sin push ni merge del agente: lo decide una persona
- [ ] Tras el merge: avisar para eliminar worktree y rama (con confirmación)

## 8. Acciones en Jira (todas con confirmación de Yaco)

La política dice que el agente propone y espera confirmación antes de cambiar criterios o crear issues. Esto queda como propuesta.

| Issue | Acción propuesta | Cuándo |
|---|---|---|
| ERP-334 | Comentar con el enlace a la spec y el plan. Pasar a **En revisión** al abrir el PR | al abrir el PR |
| ERP-323 | Cerrar con comentario: Mercantil no tiene un endpoint de patente a vehículo, ERP-334 retira el decodificador y ERP-333 aporta el buscador. Si aparece un padrón real, se abre una Tarea nueva | con la spec aprobada |
| ERP-328 | Reformular: la suma asegurada ya la cubre ERP-333 en solo lectura y la corrección contra la patente no tiene fuente. Probablemente se cierra. Avisar a Mateo, que es el asignado | con la spec aprobada |
| ERP-101 | Reescribir tres criterios (texto propuesto abajo) y la sección «Decisiones tomadas». La historia no se reabre | hecho el 2026-12-17 (PA-3) |
| ERP-306 | Comentar el cambio de enganche (PA-2) | con confirmación de Yaco |

Texto propuesto para ERP-101, sin tocar el resto:

- Criterio «Con patente válida, el sistema intenta decodificar…» → «La patente se valida con formato argentino junto con los demás campos al calcular; no completa ningún dato del vehículo (ERP-334).»
- Criterio «Si no logra decodificar…» → se elimina.
- Criterio «El sistema pide la patente y valida…» → «El formulario pide la patente como primer campo y valida su formato; si es inválida la marca, conserva lo escrito y no avanza.»
- Decisiones: se quitan las líneas de la decodificación simulada y de cambiar la patente, con una nota «reemplazado por ERP-334».

## 9. Bitácora de ejecución

| Fecha | Tarea | Nota |
|---|---|---|
| 2026-12-17 | Plan | Borrador. Decisiones de Yaco: una sola etapa, ERP-334 después de ERP-333, cerrar ERP-323 y reformular ERP-328 |
| 2026-12-18 | T-3 | Prueba contra Mercantil apidev. Dos aserciones de `cotizar-hub.spec.ts` ya estaban viejas en `main` desde ERP-104: buscaba el título «Resultado de la cotización» y la línea «AA000TS · FIAT PALIO…» (la pantalla es «Comparar primas» y no repite el vehículo) y esperaba el importe sin « / mes». Se actualizaron a lo que muestra hoy la pantalla, sin quitar la comprobación de planes con precio. Con varios workers apidev dejó de responder el catálogo («No pudimos buscar»); con un worker pasa |
| 2026-12-18 | T-3 | `buscador-vehiculo.spec.ts` «nombre largo… fullxx» (2014) falla siempre: el catálogo responde «No encontramos ese vehículo». El texto de búsqueda es idéntico al de `main` y este cambio no toca el catálogo, la función `vehiculos` ni `normalizar` (`git diff origin/main` vacío en esas rutas). Inferido: depende de los datos de apidev. No se corrió contra `main` para confirmarlo |
