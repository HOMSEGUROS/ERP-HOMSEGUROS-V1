# Spec de cotización Automotor con Sancor y Mercantil (ERP-342)

| Campo | Valor |
|---|---|
| US | [ERP-342](https://garridomateosys.atlassian.net/browse/ERP-342) · antecedentes ERP-341 y ERP-330 · relacionado ERP-344 |
| CU origen | [CU-18-AUT](../../casos-de-uso/lista-casos-de-uso-HOM-ERP.md) |
| Tipo | Integración |
| Estado | Borrador |
| Autor | Codex para Yaco Recroa |
| Revisor | Pendiente |
| Fecha | 2026-12-17 |

## TL;DR

Proponemos consultar ambas compañías en paralelo para el mismo PAS y riesgo.
El camino más corto reutiliza los 25 s actuales de Automotor, sujeto a una excepción aprobada al ADR-004.
Antes del alta hay que resolver los códigos por PAS y verificar qué importes se pueden comparar.
El [plan preliminar](plan.md) depende de esas decisiones.

## 1. Contexto y objetivo

En f4acf1b, Sancor tiene adaptador y [conexión medida](../../integraciones/sancor-automotor-conexion-medida.md). Según ERP-342, una consulta directa demora 18–20 s. Falta demostrar el recorrido completo desde el PAS autenticado. Las pruebas existentes usan productores diferentes.

## 2. Alcance

Incluye resolver la identidad comercial para ambas compañías, decidir el plazo y habilitar Sancor en Automotor con resultados parciales. Aplica el [checklist de integración](../../integracion-proveedores-api.md).

Quedan fuera emisión, producción, gestiones por SOLHDG, preguntas de la sección 9 de ERP-341 y obtención del código de Frano en Mercantil. ERP-344 verifica el formato InfoAuto. No introducir relleno de dígitos por inferencia.

El ticket cubre el hub. En la app, `front/src/lib/cotizar/resultado.ts` solo nombra a Mercantil y `comparacion.ts` usa esa lista para carga y ausencia de planes. Para completar la experiencia hay que acordar el alcance de UI y revisar Figma para carga, éxito, fallos parciales y falta de resultados en móvil y escritorio.

## 3. Componentes afectados

Rutas bajo `supabase/functions/`.

| Componente | Responsabilidad |
|---|---|
| `_shared/auth.ts` | Conservar la validación de PAS activo y usar el usuario devuelto |
| `cotizar/handler.ts` | Resolver códigos tras validar la solicitud y construir adaptadores por petición |
| `cotizar/acl/mappers/prov_mercantil_andina.ts` y `prov_sancor_seguros.ts` | Traducir los códigos al contrato de cada proveedor |
| `cotizar/servicio.ts` y `cotizar/orquestador.ts` | Mantener el contrato canónico, la cancelación y los resultados parciales |

## 4. Diseño

### 4.1 Flujo

1. Validar sesión, PAS activo y cuerpo como hoy. Usar `acceso.usuarioId` para resolver el productor y su organización en servidor.
2. Buscar las asignaciones de ese PAS. Crear el contexto de cada compañía por petición, sin estado mutable compartido ni códigos enviados por el navegador.
3. En la variante síncrona propuesta, generalizar `aclsAutomotorPorDefecto` a `IProveedorACL[]`. Ejecutar ambas consultas en paralelo con la misma solicitud y señal de cancelación.
4. Devolver una sola respuesta al completarse ambas o vencer el plazo. Un resultado rápido puede esperar al lento. Esta variante no entrega planes progresivamente.

### 4.3 Modelo de datos

La matrícula SSN de `productor` identifica al PAS ante la autoridad. Cada aseguradora asigna códigos comerciales propios. Propuesta pendiente de PA-2 y PA-3, con una asociación vigente inequívoca por organización, PAS y aseguradora. Mercantil requiere `productorId` y Sancor el par `prodProducerCode` y `upperProducerCode`. Validar formato en cada adaptador. Mantener credenciales fuera de la asociación.

Si se elige PostgreSQL, definir migración aditiva, integridad entre organización y productor, unicidad, RLS y permisos mínimos. Impedir que un PAS lea o modifique códigos ajenos o se autoasigne códigos. Verificar quién carga los datos antes de retirar la configuración fija.

### 4.4 Contratos

Conservar `POST /cotizar`, solicitud vigente y respuesta HTTP 200 con `CotizacionCanonica[]` para resultados del fan-out. Conservar 400, 401 y 403 actuales. Cada plan mantiene su proveedor, moneda, importe y cobertura. No exponer secretos, códigos comerciales ni respuestas crudas.

[ADR-004](../../ADRs/ADR-004.md) define 4 s por compañía. El handler actual inyecta 25 s en un temporizador común. Proponemos mantener 25 s solo para el fan-out de Automotor sin reiniciar el reloj entre token, localidad y cotización. Autenticación y resolución previa quedan fuera de ese reloj. Medir también la duración completa y comprobar límites de cliente y plataforma. Documentar la excepción en un ADR antes del alta. Si se mantienen 4 s, exigir una variante medida que entre en plazo o rediseñar el flujo asíncrono con contrato y estados propios.

## 5. Reglas de negocio

- RN-1. Cada consulta debe usar al mismo PAS con los códigos que le correspondan en esa compañía.
- RN-2. Una compañía lenta o fallida conserva los planes válidos de la otra (CU-18 y ADR-004).
- RN-3. Solo presentar como comparables precios reales del mismo período, concepto y moneda. Ver PA-4.

## 6. Casos borde y manejo de errores

| Escenario | Comportamiento propuesto |
|---|---|
| Falta una asignación o hay ambigüedad | Omitir HTTP para esa compañía y devolver su resultado no disponible. Mantener la otra (PA-3) |
| Falla la consulta de identidad | Impedir llamadas sin identidad verificada. Distinguir error técnico de ausencia de convenio |
| Sancor devuelve GSS-500-003 a los 17 s | Conservar Mercantil sin reintento automático por ese error. Mantener la renovación de token dentro del plazo |
| Vence el plazo o ambas fallan | Cancelar pendientes, conservar resultados completos y representar cada fallo sin ofrecer una prima cero |
| Llegan solicitudes simultáneas | Aislar códigos y señales por solicitud, incluso entre PAS de la misma organización |

## 7. Criterios de aceptación verificables

| ID | Evidencia de cierre de ERP-342 |
|---|---|
| CA-1 | Decisión escrita en Jira o ADR y prueba de reloj que demuestre el plazo elegido, cancelación y preservación del resultado parcial |
| CA-2 | Si se elige sincronía, el registro por defecto incluye Sancor y una prueba autorizada de POST /cotizar en preproducción devuelve planes de Sancor dentro del plazo. Registrar tiempos y proveedores sin datos personales |
| CA-3 | Para dos PAS distintos, capturar en dobles HTTP los códigos correctos de ambas compañías, incluso en paralelo. Probar aislamiento entre organizaciones y ausencia de sustitución por valores fijos |

## 8. Decisiones descartadas

Un código global por compañía mezcla carteras. Un segundo intento de 18 s tras un error a los 17 s excede 25 s. Ampliar el plazo de todos los ramos carece de evidencia.

## 9. Supuestos

SUP-1. Falta confirmar que existe un PAS habilitado en ambas preproducciones y que sus códigos son compatibles con las credenciales del canal. Sin ese dato queda pendiente la prueba conjunta.

## 10. Preguntas abiertas

- PA-1. ¿Se acepta la espera síncrona de hasta 25 s de fan-out para Automotor, con ADR, o se requiere entrega progresiva?
- PA-2. ¿Qué fuente autorizada mantiene los códigos y quién valida el par productor/organizador? ¿Hay más de un convenio vigente por PAS y compañía?
- PA-3. ¿Se permite cotizar con una sola compañía si falta el código de la otra? ¿Cómo se distingue esa situación de un fallo del servicio?
- PA-4. Mercantil usa `desglose.total.premio` y Sancor `quotaPremiumMonthly ?? premium ?? 0`. ¿Qué período y concepto representa cada campo? Verificar con contratos y ejemplos antes de habilitar comparación. Si exige cambiar el contrato o la UI, acordar alcance aparte.

## 11. Historial de cambios

2026-12-17 · Primer borrador basado en ERP-342 y f4acf1b. Sin decisiones aprobadas.
