# Plan de incorporación de Sancor a Automotor (ERP-342)

| Campo | Valor |
|---|---|
| Spec | [spec.md](spec.md) · ampliación de la spec aprobada el 2026-12-22 |
| US | [ERP-342](https://garridomateosys.atlassian.net/browse/ERP-342) |
| CU origen | CU-18-AUT |
| Tipo | Integración |
| Estado | R-1 y R-2 integradas. R-3 implementada localmente, en revisión |
| Autor | Codex para Yaco Recroa |
| Revisor | Nombre sin registrar. Aprobación del plan confirmada por Yaco el 2026-12-18 |
| Fecha | 2026-12-17 |

## TL;DR

R-3 completa formulario y comparador en una rebanada de riesgo 3 por datos personales, contrato e importes. El alta real queda pendiente de validación comercial.

El recorrido es síncrono con un máximo compartido de 25 s para los proveedores habilitados. El diseño tiene riesgo 2 y la implementación riesgo 3 por identidad, concurrencia, posibles datos persistentes e importes.

## 1. Resumen del enfoque

Preparar las asignaciones comerciales antes de activar el registro doble. Mantener Mercantil operativo durante la transición y probar el recorrido real desde el handler. Cargar y verificar los códigos en Supabase antes del alta.

## 2. Antes de implementar

- [x] Para R-3, registrar aprobación del plan de R-3 y volver a contrastar Figma. Revisar las instrucciones de `front/` y las guías instaladas de Next.js sobre componentes y acciones de servidor.

- [ ] Antes de habilitar consultas reales, validar PA-3, PA-4 y SUP-1. Yaco autorizó avanzar en local con datos sintéticos. Revisar [ADR-018](../../ADRs/ADR-018.md) y verificar los límites del cliente y la infraestructura.
- [ ] Confirmar con ERP-344 el formato InfoAuto para el vehículo de prueba y revisar los ejemplos de importes de ERP-341. Acordar por separado cualquier cambio de alcance.
- [x] Diseño integrado en #116. Yaco confirmó la aprobación de spec y plan. Rama de R-1 creada desde origin/main.

## 3. Rebanadas (PRs)

| Orden | Objetivo verificable | Dependencia |
|---|---|---|
| R-1 | En Supabase, permitir la carga controlada y lectura aislada sin cambiar el comportamiento de cotizar | PA-2 resuelta. La representación HTTP de PA-3 se trata en R-2 |
| R-2 | Cotizar el mismo riesgo con ambos proveedores para el PAS autenticado, preservando resultados parciales | Fuente disponible y validada, R-1 |
| R-3 | Desde la pantalla de vehículo hasta la selección de planes, con errores parciales, prueba sintética y sin persistir datos del conductor | #125 integrado y ampliación aprobada |

Una rama y worktree por rebanada.

## 4. Tareas

Rutas relativas a `supabase/functions/cotizar/` salvo indicación contraria.

### Fase 1 – Resolver la identidad comercial

- [x] **T-1 – Preparar las asignaciones en Supabase** (R-1, CA-3, RN-1). Versionar en `supabase/migrations/` la asociación aprobada y sus políticas. Agregar pruebas en `supabase/tests/`. Reconstruir en local y probar duplicados, referencias cruzadas, lectura ajena y escritura por PAS. Verificar que el esquema previo siga funcionando sin asignaciones.
- [x] **T-2 – Resolver el PAS por petición** (R-2, CA-3, RN-1). Tras validar la fuente, conectar `handler.ts` a un resolver inyectable en `codigos_productor.ts` (nuevo). En `handler.test.ts` probar dos sesiones simultáneas, intento de suplantación en el cuerpo, un convenio (una llamada), ningún convenio (cero llamadas) y error técnico. Verificar cero llamadas externas para identidades inválidas.

Casos de prueba de T-1 con datos sintéticos en dos organizaciones

| Actor o escenario | Resultado esperado |
|---|---|
| PAS A y PAS B en la misma organización | Cada PAS lee solo sus códigos. Ninguno puede crear, modificar o borrar asignaciones, incluidas las propias |
| Administrativo y directivo de A | Verificar ambos roles por separado. Pueden cargar y modificar convenios de A. No acceden a B ni pueden reasignar un convenio de A a un productor de B |
| Sesión anónima o usuario suspendido | Sin acceso a los códigos |
| Dos altas concurrentes del mismo PAS y aseguradora | Como máximo un convenio activo |
| Un PAS con dos aseguradoras y dos PAS con una misma aseguradora | Las combinaciones diferentes coexisten |
| Referencia inexistente o productor de otra organización | Se rechaza la operación sin alterar las filas anteriores |
| Base previa sin convenios | La migración conserva usuarios, productores y aseguradoras. El cotizador sigue funcionando como antes |
| Alta, cambio de código, baja lógica y borrado | Cada uno deja una fila en `convenio_productor_historial` con actor, instante y estado anterior y posterior. Un UPDATE sin cambios no deja fila. Una operación sin sesión deja actor nulo |
| Lectura y escritura del historial | Administrativo y directivo de A leen solo el de A. El PAS, el anónimo y el suspendido no leen. Nadie puede insertar, modificar ni borrar |

### Fase 2 – Integrar las compañías

- [ ] **T-3 – Inyectar los códigos** (R-2, tras T-2, CA-3, RN-1 y RN-3). Adaptar `acl/mappers/prov_mercantil_andina.ts`, `prov_sancor_seguros.ts` y sus respectivos `_test.ts`. Inspeccionar solicitudes sintéticas de dos PAS, comprobar el organizador y descartar cualquier sustitución por credenciales fijas. Contrastar moneda, período e importe con ejemplos validados en PA-4.
- [x] **T-4 – Registrar ambos adaptadores** (R-2, tras T-3, CA-1 y CA-2, RN-2). En `handler.ts` actualizar la fábrica por defecto y nombrar el plazo según la decisión aprobada. Probar en `handler.test.ts` y `orquestador.test.ts` el registro real con transporte simulado. Para 25 s, simular Mercantil a 2 s y Sancor a 19 s, luego Sancor a 26 s. Verificar entrega a los 19 s en el primer caso y a los 25 s en el segundo, con Mercantil válido y Sancor vencida. Verificar que la respuesta tardía no modifique el resultado. Invertir los proveedores y probar doble fallo y GSS-500-003 sin segundo intento.

### Fase 3 – Verificar el recorrido completo

- [ ] **T-5 – Verificar el endpoint** (R-2, tras T-4, CA-1 a CA-3). Revisar `e2e_fanout.ts` y `e2e_auth_local.ts`. Probar desde POST /cotizar con sesión de prueba. Una llamada directa al adaptador no cubre CA-2. Solo con autorización explícita, medir en preproducción con el mismo PAS, registrar duración total y por compañía, cantidad de planes y fallos sin tokens, códigos ni cuerpos.

### Fase 4 – R-3 · Formulario y comparación

Una rama local `erp-342-formulario-sancor`. Rutas del frontend relativas a `front/src/`.

- [x] **T-6 – Acordar y validar el contrato** (CA-5, CA-7). Tras PA-6, ajustar `supabase/functions/_shared/types.ts`, `supabase/functions/cotizar/handler.ts`, `handler.test.ts`, `convenios.test.ts` y la enmienda a ADR-007. Comprobar Automotor con y sin fecha, pedido anterior compatible, campos extra, valores inválidos, ausencia de DNI y rechazo de Hogar incompleto. Mantener las comprobaciones de códigos, convenios y plazo.
- [x] **T-7 – Capturar y enviar los datos del conductor** (tras T-6, CA-4, CA-5, CA-7). En `components/cotizar/cargar-vehiculo.tsx` y `lib/cotizar/estado.ts` separar el conductor del objeto de vehículo. Propagarlo desde `comparar-primas.tsx` por `consulta.ts`, `cotizador.ts`, `cotizador.remoto.ts`, `cotizador.acciones.ts`, `solicitud-hub.ts` y `hub.ts`. Validar en cliente y servidor. Probar DNI vacío, formato, cambio durante consulta, doble envío y ausencia del DNI en la propuesta.
- [x] **T-8 – Interpretar los resultados** (tras T-7, CA-4, CA-6, CA-7). Actualizar `lib/cotizar/resultado.ts`, `comparacion.ts` y las tarjetas de `components/cotizar/`. Probar por nombre ambas compañías, fallos simétricos, convenios ausentes, datos faltantes, ningún plan, caducidad, resultado anterior y selección de ofertas reales sin filtrar planes válidos.
- [x] **T-9 – Verificar la rebanada** (tras T-8, CA-4 a CA-8). Ampliar `front/e2e/cotizar-hub.spec.ts` y `cotizar-vehiculo.spec.ts` con transporte de prueba sin red externa. En móvil y escritorio comprobar navegación, foco del error, estado de envío, una sola consulta, fallos, reintento y selección. Ejecutar desde la raíz `./scripts/verify.sh front` y `./scripts/verify.sh edge`. En `front/`, ejecutar `npm run e2e -- cotizar-hub.spec.ts cotizar-vehiculo.spec.ts` con Supabase local. Registrar evidencia sin DNI ni tokens.

#### Cobertura de Figma

[Archivo de diseño](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/). Alta fidelidad consultada el 2026-12-22. Referencias de wireframes de ERP-334 y ERP-104. T-6 solo modifica el contrato del hub.

| Tareas y estado | Wireframe móvil | Wireframe escritorio | Alta móvil | Alta escritorio |
|---|---|---|---|---|
| T-7, T-9 · Patente completa | 269:73 | 269:299 | 270:3912 | 270:4068 |
| T-7, T-8, T-9 · Cargando | 210:3 | 212:3 | 212:2854 | 212:3860 |
| T-8, T-9 · Selección | 210:202 | 212:228 | 212:3106 | 212:4120 |
| T-8, T-9 · Fallas | 210:330 | 212:369 | 212:3256 | 212:4274 |
| T-8, T-9 · Ninguna cotiza | 210:549 | 212:614 | 212:3525 | 212:4551 |
| T-8, T-9 · Caducidad | 210:646 | 212:724 | 212:3650 | 212:4680 |
| T-7, T-9 · DNI vacío | [454:254](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-254) | [454:323](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-323) | [454:81](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-81) | [454:151](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-151) |
| T-7, T-9 · DNI completo | [454:578](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-578) | [454:647](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-647) | [454:405](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-405) | [454:475](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-475) |
| T-7, T-9 · DNI inválido | [454:902](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-902) | [454:971](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-971) | [454:729](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-729) | [454:799](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-799) |
| T-8, T-9 · Sin convenio | [454:1263](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1263) | [454:1340](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1340) | [454:1053](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1053) | [454:1156](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1156) |
| T-8, T-9 · Falta DNI | [454:1640](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1640) | [454:1717](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1717) | [454:1430](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1430) | [454:1533](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1533) |
| T-8, T-9 · Falta valor | [454:2017](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-2017) | [454:2094](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-2094) | [454:1807](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1807) | [454:1910](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1910) |
| T-8, T-9 · Falta InfoAuto | [454:2394](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-2394) | [454:2471](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-2471) | [454:2184](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-2184) | [454:2287](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-2287) |

Yaco aprobó los 28 frames de R-3 el 2026-12-22. Alta fidelidad en [vehículo](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=270-3871), [comparación móvil](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=212-2853) y [comparación escritorio](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=212-3859). Los wireframes están en Wireframes · PAS, incluida la [sección de DNI de escritorio](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=466-2). El estado inicial con valor del catálogo corresponde a la fila «DNI vacío».

Para revisión, sin borrar ni implementar, se separaron los [cuatro formularios reemplazados](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=467-231) y las [ocho variantes fuera del flujo de consulta conjunta](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=467-233). «Fallas» permanece vigente para errores técnicos. «Listo» reutiliza la tarjeta de selección de ERP-104.

## 5. Trazabilidad con la spec

| Criterio | Tareas | Evidencia |
|---|---|---|
| CA-1 | T-4, T-5 | ADR o Jira, reloj controlado y tiempos observados |
| CA-2 | T-4, T-5 | Registro por defecto y planes de Sancor en preproducción |
| CA-3 | T-1, T-2, T-3, T-5 | Aislamiento, solicitudes sintéticas y PAS común verificado |
| CA-4 | T-7 a T-9 | Solicitud única y dos tarjetas seleccionables |
| CA-5 | T-6, T-7, T-9 | Contrato, validación y ausencia de llamadas indebidas |
| CA-6 | T-8, T-9 | Matriz de estados y planes no seleccionables |
| CA-7 | T-6 a T-9 | Aislamiento del DNI, invalidación y respuestas tardías |
| CA-8 | T-9 | Playwright móvil y escritorio |

## 6. Riesgos y puntos de atención

No activar R-2 si faltan asignaciones de Mercantil necesarias para conservar el servicio. Si falla el alta, desactivar Sancor conservando la resolución por PAS. Evitar volver a códigos compartidos. Cualquier intervención en producción queda a cargo de una persona.

## 7. Validación final

- [x] Ejecutar las suites locales de handler, orquestador y ambos adaptadores según la [política de evidencia](../../politica-evidencia.md). Incluir permisos y actualización sobre datos previos.
- [ ] Comprobar que la respuesta conserva planes válidos, excluye secretos y no presenta errores como ofertas. Revisar las diferencias de período antes de exponer precios.
- [ ] Adjuntar evidencia reproducible al PR y actualizar Jira. Mantener CA-2 pendiente si falta la prueba autorizada. Verificar CI y aprobaciones antes del merge humano.

## 8. Bitácora de ejecución

2026-12-17 · Borrador condicional. Ninguna tarea de implementación ejecutada.

2026-12-17 · Plan actualizado con las decisiones de Yaco y ADR-018 en revisión.

2026-12-18 · PA-2 confirmada en Jira. Se detallan las pruebas de T-1, pendientes de ejecución.

2026-12-18 · Yaco confirmó la aprobación del plan. T-1 implementada en `20261218160000_convenio_productor.sql` y probada con `./scripts/verify.sh db`. En otra base temporal, aplicar hasta 20261214210000, cargar el seed y una aseguradora sintética, aplicar la migración y comprobar que no hay convenios implícitos. Abrir dos sesiones, insertar el mismo par activo en ambas antes de confirmar la primera y confirmar. La segunda recibió una violación de `convenio_productor_vigente` y quedó una fila activa. R-2 pendiente.

2026-12-19 · Yaco pidió auditoría. T-1 suma `convenio_productor_historial` con trigger, `created_at` y `updated_at`, y sus casos de prueba. `./scripts/verify.sh db` pasó con los casos nuevos. PA-5 (qué es la organización) queda como investigación aparte.

2026-12-20 · R-2 local. T-2 y T-4 verificadas. T-3 inyecta los códigos por petición. Falta conciliar importes reales. T-5 prueba el handler con transporte simulado y las políticas SQL por separado. No se ejecutaron llamadas externas ni se probó Auth junto con PostgREST real. CA-2 queda abierto. El cliente espera 30 s y el fan-out 25 s. Si se agota ese plazo, los 5 s restantes pueden resultar insuficientes para Auth, resolución de convenios y transporte. Medir de extremo a extremo antes del alta.

Evidencia reproducible desde la raíz con Deno 2.5.6, Docker y Supabase CLI. Ejecutar `./scripts/verify.sh edge` (222 pruebas), `./scripts/verify.sh db` y `deno check --no-lock supabase/functions/cotizar/e2e_{auth_local,mercantil,fanout}.ts`. Revisar `convenios.test.ts`, `orquestador.test.ts` y `supabase/tests/aseguradora_convenio_pas.sql`. Ninguno necesita códigos reales.

2026-12-22 · R-2 integrada en #125. R-3 propuesta en la misma spec y plan. Sin ejecución de tareas de R-3.

2026-12-22 · Spec R-3 aprobada por Yaco Recroa. Se agregan 28 frames de alta fidelidad y wireframes. El plan y la cobertura visual quedaron para revisión en esa fecha.

2026-12-22 · PA-7 resuelta en Figma. Se conservaron los IDs de las 28 variantes. Yaco Recroa aprobó el plan de R-3 el 2026-12-22 en el chat.

2026-12-22 · R-3 local, riesgo 3. T-6 a T-9 verificadas con `./scripts/verify.sh edge` (223 pruebas) y `./scripts/verify.sh front` (934 pruebas, tipos y build correctos, seis advertencias de lint). En front con Supabase local, `npm run e2e -- cotizar-hub.spec.ts cotizar-vehiculo.spec.ts --timeout=90000` pasó 40 casos en móvil y escritorio. Se omitieron los dos de apidev. El servidor de prueba compartido con ERP-95 comprueba el conductor, el número de consultas y los estados parciales. CA-2 pendiente sin llamadas reales.

Hallazgo al integrar ERP-95 (#127). Al generar PDF, propuestas.acciones.ts vuelve a cotizar solo con el vehículo. Si se selecciona Sancor, la recotización carece del DNI necesario y puede perderse la oferta. El alcance aprobado termina en la comparación. Se consultó si ampliar CA-7 para la recotización, manteniendo el dato fuera del resumen, PDF y persistencia. Resolver antes del alta real. Resuelto el 2026-12-24: la recotización reenvía el DNI en memoria y no lo guarda en la propuesta.

2026-12-23 · `interrogate` sobre R-3 junto con la separación de convenios. Corregido con test. `next dev` escribía el DNI del conductor en la terminal, porque Next registra los argumentos de las Server Actions. Mercantil sin convenio mostraba el texto interno. Sancor se consultaba con una suma asegurada de 0 o negativa. Sin HTTPS y fuera de localhost, cambiar de conductor perdía el id de la cotización y la propuesta anterior no se reemplazaba. Sin cambios. El DNI con puntos mal ubicados o con espacios se rechaza, como fijan los tests de R-3. Si ninguna compañía tiene convenio, el aviso general menciona un reintento que las tarjetas no ofrecen. La recotización al generar el PDF reenvía el DNI en memoria desde el 2026-12-24 y no lo persiste.
