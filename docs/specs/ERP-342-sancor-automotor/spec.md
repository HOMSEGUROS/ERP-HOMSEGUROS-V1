# Spec de cotización Automotor con Sancor y Mercantil (ERP-342)

| Campo | Valor |
|---|---|
| US | [ERP-342](https://garridomateosys.atlassian.net/browse/ERP-342) · antecedentes ERP-341 y ERP-330 · relacionado ERP-344 |
| CU origen | [CU-18-AUT](../../casos-de-uso/lista-casos-de-uso-HOM-ERP.md) |
| Tipo | Integración |
| Estado | Aprobada · ampliación R-3 por Yaco Recroa el 2026-12-22 |
| Autor | Codex para Yaco Recroa |
| Revisor | Nombre sin registrar. Aprobación confirmada por Yaco Recroa el 2026-12-18 |
| Fecha | 2026-12-17 |

## TL;DR

R-1 y R-2 están integradas en main. R-3 completa el recorrido desde el formulario hasta la comparación con una sola consulta por riesgo y conductor.
Automotor conserva los 25 s compartidos según [ADR-018](../../ADRs/ADR-018.md), en revisión.
Antes del alta hay que resolver los códigos por PAS y verificar qué importes se pueden comparar.
El [plan](plan.md) separa la verificación local del alta real de Sancor, pendiente de PA-4 y SUP-1.

## 1. Contexto y objetivo

En f4acf1b, Sancor tiene adaptador y [conexión medida](../../integraciones/sancor-automotor-conexion-medida.md). Según ERP-342, una consulta directa demora 18–20 s. Falta demostrar el recorrido completo desde el PAS autenticado. Las pruebas existentes usan productores diferentes.

## 2. Alcance

Incluye resolver la identidad comercial para ambas compañías, aplicar el plazo compartido y habilitar Sancor en Automotor con resultados parciales. Aplica el [checklist de integración](../../integracion-proveedores-api.md).

Quedan fuera emisión, producción, gestiones por SOLHDG, preguntas de la sección 9 de ERP-341 y obtención del código de Frano en Mercantil. ERP-344 verifica el formato InfoAuto. No introducir relleno de dígitos por inferencia.

R-3 amplía ERP-342 al formulario Automotor y al comparador en móvil y escritorio. Incluye adaptar la validación del contrato según PA-6. No agrega persistencia del conductor, nuevos proveedores ni cambios al PDF. Las pruebas sintéticas de interfaz no cierran CA-2.

## 3. Componentes afectados

En el frontend, `front/src/components/cotizar/` contiene el formulario y la comparación. Las interfaces y validaciones están en `front/src/lib/cotizar/`. El servidor conserva la sesión y resuelve los convenios sin aceptar códigos del navegador.

Rutas del hub bajo `supabase/functions/`.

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
3. Generalizar `aclsAutomotorPorDefecto` a `IProveedorACL[]`. Ejecutar ambas consultas en paralelo con la misma solicitud y señal de cancelación.
4. Devolver una sola respuesta al completarse ambas o vencer el plazo. Un resultado rápido puede esperar al lento. Esta variante no entrega planes progresivamente.

### 4.2 Pantallas y estados

R-3 en Figma. [DNI opcional en móvil](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-81), [DNI en escritorio](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-151), [DNI inválido](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-729) y [Sancor sin convenio](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-1053). El plan enlaza las 28 variantes.

Referencias de [vehículo](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=454-151) y [comparador](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=212-4274). Ver el mapa móvil y escritorio en el plan.

1. PA-6. En el formulario agregar «DNI del conductor (opcional)» y aclarar «Sancor necesita este dato para cotizar». Dejar vacío al iniciar. No copiar automáticamente el documento del cliente. Normalizar los puntos y validar 7 u 8 dígitos, como en el formulario de cliente. Si se ingresó un valor inválido, mostrar el error junto al campo y permitir corregirlo o vaciarlo.
2. La ausencia de DNI, InfoAuto o suma asegurada válida impide cotizar con Sancor. Conservar la consulta de Mercantil cuando corresponda. Mantener la validación actual de los demás datos. Un vehículo ingresado manualmente sin InfoAuto debe poder seguir el flujo de Mercantil.
3. Durante la consulta mostrar las tarjetas de Mercantil Andina y Sancor Seguros como pendientes, sin prometer que el PAS tiene convenio. Al recibir la respuesta, agrupar los planes por proveedor y conservar la selección y el orden vigentes de ERP-104. Evitar mostrar el identificador técnico de Sancor.
4. Si falta convenio, mostrar «Compañía no habilitada». Si falta un dato, indicar cuál y permitir volver al formulario. Si la API solo indica «vehículo no encontrado», no atribuirlo a la falta de InfoAuto sin comprobar el dato enviado. Distinguir falta de respuesta, indisponibilidad y error general. Conservar los planes válidos de la otra compañía. Si ninguna cotiza, mantener el estado vacío y el reintento explícito de ERP-104.
5. Conservar el DNI solo en memoria del flujo, separado del vehículo que se envía a la propuesta. No incluirlo en URLs, almacenamiento persistente, registros, analítica ni PDF. Al cambiar cliente o ramo, descartarlo. Al modificar el conductor, invalidar resultado, selección y propuesta asociados al riesgo anterior. Ignorar respuestas tardías y evitar llamadas duplicadas por montaje o doble clic.

### 4.3 Modelo de datos

La matrícula SSN de `productor` identifica al PAS ante la autoridad. Cada aseguradora asigna códigos comerciales propios. Guardar los códigos en PostgreSQL de Supabase. Resolver una asociación vigente inequívoca por organización, PAS y aseguradora. Mercantil requiere `productorId` y Sancor el par `prodProducerCode` y `upperProducerCode`. Validar formato en cada adaptador. Mantener credenciales fuera de la asociación.

Definir migración aditiva, integridad entre organización y productor, unicidad, RLS y permisos mínimos. Impedir que un PAS lea o modifique códigos ajenos o se autoasigne códigos. Administrativos y directivos validan y cargan los códigos de su organización. El PAS solo puede consultar los propios. Se admite un único convenio activo por PAS y aseguradora.

Para R-1, vincular el convenio a `productor.id` (UUID) y `aseguradora.id`. Comprobar la organización del productor contra `usuario.organizacion` y la del actor autenticado en servidor. La organización es texto en el esquema actual. Una cadena vacía no acredita pertenencia. Verificar tanto la fila anterior como la resultante al cambiar una asignación para impedir transferencias entre organizaciones. La base debe garantizar la unicidad incluso ante altas simultáneas.

Auditoría. Cada alta, cambio y baja de un convenio deja una fila append-only en `convenio_productor_historial` con convenio, organización, operación, actor (`auth.uid()`), instante y estado anterior y posterior. La escribe un trigger. Ninguna sesión puede insertar, modificar ni borrar. Administrativo y directivo activos leen el historial de su organización. El PAS no lo lee. El actor es nulo si el cambio no viene de una sesión. El historial no tiene claves foráneas, para sobrevivir a cualquier borrado. Un UPDATE sin cambios reales no genera fila. El convenio suma `created_at` y `updated_at` como el resto del esquema.

### 4.4 Contratos

Conservar `POST /cotizar`, solicitud vigente y respuesta HTTP 200 con `CotizacionCanonica[]` para resultados del fan-out. Conservar 400, 401 y 403 actuales. Cada plan mantiene su proveedor, moneda, importe y cobertura. No exponer secretos, códigos comerciales ni respuestas crudas.

[ADR-004](../../ADRs/ADR-004.md) define 4 s por compañía. El handler actual inyecta 25 s en un temporizador común. Mantener 25 s solo para el fan-out de Automotor sin reiniciar el reloj entre token, localidad y cotización. Autenticación y resolución previa quedan fuera de ese reloj. Medir también la duración completa y comprobar límites de cliente y plataforma. Ver [ADR-018](../../ADRs/ADR-018.md).

El handler consulta PostgREST con el JWT del PAS, filtra por su UUID y convenios activos y lee `aseguradora.codigo` mediante la FK. La política adicional de catálogo limita esta lectura a compañías con convenio propio activo. Se requieren los códigos de catálogo `prov_mercantil_andina` y `prov_sancor_seguros`. No se infieren por nombre ni por posición. Las credenciales del canal siguen en servidor. La cotización nunca sustituye códigos ausentes por las variables de las sondas directas.

2026-12-22 · Cada adaptador recibe un convenio por solicitud con el código de productor y, para Sancor, el de organizador. La configuración del canal conserva las credenciales y los parámetros técnicos. Comisión y bonificación de Mercantil siguen en la configuración. Al construir el cuerpo de cada consulta se combinan los datos del riesgo, el convenio y solo los parámetros necesarios del canal. Vehículos puede leer la configuración de Mercantil sin código de productor.

Antes de desplegar, verificar las asignaciones de Mercantil para cada PAS. La ausencia de convenio lo deja sin ofertas de esa compañía. Para proteger PA-4, R-2 propone `SANCOR_CUOTA_VERIFICADA=false` por defecto. Con ese valor se omite la consulta de Sancor. Autorizar el cambio solo tras conciliar conceptos, impuestos, moneda, período, localidad y riesgo. Los tests habilitan el canal únicamente con datos sintéticos. Un plan anual sin cuota mensual válida se descarta. Resolver el origen autorizado de `conductor.dni` antes de usar el formulario actual, que no lo envía. El contrato actual también requiere fecha de nacimiento si se incluye conductor.

R-3 acepta en Automotor `conductor: { dni }` y conservar la compatibilidad de los pedidos actuales con fecha. Sin DNI, omitir el objeto entero. La acción de servidor revalida y arma una lista explícita de campos. El handler sigue rechazando propiedades desconocidas y datos inválidos. Mantener la fecha obligatoria en Hogar. Ver la enmienda a ADR-007.

## 5. Reglas de negocio

- RN-1. Cada consulta debe usar al mismo PAS con los códigos que le correspondan en esa compañía.
- RN-2. Una compañía lenta o fallida conserva los planes válidos de la otra (CU-18 y ADR-004).
- RN-3. Solo presentar como comparables precios reales del mismo período, concepto y moneda. Ver PA-4.

## 6. Casos borde y manejo de errores

| Escenario | Comportamiento |
|---|---|
| Falta una asignación o hay ambigüedad | Omitir HTTP para esa compañía y devolver su resultado no disponible. Consultar solo las habilitadas. Sin convenios, terminar sin llamadas externas |
| Falla la consulta de identidad | Impedir llamadas sin identidad verificada. Distinguir error técnico de ausencia de convenio |
| Sancor devuelve GSS-500-003 a los 17 s | Conservar Mercantil sin reintento automático por ese error. Mantener la renovación de token dentro del plazo |
| Vence el plazo o ambas fallan | Cancelar pendientes, conservar resultados completos y representar cada fallo sin ofrecer una prima cero |
| Llegan solicitudes simultáneas | Aislar códigos y señales por solicitud, incluso entre PAS de la misma organización |

## 7. Criterios de aceptación verificables

| ID | Evidencia de cierre de ERP-342 |
|---|---|
| CA-1 | Decisión escrita en Jira o ADR y prueba de reloj que demuestre el plazo elegido, cancelación y preservación del resultado parcial |
| CA-2 | El registro por defecto incluye Sancor y una prueba autorizada de POST /cotizar en preproducción devuelve planes de Sancor dentro del plazo. Registrar tiempos y proveedores sin datos personales |
| CA-3 | Para dos PAS distintos, capturar en dobles HTTP los códigos correctos de ambas compañías, incluso en paralelo. Probar aislamiento entre organizaciones y ausencia de sustitución por valores fijos |
| CA-4 | Con datos sintéticos completos, una acción del PAS dispara un único POST. Ambas compañías se identifican por nombre y muestran planes seleccionables, sin duplicados. |
| CA-5 | Sin DNI o sin convenio, Sancor no recibe llamadas y Mercantil puede devolver planes. Un DNI inválido no sale del formulario y se rechaza también en servidor. Hogar mantiene su contrato. |
| CA-6 | Sin InfoAuto, sin suma válida, con fallo parcial, con plazo vencido o sin planes se muestra el estado pertinente. Los errores, estimados y precios cero nunca se seleccionan. |
| CA-7 | Cambiar conductor invalida los resultados previos. Cambiar cliente o ramo limpia sus datos. Una respuesta anterior no reemplaza la vigente. El DNI del conductor no llega a la propuesta ni a la persistencia. |
| CA-8 | En móvil y escritorio se verifican carga, resultados, fallas, reintento, caducidad y navegación con teclado. La prueba aislada no contacta aseguradoras. |

## 8. Decisiones descartadas

Un código global por compañía mezcla carteras. Un segundo intento de 18 s tras un error a los 17 s excede 25 s. Ampliar el plazo de todos los ramos carece de evidencia.

## 9. Supuestos

SUP-1. Yaco confirmó que no se dispone de los códigos del mismo PAS en ambas preproducciones. La verificación local usa datos sintéticos. Quedan pendientes el par real, su compatibilidad con las credenciales del canal y la prueba conjunta.

## 10. Preguntas abiertas

PA-1 resuelta. Respuesta conjunta al terminar la última compañía habilitada o al vencer los 25 s compartidos.

PA-2 resuelta por Yaco. Ver permisos y unicidad en la sección 4.3.

- PA-5. ¿Qué es la organización? ¿Es HOM mismo, un subgrupo de HOM u otra entidad distinta? ¿Puede haber más de una? Hoy es un texto libre en `usuario`. R-1 la usa como frontera de aislamiento sin resolver esto. La respuesta se investiga en un ticket aparte y puede cambiar la clave de aislamiento.

PA-3. En R-2 se propone usar el campo canónico `error` con «compañía no habilitada» cuando no hay convenio. No se consulta ese canal. Un convenio ambiguo, inválido o un canal deshabilitado devuelve «proveedor no disponible». Ante un fallo de lectura o una identidad no verificable se responde 503 `CONVENIOS_NO_DISPONIBLES` sin contactar aseguradoras.

- PA-4. Mercantil solicita un mes de vigencia y usa `desglose.total.premio`. La [prueba de Sancor](../../integraciones/sancor-automotor-conexion-medida.md) distingue cuota mensual y prima de la vigencia anual. ¿Incluyen los mismos conceptos e impuestos? Verificar antes de comparar. Si falta la cuota mensual, impedir que el fallback a `premium` anual o cero se muestre como precio mensual. Acordar cualquier cambio de contrato o UI por separado.

- PA-6 resuelta. Se acordó pedir solo DNI en Automotor porque el adaptador de Sancor no usa la fecha. Mantener el contrato actual pidiendo ambos datos evita modificar ADR-007, pero recopila un dato adicional. Reutilizar automáticamente el documento del cliente confundiría dos roles que pueden corresponder a personas distintas.
- PA-7. Yaco aprobó los 28 frames de R-3 el 2026-12-22. Yaco Recroa aprobó el plan de implementación el 2026-12-22. La aprobación de la spec incluye CA-4 a CA-8.

## 11. Historial de cambios

2026-12-17 · Borrador inicial sobre f4acf1b. Yaco confirmó sincronía, plazo, almacenamiento por PAS y compañía, consulta según convenios y verificación de precios. Pendiente revisión del diseño completo.

2026-12-18 · Se registra la decisión de permisos y convenio único para R-1.

2026-12-18 · Yaco Recroa confirma la aprobación de la spec. Las verificaciones funcionales siguen pendientes.

2026-12-19 · Yaco pide auditoría de los convenios y abrir una investigación sobre qué es la organización (PA-5). R-1 agrega `convenio_productor_historial`, `created_at` y `updated_at`.

2026-12-18 · R-1 usa baja lógica mediante `activo`. Un cambio de PAS o aseguradora requiere desactivar el convenio anterior y crear otro. La clave foránea compuesta impide cambiar la organización de un PAS con convenios existentes, incluso inactivos. Una transferencia de cartera requerirá resolver esas referencias explícitamente. No se precargan códigos ni credenciales.

2026-12-20 · R-2 local en revisión. La activación real, la prueba conjunta y la adaptación de interfaz siguen pendientes.

2026-12-22 · Ampliación propuesta para R-3 tras integrar #125. Sin cambios en la aprobación de R-1 y R-2.

2026-12-22 · Yaco Recroa aprobó la ampliación de la spec de R-3 en el chat. El DNI opcional se solicita por separado. No se presupone que el cliente conduzca. La aprobación del plan y de los frames se registra por separado.

2026-12-22 · Diseños de R-3 aprobados y ubicados en Alta fidelidad y Wireframes · PAS. En «Listo», Mercantil y Sancor usan el mismo patrón de tarjeta. La opción destacada depende del precio entre los planes marcados.
