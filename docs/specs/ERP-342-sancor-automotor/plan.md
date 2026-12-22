# Plan de incorporación de Sancor a Automotor (ERP-342)

| Campo | Valor |
|---|---|
| Spec | [spec.md](spec.md) aprobada el 2026-12-18 |
| US | [ERP-342](https://garridomateosys.atlassian.net/browse/ERP-342) |
| CU origen | CU-18-AUT |
| Tipo | Integración |
| Estado | En ejecución |
| Autor | Codex para Yaco Recroa |
| Revisor | Nombre sin registrar. Aprobación del plan confirmada por Yaco el 2026-12-18 |
| Fecha | 2026-12-17 |

## TL;DR

El recorrido es síncrono con un máximo compartido de 25 s para los proveedores habilitados. El diseño tiene riesgo 2 y la implementación riesgo 3 por identidad, concurrencia, posibles datos persistentes e importes.

## 1. Resumen del enfoque

Preparar las asignaciones comerciales antes de activar el registro doble. Mantener Mercantil operativo durante la transición y probar el recorrido real desde el handler. Cargar y verificar los códigos en Supabase antes del alta.

## 2. Antes de implementar

- [ ] Antes de habilitar consultas reales, validar PA-3, PA-4 y SUP-1. Yaco autorizó avanzar en local con datos sintéticos. Revisar [ADR-018](../../ADRs/ADR-018.md) y verificar los límites del cliente y la infraestructura.
- [ ] Confirmar con ERP-344 el formato InfoAuto para el vehículo de prueba y revisar los ejemplos de importes de ERP-341. Acordar por separado cualquier cambio de alcance.
- [x] Diseño integrado en #116. Yaco confirmó la aprobación de spec y plan. Rama de R-1 creada desde origin/main.

## 3. Rebanadas (PRs)

| Orden | Objetivo verificable | Dependencia |
|---|---|---|
| R-1 | En Supabase, permitir la carga controlada y lectura aislada sin cambiar el comportamiento de cotizar | PA-2 resuelta. La representación HTTP de PA-3 se trata en R-2 |
| R-2 | Cotizar el mismo riesgo con ambos proveedores para el PAS autenticado, preservando resultados parciales | Fuente disponible y validada, R-1 |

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

## 5. Trazabilidad con la spec

| Criterio | Tareas | Evidencia |
|---|---|---|
| CA-1 | T-4, T-5 | ADR o Jira, reloj controlado y tiempos observados |
| CA-2 | T-4, T-5 | Registro por defecto y planes de Sancor en preproducción |
| CA-3 | T-1, T-2, T-3, T-5 | Aislamiento, solicitudes sintéticas y PAS común verificado |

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
