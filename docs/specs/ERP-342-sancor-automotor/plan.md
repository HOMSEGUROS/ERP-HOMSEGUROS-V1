# Plan de incorporación de Sancor a Automotor (ERP-342)

| Campo | Valor |
|---|---|
| Spec | [spec.md](spec.md) pendiente de aprobación |
| US | [ERP-342](https://garridomateosys.atlassian.net/browse/ERP-342) |
| CU origen | CU-18-AUT |
| Tipo | Integración |
| Estado | Borrador |
| Autor | Codex para Yaco Recroa |
| Revisor | Pendiente |
| Fecha | 2026-12-17 |

## TL;DR

Este borrador estima el recorrido síncrono de PA-1. Si cambia la decisión se revisarán las tareas antes de aprobar. El diseño tiene riesgo 2 y la implementación riesgo 3 por identidad, concurrencia, posibles datos persistentes e importes.

## 1. Resumen del enfoque

Preparar las asignaciones comerciales antes de activar el registro doble. Mantener Mercantil operativo durante la transición y probar el recorrido real desde el handler. Separar el despliegue de datos solo si necesita carga previa.

## 2. Antes de implementar

- [ ] Resolver PA-1 a PA-4 y SUP-1 en la spec. Registrar la decisión de plazo y los límites medidos de extremo a extremo. Si se aprueba la excepción, incorporar el ADR al PR de diseño.
- [ ] Confirmar con ERP-344 el formato InfoAuto para el vehículo de prueba y revisar los ejemplos de importes de ERP-341. Acordar por separado cualquier cambio de alcance.
- [ ] Obtener revisión y aprobación humana de spec y plan, mergear el diseño y recién entonces abrir las ramas de implementación desde origin/main.

## 3. Rebanadas (PRs)

| Orden | Objetivo verificable | Dependencia |
|---|---|---|
| R-1 condicional | Si hay que persistir asignaciones, permitir la carga controlada y lectura aislada sin cambiar el comportamiento de cotizar | PA-2 y PA-3 aprobadas |
| R-2 | Cotizar el mismo riesgo con ambos proveedores para el PAS autenticado, preservando resultados parciales | Fuente disponible y validada, R-1 si aplica |

Una rama y worktree por rebanada. Si se reutiliza una fuente existente, integrar su lectura en R-2 y omitir R-1.

## 4. Tareas

Rutas relativas a `supabase/functions/cotizar/` salvo indicación contraria.

### Fase 1 – Resolver la identidad comercial

- [ ] **T-1 – Preparar la fuente si corresponde** (R-1, CA-3, RN-1). Tras PA-2, versionar en `supabase/migrations/` la asociación aprobada y sus políticas. Agregar pruebas en `supabase/tests/`. Reconstruir en local y probar duplicados, referencias cruzadas, lectura ajena y escritura por PAS. Verificar que el esquema previo siga funcionando sin asignaciones.
- [ ] **T-2 – Resolver el PAS por petición** (R-2, CA-3, RN-1). Tras validar la fuente, conectar `handler.ts` a un resolver inyectable en `codigos_productor.ts` (nuevo). En `handler.test.ts` probar dos sesiones simultáneas, intento de suplantación en el cuerpo, falta de convenio y error técnico. Verificar cero llamadas externas para identidades inválidas.

### Fase 2 – Integrar las compañías

- [ ] **T-3 – Inyectar los códigos** (R-2, tras T-2, CA-3, RN-1 y RN-3). Adaptar `acl/mappers/prov_mercantil_andina.ts`, `prov_sancor_seguros.ts` y sus respectivos `_test.ts`. Inspeccionar solicitudes sintéticas de dos PAS, comprobar el organizador y descartar cualquier sustitución por credenciales fijas. Contrastar moneda, período e importe con ejemplos validados en PA-4.
- [ ] **T-4 – Registrar ambos adaptadores** (R-2, tras T-3, CA-1 y CA-2, RN-2). En `handler.ts` actualizar la fábrica por defecto y nombrar el plazo según la decisión aprobada. Probar en `handler.test.ts` y `orquestador.test.ts` el registro real con transporte simulado. Para 25 s, simular Mercantil a 2 s y Sancor a 19 s, luego Sancor a 26 s. Esperar ambos en el primer caso y solo Mercantil con fallo de Sancor en el segundo. Invertir los proveedores y probar doble fallo y GSS-500-003 sin segundo intento.

### Fase 3 – Verificar el recorrido completo

- [ ] **T-5 – Verificar el endpoint** (R-2, tras T-4, CA-1 a CA-3). Revisar `e2e_fanout.ts` y `e2e_auth_local.ts`. Probar desde POST /cotizar con sesión de prueba. Una llamada directa al adaptador no cubre CA-2. Solo con autorización explícita, medir en preproducción con el mismo PAS, registrar duración total y por compañía, cantidad de planes y fallos sin tokens, códigos ni cuerpos.

## 5. Trazabilidad con la spec

| Criterio | Tareas | Evidencia |
|---|---|---|
| CA-1 | T-4, T-5 | ADR o Jira, reloj controlado y tiempos observados |
| CA-2 | T-4, T-5 | Registro por defecto y planes de Sancor en preproducción |
| CA-3 | T-1 si aplica, T-2, T-3, T-5 | Aislamiento, solicitudes sintéticas y PAS común verificado |

## 6. Riesgos y puntos de atención

No activar R-2 si faltan asignaciones de Mercantil necesarias para conservar el servicio. Si falla el alta, desactivar Sancor conservando la resolución por PAS. Evitar volver a códigos compartidos. Cualquier intervención en producción queda a cargo de una persona.

## 7. Validación final

- [ ] Ejecutar las suites locales de handler, orquestador y ambos adaptadores según la [política de evidencia](../../politica-evidencia.md). Si hay migración, incluir permisos y actualización sobre datos previos.
- [ ] Comprobar que la respuesta conserva planes válidos, excluye secretos y no presenta errores como ofertas. Revisar las diferencias de período antes de exponer precios.
- [ ] Adjuntar evidencia reproducible al PR y actualizar Jira. Mantener CA-2 pendiente si falta la prueba autorizada. Verificar CI y aprobaciones antes del merge humano.

## 8. Bitácora de ejecución

2026-12-17 · Borrador condicional. Ninguna tarea de implementación ejecutada.
