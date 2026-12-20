# Spec: Registrar la póliza emitida (ERP-100)

| | |
|---|---|
| **US** | ERP-100 · https://garridomateosys.atlassian.net/browse/ERP-100 |
| **Épica** | ERP-238 · Multicotizador |
| **CU origen** | CU-16 `docs/casos-de-uso/PAS/multicotizador/CU-16-Multicotizador_Registrar_Poliza_Emitida.md` · CU-05d `docs/casos-de-uso/PAS/pendientes/CU-05d-Pendientes_Aviso_Cotizacion_Enviada.md` |
| **Tipo** | Pantalla/UI · Datos/backend |
| **Estado** | Borrador |
| **Autor** | Mateo Garrido con IA |
| **Revisor** | pendiente |
| **Fecha** | 2026-12-20 |
| **Figma** | Archivo `dqM3vmFc3i8F3FyKIqiXvD`. Mateo confirmó el 2026-12-20 los wireframes y la alta fidelidad del formulario de póliza emitida (PA-8). Wireframe móvil `336:3`, error `336:111`, duplicado `336:225`, guardado `336:336`, cancelación `336:411`. Wireframe escritorio `336:475`, error `336:596`, duplicado `336:723`, guardado `336:847`, cancelación `336:935`. Alta fidelidad móvil `333:5134`, error `333:5230`, duplicado `333:5329`, guardado `333:5428`, cancelación `333:5487`. Alta fidelidad escritorio `334:5392`, error `334:5516`, duplicado `334:5643`, guardado `334:5770`, cancelación `334:5856`. El aviso de Pendientes sigue en wireframe móvil `41:268`, escritorio `80:469`; alta fidelidad móvil `48:297`, escritorio `80:1559`. |

## TL;DR

- Esta spec está en Borrador. No autoriza implementación, migración ni cambio de esquema.
- Decisión ya confirmada: «Dar de alta» abre `/pendientes/form-confirmacion/[id]`, y ese `[id]` es `aviso.id`. `poliza.id` no identifica esa ruta.
- Mateo corrigió el 2026-12-20 el modelo de identidad: el id es `RAMO-XXXXXXXX`. `RAMO` es el código de ramo, de 2 o 3 letras mayúsculas. Ejemplos: `AU-XXXXXXXX` y `ART-XXXXXXXX`. Los 8 dígitos enumeran las cotizaciones, se incrementan por ramo y van de `00000000` a `99999999`. Se descarta el contador de 3 letras `AAA` / `AAB`. `numero_poliza` lo carga el PAS con el número que asignó la compañía.
- Confirmado el 2026-12-20: el id se asigna en CU-14, al enviar la propuesta, y se guarda en la tabla `cotizacion`, con clave primaria `id` = `RAMO-XXXXXXXX`. En el alta, `poliza.id` usa ese mismo valor. Nada de esto está aplicado: hoy `poliza.id` es `INTEGER` y la tabla `cotizacion` no existe.
- Confirmado el 2026-12-20: el aviso Cotización enviada se publica sin póliza. Lleva `aviso.id_cotizacion` hacia `cotizacion.id`. Mientras está pendiente, `id_poliza` queda vacío y la tarjeta muestra el id de la cotización. Los otros tipos de aviso siguen exigiendo `id_poliza`. Nada de esto está aplicado.
- Confirmado el 2026-12-20: las pólizas que hoy tienen `poliza.id` entero se reasignan a `RAMO-XXXXXXXX`. El prefijo es el `tipo` actual. Dentro de cada ramo, el contador sigue el id entero ascendente y empieza en `00000000`. Esas pólizas no generan fila en `cotizacion`. La siguiente cotización nueva de ese ramo sigue después del último número asignado. `numero_poliza` no cambia. Nada de esto está aplicado.
- Confirmado el 2026-12-20: `numero_poliza` son exactamente 7 dígitos numéricos. El PAS los ingresa al dar de alta la cotización y convertirla en póliza vigente. Mateo indicó que esa es la convención de las APIs de los proveedores. Esa justificación no quedó verificada: los ejemplos de Mercantil usan 8 y 9 dígitos, Sancor declara `officialNumber` como entero sin tope de 7, y Zurich declara `NumeroPolizaAS` como texto sin largo. Los valores locales actuales no son 7 dígitos y esta confirmación no los reescribe. Nada de esto está aplicado.
- Confirmado el 2026-12-20: cuando un ramo llega a `99999999`, el envío siguiente se rechaza. No se asigna un id nuevo, la propuesta sigue Generada y no se publica el aviso. No hay reinicio ni cambio de prefijo. Nada de esto está aplicado.
- Confirmado el 2026-12-20: `poliza.id`, `cotizacion.id` y las FK que guardan ese id usan `VARCHAR(12)`. El valor cumple 2 o 3 letras mayúsculas, un guion y 8 dígitos. El prefijo es el código de ramo. `CHAR(12)` se descarta porque PostgreSQL rellena con espacios los valores de 11 caracteres. Hoy `poliza.id` sigue siendo `INTEGER`. Nada de esto está aplicado. PA-11 sigue abierta: si Comercio pasa de `CC` a `COM`, falta decidir si el prefijo queda `CC` o pasa a `COM`.
- Confirmado el 2026-12-20: el `[id]` de `/cotizar/ramo/[id]` es `cotizacion.id`. Antes del envío esa ruta no se abre con ese id. Si el id no es de una cotización de ese PAS, la ruta no se abre. La pantalla sigue fuera de esta spec. La ruta del alta sigue siendo `/pendientes/form-confirmacion/[id]` con `aviso.id`. Nada de esto está implementado.
- Confirmado el 2026-12-20: si el primer endoso queda `pagado=true`, `fecha_prox_pago` se corre tantos meses calendario como meses entre `fecha_inicio` y `fecha_fin`, divididos por `cuotas`. Se conserva el día DD de la fecha que cargó el PAS. Si ese DD no existe en el mes destino, se usa el último día de ese mes. Si `pagado=false`, no se corre. Si la división no da un número entero de meses, no se guarda. Con vigencia de 12 meses y 12 cuotas, el salto es de 1 mes. Nada de esto está implementado. Los comentarios de `sql/schema/schema.sql` y el criterio de Jira ERP-100 siguen diciendo X días.
- Confirmado el 2026-12-20: si el PAS confirma el alta dos veces, el segundo intento no crea otra póliza. Si el alta ya se guardó, el aviso ya no está pendiente, el formulario no se abre y no se guarda nada. Si el primer guardado falló, el PAS puede reintentar. Si confirma dos veces antes de que termine el primer guardado, la unicidad de compañía, ramo y número rechaza el duplicado y el aviso sale de Pendientes una sola vez. Nada de esto está implementado.
- CU-16 SUP_2 a SUP_8 siguen abiertos. PA-8 y PA-9 quedan cerradas.
- Confirmado el 2026-12-20: el bloqueo de ERP-99 no se levanta. Primero se trabajan las historias en Por hacer de la cadena, en este orden: ERP-95, ERP-98, ERP-99 y después ERP-100. ERP-100 bloquea ERP-86, ERP-106 y ERP-108.
- Riesgo de un cambio futuro de `poliza.id`: nivel 3. Esta spec no lo ejecuta.

## 1. Contexto y objetivo

El PAS registra en el ERP la póliza que la compañía ya emitió, después de que el cliente aceptó la propuesta. CU-16 describe el alta. CU-05d describe el aviso Cotización enviada desde el que se entra. La compañía conserva la póliza legal; el ERP guarda la copia operativa.

**Objetivo:** dejar escrito el diseño del alta de la póliza emitida, con las decisiones ya confirmadas y con los huecos que impiden aprobar la spec.

## 2. Alcance

**Dentro:**

- El formulario de confirmación del alta en `/pendientes/form-confirmacion/[id]`, con `[id]` igual a `aviso.id`.
- Los campos que CU-16 paso 4 y Jira ERP-100 ya piden al PAS.
- La validación de obligatorios y la unicidad compañía + ramo + número.
- El guardado en una transacción de la póliza vigente y del primer endoso, el pase del cliente a `activa=true` y la salida del aviso de Pendientes.
- El modelo de identidad que Mateo indicó para la cotización y la póliza, registrado como decisión de diseño todavía no aplicada.

**Fuera de alcance:**

- Ejecutar la migración de `poliza.id` o cualquier cambio en `sql/schema/` o `supabase/migrations/`.
- Implementar la pantalla, el menú o la lectura de datos.
- Cerrar SUP_2 a SUP_8 de CU-16.
- Definir la pantalla `/cotizar/ramo/[id]`. El identificador de esa ruta queda cerrado en PA-6.
- La ficha del cliente y el detalle de la póliza (ERP-106, ERP-108), que consumen el alta y no la implementan.
- La carga inicial de pólizas existentes (ERP-110).
- Marcar una propuesta como rechazada o vencida (ERP-99).

## 3. Componentes afectados

Nada de esto está implementado. La tabla nombra el lugar previsto. El plan, cuando la spec esté aprobada, fija los archivos y el orden.

| Qué | Dónde | Cambio |
|---|---|---|
| Pantalla del formulario | `front/src/app/(app)/pendientes/form-confirmacion/[id]/` | nueva, cuando se apruebe. Hoy solo existen `pendientes/page.tsx` y `pendientes/loading.tsx`. |
| Acción «Dar de alta» | Pendientes, aviso Cotización enviada | hoy la bandeja es de solo lectura y no abre el formulario |
| Reglas del alta | `front/src/lib/` | nuevas, sin cliente de base de datos fuera de la implementación autorizada |
| Identidad de póliza | `sql/schema/schema.sql`, `poliza.id` y las FK que lo referencian | hoy `INTEGER`. El cambio a `RAMO-XXXXXXXX` en `VARCHAR(12)` no está aplicado. |
| Aviso | `aviso.id_poliza` y `aviso.id_cotizacion` | hoy `id_poliza` es `INTEGER NOT NULL` hacia `poliza.id`. Lo confirmado, todavía no aplicado: Cotización enviada usa `id_cotizacion` y puede dejar `id_poliza` vacío mientras está pendiente. |

## 4. Diseño

### 4.1 Flujo

1. El PAS abre en Pendientes el aviso Cotización enviada.
2. Elige «Resolver» y «Dar de alta».
3. El sistema abre `/pendientes/form-confirmacion/[id]`, donde `[id]` es `aviso.id`. La ruta exige sesión PAS, aviso de ese PAS, tipo Cotización enviada, aviso todavía pendiente y elección previa de «Dar de alta». Si alguna condición falla, el formulario no se abre y el aviso sigue en Pendientes.
4. El formulario muestra precargada la combinación compañía-cobertura de la propuesta. El PAS completa número de póliza, fecha de inicio, fecha de fin, fecha del próximo pago, número de endoso, importe, medio de cobro A/T/E, si el primer endoso está pagado y las cuotas.
5. El sistema valida obligatorios, que la fecha de fin no sea anterior a la de inicio, que la emisión del endoso no exceda la fecha de fin, y que no exista otra póliza con la misma compañía, el mismo ramo y el mismo número.
6. Si el PAS confirma, una sola transacción guarda la póliza con `vigente=true` y después el primer endoso. Si falla una fila, no persiste ninguna.
7. El cliente pasa a `activa=true`, el aviso sale de Pendientes y se abre la ficha con la póliza nueva.

Línea de tiempo indicada por Mateo el 2026-12-20: cotización → el PAS confirma y da de alta → esa misma identidad pasa a ser la póliza. El número que asignó la compañía lo escribe el PAS en ese formulario. El esquema actual todavía crea la fila `poliza` recién en el guardado, con `id` entero.

### 4.2 Pantallas y estados

| Pantalla / componente | Estados | Comportamiento en mobile | Comportamiento en escritorio |
|---|---|---|---|
| Aviso Cotización enviada | dibujado, con botón «Resolver» | wireframe `41:268`; alta fidelidad `48:297` | wireframe `80:469`; alta fidelidad `80:1559` |
| Formulario de póliza emitida | confirmado el 2026-12-20: formulario, error de validación, duplicado, guardado y cancelación | wireframe `336:3`, `336:111`, `336:225`, `336:336`, `336:411`; alta fidelidad `333:5134`, `333:5230`, `333:5329`, `333:5428`, `333:5487` | wireframe `336:475`, `336:596`, `336:723`, `336:847`, `336:935`; alta fidelidad `334:5392`, `334:5516`, `334:5643`, `334:5770`, `334:5856` |

- Navegación de entrada: Pendientes → aviso → «Resolver» → «Dar de alta» → `/pendientes/form-confirmacion/[id]`.
- Navegación de salida, según CU-16: cancelar deja el aviso en Pendientes; guardar abre la ficha del cliente. La ficha todavía no existe (ERP-106).
- Validaciones de formulario: las de CU-16 paso 5 y flujos 5a y 5b. CU-16 no fija los textos de error. Los textos visibles en los frames confirmados son los del diseño en vigor.
- Referencia de diseño: Mateo confirmó el 2026-12-20 los wireframes y la alta fidelidad del alta, en móvil y en escritorio. La implementación, cuando la spec y el plan estén aprobados, sigue esa alta fidelidad. Cargando y enviando no tienen frame: CU-16 no los nombra. No se implementa ese estado por iniciativa propia.

### 4.3 Modelo de datos

Estado actual, verificado en `sql/schema/schema.sql` y en la migración `supabase/migrations/20261125120000_aviso_lead.sql`:

| Entidad | Campos (tipo) | Relaciones | Notas |
|---|---|---|---|
| `poliza` | `id INTEGER` identity; `numero_poliza VARCHAR(255)`; `tipo CHAR(2)`; fechas; `cuotas`; `vigente` | `id_aseguradora`, `id_asegurado` | PK `poliza.id`. Unicidad legal `UNIQUE (id_aseguradora, tipo, numero_poliza)`. `numero_poliza` no es único por sí solo. |
| `endoso` | `id_poliza INTEGER` | FK a `poliza.id` | El primer endoso se inserta en la misma transacción que la póliza. |
| `poliza_hogar`, `poliza_automotor`, `poliza_consorcio`, `poliza_comercio` | `id INTEGER` | FK `(id, tipo)` a `poliza` | `vehiculo.id` referencia `poliza_automotor.id`. |
| `aviso` | `id UUID`; `id_poliza INTEGER NOT NULL` | FK a `poliza.id` | Hoy el esquema exige `id_poliza` y `avisos_del_productor()` hace `INNER JOIN` con `poliza`. |
| `aviso` (confirmado, no aplicado) | `id_cotizacion VARCHAR(12)` = `RAMO-XXXXXXXX`; `id_poliza` vacío mientras el aviso Cotización enviada está pendiente | `id_cotizacion` → `cotizacion.id` | Los otros tipos de aviso siguen exigiendo `id_poliza`. El listado de Pendientes no exige el join con `poliza` para Cotización enviada. Mientras no hay `numero_poliza`, la tarjeta muestra el id de la cotización. |
| Cotización / propuesta | hoy no hay tabla | — | La cotización en curso vive solo en memoria del navegador (`front/src/lib/cotizar/estado.ts`). CU-12 deja la persistencia de la cotización en curso fuera de la iteración 1. |
| `cotizacion` (confirmada, no creada) | `id VARCHAR(12)` = `RAMO-XXXXXXXX` | PK `cotizacion.id` | Se inserta en CU-14, cuando la propuesta pasa a Enviada. En el alta, `poliza.id` usa ese mismo valor. El resto de columnas no está definido en esta confirmación. |

Modelo de identidad indicado por Mateo el 2026-12-20, todavía no aplicado:

| Rol | Valor indicado | Estado en el esquema |
|---|---|---|
| Identidad interna de la cotización y, después del alta, de la póliza | `RAMO-XXXXXXXX`. `RAMO` es el código de ramo, de 2 o 3 letras mayúsculas. Ejemplos: `AU-00000000` mide 11 caracteres y `ART-00000000` mide 12. El tipo confirmado es `VARCHAR(12)`, con control de formato: 2 o 3 letras mayúsculas, un guion y 8 dígitos. Los 8 dígitos son numéricos, se incrementan por ramo y van de `00000000` a `99999999`. Cada ramo tiene su propia numeración: `AU-00000000` y `HO-00000000` pueden coexistir. Se asigna en CU-14 y se guarda en `cotizacion.id`. En el alta, `poliza.id` usa ese mismo valor. Las pólizas que hoy tienen id entero se reasignan con el mismo formato: prefijo igual al `tipo` actual, contador por ramo en orden del id entero ascendente, desde `00000000`. | No existe. `poliza.id` sigue siendo `INTEGER`. No hay tabla `cotizacion`. Hoy `poliza.tipo` admite `HO`, `AU`, `CO` y `CC`, todos de 2 letras. En la base local hay 8 pólizas: Automotor `1, 3, 4, 6, 7` y Hogar `2, 5, 8`. |
| Número de la compañía | `numero_poliza`: exactamente 7 dígitos numéricos, ingresados por el PAS en el alta, cuando la cotización pasa a póliza vigente | La columna existe como `VARCHAR(255)` y hoy no exige 7 dígitos. No es la PK. Los valores locales actuales no cumplen ese formato y no se reescribieron. |
| Ruta del formulario de alta | `[id]` = `aviso.id` | La ruta no está implementada. `aviso.id` es UUID. |
| Ruta `/cotizar/ramo/[id]` | `[id]` = `cotizacion.id` | Confirmado, no implementado. Antes del envío el id todavía no existe y la ruta no se abre. Si el id no es de una cotización de ese PAS, la ruta no se abre. La pantalla sigue fuera de esta spec. |

- Migraciones / datos iniciales: ninguna en este borrador. Un cambio de `poliza.id` alcanza a `endoso.id_poliza`, `aviso.id_poliza`, las tablas de ramo, `vehiculo.id` y `bien_hogar.id_poliza_hogar`. La reasignación confirmada de los ids enteros tampoco se ejecuta acá. Ese cambio es nivel 3 y exige spec aprobada y plan aprobado.
- Datos mock vs. datos reales: los datos locales de desarrollo no usan el formato `RAMO-XXXXXXXX`. Esta spec no copia números de póliza reales.

### 4.4 Contratos

No hay endpoint nuevo definido. La lectura y el guardado, cuando se implementen, pasan por `front/src/lib/`. El hub `POST /cotizar` cotiza; no registra la póliza emitida.

- Autenticación y permisos: solo el PAS dueño del aviso. Un aviso de otro PAS no abre el formulario.
- Servicios externos: este alta no llama a la compañía. CU-16 RN_8: la compañía ya emitió; el ERP refleja esa emisión.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | «Dar de alta» es el mismo paso que CU-16. Una propuesta rechazada o vencida no habilita el alta. | CU-16 RN_1, CU-05d RN_4 |
| RN-2 | Si la propuesta tenía más de una combinación compañía-cobertura, el PAS elige cuál emitió la compañía. Las demás se descartan. | CU-16 RN_2 |
| RN-3 | El mínimo de la póliza es número, compañía, ramo, `fecha_inicio`, `fecha_fin`, `fecha_prox_pago`, `cuotas` y el primer endoso (número, importe, medio A/T/E y `pagado`). | CU-16 RN_3, paso 4 |
| RN-4 | No puede haber dos pólizas con la misma compañía, el mismo ramo y el mismo número. | CU-16 RN_4, `docs/POLIZA_UNICA.md` |
| RN-5 | El alta pasa el cliente a `activa=true`. El envío previo solo lo había dejado en `activa=false`. | CU-16 RN_5 |
| RN-6 | Registrar la póliza no modifica el PDF de la propuesta ni los datos de la cotización original. | CU-16 RN_6 |
| RN-7 | La acción se audita: cotización, PAS, póliza, primer endoso y fecha. | CU-16 RN_7 |
| RN-8 | El ERP no emite la póliza legal. Registra lo que la compañía ya emitió. | CU-16 RN_8 |
| RN-9 | No hay endoso sin póliza completa. El alta inserta primero la póliza vigente y, en la misma transacción, el primer endoso. | CU-16 RN_9 |
| RN-10 | Si el primer endoso queda `pagado=true`, `fecha_prox_pago` se corre tantos meses calendario como meses entre `fecha_inicio` y `fecha_fin`, divididos por `cuotas`. Se conserva el día DD de la fecha que cargó el PAS. Si ese DD no existe en el mes destino, se usa el último día de ese mes. Si `pagado=false`, no se corre. Si la división no da un número entero de meses, no se guarda. Con vigencia de 12 meses y 12 cuotas, el salto es de 1 mes: diciembre pasa a enero del año siguiente. | Confirmado por Mateo Garrido el 2026-12-20. CU-16 RN_10, RN_12, SUP_9. No implementado. |
| RN-11 | La ruta del formulario usa `aviso.id`. `poliza.id` no identifica esa ruta. | CU-16 paso 3, CU-05d RN_4, confirmado el 2026-12-20 |
| RN-12 | `numero_poliza` no es la clave primaria. La unicidad legal es compañía + ramo + número. | `docs/POLIZA_UNICA.md` |
| RN-13 | Una cotización de una compañía no es una póliza. | CU-18 RN_9 |
| RN-14 | Identidad corregida el 2026-12-20: el id es `RAMO-XXXXXXXX`, con el código de ramo de 2 o 3 letras mayúsculas y 8 dígitos numéricos. El contador es por ramo, de `00000000` a `99999999`. La cotización y la póliza posterior comparten ese id. `numero_poliza` lo carga el PAS con el número que asignó la compañía. | Confirmación de Mateo. No aplicada al esquema. |
| RN-15 | El id se asigna en CU-14, cuando la propuesta pasa a Enviada y se publica el aviso. Antes del envío, la cotización en curso sigue solo en la sesión. La fila se guarda en `cotizacion`, con PK `id`. En el alta, `poliza.id` usa ese mismo valor. | Confirmado por Mateo Garrido el 2026-12-20. No aplicado al esquema. |
| RN-16 | El aviso Cotización enviada se publica sin póliza. Lleva `aviso.id_cotizacion` hacia `cotizacion.id`. Mientras está pendiente, `id_poliza` queda vacío. Los otros tipos de aviso siguen exigiendo `id_poliza`. El listado de Pendientes no exige el join con `poliza` para este tipo. Mientras no hay `numero_poliza`, la tarjeta muestra el id de la cotización. Al confirmar el alta, el aviso sale de Pendientes. | Confirmado por Mateo Garrido el 2026-12-20. No aplicado al esquema. |
| RN-17 | Las pólizas que hoy tienen `poliza.id` entero se reasignan a `RAMO-XXXXXXXX`. El prefijo es el `tipo` actual. Dentro de cada ramo, el contador sigue el id entero ascendente y empieza en `00000000`. La misma migración reescribe `endoso.id_poliza`, `aviso.id_poliza`, las tablas de ramo, `vehiculo.id` y `bien_hogar.id_poliza_hogar`. Esas pólizas no generan fila en `cotizacion`. La siguiente cotización nueva de ese ramo sigue después del último número asignado. `numero_poliza` no cambia. El entero viejo deja de ser la clave primaria. | Confirmado por Mateo Garrido el 2026-12-20. No aplicado al esquema. |
| RN-18 | `numero_poliza` son exactamente 7 dígitos numéricos. El PAS los ingresa al dar de alta la cotización y convertirla en póliza vigente. Un valor que no tenga exactamente 7 dígitos no se guarda. | Confirmado por Mateo Garrido el 2026-12-20. No aplicado al esquema. La justificación de que todas las APIs usan 7 dígitos no quedó verificada. |
| RN-19 | Cuando un ramo llega a `99999999`, el envío siguiente se rechaza. No se asigna un id nuevo, la propuesta sigue Generada y no se publica el aviso. No hay reinicio ni cambio de prefijo. | Confirmado por Mateo Garrido el 2026-12-20. No aplicado. |
| RN-20 | `poliza.id`, `cotizacion.id` y las FK que guardan ese id usan `VARCHAR(12)`. El valor cumple 2 o 3 letras mayúsculas, un guion y 8 dígitos. El prefijo es el código de ramo. | Confirmado por Mateo Garrido el 2026-12-20. No aplicado al esquema. Hoy `poliza.id` sigue siendo `INTEGER`. |
| RN-21 | El `[id]` de `/cotizar/ramo/[id]` es `cotizacion.id`. Antes del envío esa ruta no se abre con ese id, porque todavía no existe. Si el id no es de una cotización de ese PAS, la ruta no se abre. Después del alta, ese mismo valor también es `poliza.id`. La ruta del alta sigue usando `aviso.id`. | Confirmado por Mateo Garrido el 2026-12-20. No implementado. La pantalla sigue fuera de esta spec. |
| RN-22 | Si el PAS confirma el alta dos veces, el segundo intento no crea otra póliza. Si el alta ya se guardó, el aviso ya no está pendiente: el formulario no se abre y no se guarda nada. Si el primer guardado falló, el PAS puede reintentar. Si confirma dos veces antes de que termine el primer guardado, la unicidad de compañía, ramo y número rechaza el duplicado y el aviso sale de Pendientes una sola vez. | Confirmado por Mateo Garrido el 2026-12-20. CU-16 flujo 6b y RN_13. No implementado. |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Falta un obligatorio, la fecha de fin es anterior a la de inicio, o la emisión del endoso excede la fecha de fin | Se marca cada campo inválido, se conserva lo escrito y no se guarda. CU-16 flujo 5a. |
| Ya existe la misma compañía, ramo y número | Se informa el error y no se guarda póliza ni endoso. CU-16 flujo 5b. |
| El PAS cancela | No se guarda nada. El aviso sigue en Pendientes. CU-16 flujo 6a. |
| Falla el guardado de la póliza o del primer endoso | No queda una sin la otra. El cliente nuevo no entra a Cartera. El aviso sigue en Pendientes. CU-16 flujo 7a. |
| El aviso no es del PAS, no es Cotización enviada, ya no está pendiente, o no hubo «Dar de alta» | El formulario no se abre. CU-16 paso 3. |
| `/cotizar/ramo/[id]` con un id que todavía no existe, o que no es de una cotización de ese PAS | La ruta no se abre. Confirmado en PA-6 y RN-21. No está implementado. |
| Usuario sin sesión PAS | El formulario no se abre. |
| La propuesta no tenía precio | El PAS carga el importe y las cuotas que informó la compañía. CU-16 flujo 4a. |
| Doble envío | Confirmado en PA-9 y RN-22. El segundo intento no crea otra póliza. Si el alta ya se guardó, el formulario no se abre. Si el primer guardado falló, se puede reintentar. Si los dos intentos se cruzan, la unicidad rechaza el duplicado y el aviso sale de Pendientes una sola vez. No está implementado. |
| El aviso Cotización enviada no tiene póliza previa | Confirmado en PA-2 y RN-16. El esquema actual todavía exige `aviso.id_poliza` y el join con `poliza`. No está aplicado. |
| Un ramo ya usó `99999999` | Confirmado en PA-5 y RN-19. El envío siguiente se rechaza. No se asigna id, la propuesta sigue Generada y no se publica el aviso. No está aplicado. |
| El primer endoso queda `pagado=false` | `fecha_prox_pago` queda como la cargó el PAS. Confirmado en PA-7 y RN-10. No está implementado. |
| El DD de `fecha_prox_pago` no existe en el mes destino | Se usa el último día de ese mes. Confirmado en PA-7 y RN-10. No está implementado. |
| Los meses entre `fecha_inicio` y `fecha_fin` no se dividen en un entero por `cuotas` | No se guarda. Confirmado en PA-7 y RN-10. No está implementado. |

## 7. Criterios de aceptación verificables

Los criterios siguientes copian los de Jira ERP-100. Ninguno está verificado: no hay pantalla, y la spec no está aprobada.

- [ ] CA-1: Desde Pendientes, «Resolver» → «Dar de alta» abre el formulario de póliza emitida con la combinación compañía-cobertura de la propuesta precargada.
- [ ] CA-2: Si la propuesta tiene varias combinaciones, el PAS elige cuál emitió la compañía y las demás se descartan sin generar póliza ni endoso.
- [ ] CA-3: Si la propuesta no tenía precio, el PAS carga el importe y las cuotas informados por la compañía.
- [ ] CA-4: El PAS completa número de póliza, fecha de inicio, fecha de fin, fecha del próximo pago, número de endoso, importe, medio de cobro (A, T, E), si el primer endoso está pagado y las cuotas.
- [ ] CA-5: El sistema valida obligatorios, que la fecha de fin no sea anterior a la de inicio y que la emisión del endoso no exceda la fecha de fin, marcando cada campo inválido y conservando lo escrito.
- [ ] CA-6: No se permite una póliza con la misma compañía, el mismo ramo y el mismo número; se informa el error y no se guarda nada.
- [ ] CA-7: El guardado es una sola transacción: póliza (`vigente=true`) y primer endoso; si falla una, no persiste ninguna, el cliente no entra a Cartera y el aviso sigue en Pendientes.
- [ ] CA-8: Si el PAS cancela, no se guarda nada y el aviso sigue en Pendientes.
- [ ] CA-9: Al guardar, la póliza queda asociada al cliente, la cotización y la propuesta aceptada, el cliente pasa a `activa=true`, el aviso sale de Pendientes y se abre la ficha del cliente con la póliza.
- [ ] CA-10: `endoso.pagado` refleja lo indicado por el PAS; si es `true`, `fecha_prox_pago` se corre según RN-10. El criterio de Jira ERP-100 todavía dice X días y no se editó.
- [ ] CA-11: No se modifica el PDF ni la cotización original; la acción se audita (cotización, PAS, póliza, primer endoso y fecha).
- [ ] CA-12: La ruta abierta es `/pendientes/form-confirmacion/[id]` y `[id]` es el `aviso.id` del aviso Cotización enviada de ese PAS.

CA-12 registra la ruta ya confirmada. No reemplaza un criterio de Jira: los criterios de la historia no se editaron.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Usar `numero_poliza` como clave primaria o como id de la ruta | `docs/POLIZA_UNICA.md`: el número de la compañía no es único por sí solo. La ruta confirmada usa `aviso.id`. |
| Usar `poliza.id` como `[id]` de `/pendientes/form-confirmacion/[id]` | CU-16 crea la póliza al guardar. Antes de confirmar, esa fila todavía no existe. |
| Tratar el número visible de Pendientes como identidad interna | ERP-17 muestra `poliza.numero_poliza`. Ese valor es el número de la compañía, no la PK. |
| Id `LLL-XXXXXXXX` con contador de 3 letras (`AAA-00000000`, luego `AAB-00000000`) | Mateo lo descartó el 2026-12-20. El id pasa a ser `RAMO-XXXXXXXX`, con el código de base y un contador numérico por ramo. |
| Usar en el id el código de caso de uso (`AUT`) o el slug del front (`automotor`) | El prefijo es el código de ramo, de 2 o 3 letras mayúsculas, por ejemplo `AU` o `ART`. |
| Usar `CHAR(12)` para el id | PostgreSQL rellena con espacios los valores de 11 caracteres, como `AU-00000000`. El tipo confirmado es `VARCHAR(12)`. |
| Usar `aviso.id`, `numero_poliza` o un `poliza.id` previo como `[id]` de `/cotizar/ramo/[id]` | El id de la cotización se asigna en CU-14. `numero_poliza` lo carga el PAS recién en el alta. La fila `poliza` todavía no existe antes de confirmar el alta. |
| Correr siempre un mes, sin mirar `cuotas` | Mateo pidió que el corrimiento siga las cuotas. El salto de un mes queda para vigencia de 12 meses y 12 cuotas, y para renovación mensual de 1 mes y 1 cuota. |
| Correr `fecha_prox_pago` X días | La fórmula confirmada corre meses calendario. Los días no conservan el día DD del mes siguiente. |
| Conservar siempre el día DD aunque el mes destino sea más corto | Ese día puede no existir. El 2026-01-31 más un mes es 2026-02-28. |

## 9. Supuestos

Los supuestos de CU-16 siguen abiertos. Esta spec no los cierra.

- [ ] SUP-1: Qué datos exactos pide el formulario por ramo (prima, suma asegurada, cuotas, documento de la póliza) y si coinciden con el detalle de póliza y la carga inicial. Es CU-16 SUP_2. → *confirmado por: ___*
- [ ] SUP-2: Si el PAS puede adjuntar en este paso el PDF o el documento de la compañía, o si se agrega después desde el detalle. Es CU-16 SUP_3. → *confirmado por: ___*
- [ ] SUP-3: Cuánto puede demorar la compañía en emitir después de la aceptación, y si el sistema avisa al PAS si pasa el tiempo sin registro. Es CU-16 SUP_4. → *confirmado por: ___*
- [ ] SUP-4: Si un dato de la póliza ya registrada se corrige desde este caso o solo desde su detalle. Es CU-16 SUP_5. → *confirmado por: ___*
- [ ] SUP-5: Qué pasa si la compañía no llega a emitir después de la aceptación. Es CU-16 SUP_6. → *confirmado por: ___*
- [ ] SUP-6: Qué número de endoso usa la compañía en la emisión si el PAS no lo tiene a mano. Es CU-16 SUP_7. → *confirmado por: ___*
- [ ] SUP-7: Si marcar `pagado=true` en este paso cierra también un aviso de cupón. Es CU-16 SUP_8. → *confirmado por: ___*

CU-16 SUP_1 y SUP_9 ya estaban resueltos y no se reabren acá.

## 10. Preguntas abiertas

- [x] PA-1: El id `RAMO-XXXXXXXX` se asigna en CU-14, cuando la propuesta pasa a Enviada y se publica el aviso. Antes del envío, la cotización sigue solo en la sesión. La fila se guarda en la tabla `cotizacion`, con clave primaria `id`. En el alta, `poliza.id` usa ese mismo valor. → *confirmado por: Mateo Garrido, 2026-12-20*
- [x] PA-2: El aviso Cotización enviada se publica sin póliza. Se agrega `aviso.id_cotizacion`, que apunta a `cotizacion.id`. Mientras el aviso está pendiente, `id_poliza` queda vacío. Los otros tipos de aviso siguen exigiendo `id_poliza`. El listado de Pendientes no exige el join con `poliza` para este tipo. Mientras no hay `numero_poliza`, la tarjeta muestra el id de la cotización. Al confirmar el alta, el aviso sale de Pendientes. → *confirmado por: Mateo Garrido, 2026-12-20*
- [x] PA-3: Cada póliza existente recibe un id `RAMO-XXXXXXXX`. El prefijo es su `poliza.tipo` actual. Dentro de cada ramo, el contador se asigna en orden ascendente del id entero actual, empezando en `00000000`. La misma migración reescribe todas las FK. Esas pólizas no generan fila en `cotizacion`. La siguiente cotización nueva de ese ramo sigue después del último número asignado. `numero_poliza` no cambia. El entero viejo deja de ser la clave primaria. → *confirmado por: Mateo Garrido, 2026-12-20*
- [x] PA-4: `numero_poliza` son exactamente 7 dígitos numéricos, ingresados por el PAS al dar de alta la cotización y convertirla en póliza vigente. Mateo indicó que todas las APIs de los proveedores usan esa convención. Esa justificación no quedó verificada. Los valores locales actuales no se reescriben con esta confirmación. → *confirmado por: Mateo Garrido, 2026-12-20*
- [x] PA-5: Cuando un ramo llega a `99999999`, el envío siguiente se rechaza. No se asigna un id nuevo, la propuesta sigue Generada y no se publica el aviso. No hay reinicio ni cambio de prefijo. → *confirmado por: Mateo Garrido, 2026-12-20*
- [x] PA-6: El `[id]` de `/cotizar/ramo/[id]` es `cotizacion.id`. Antes del envío esa ruta no se abre con ese id. Si el id no es de una cotización de ese PAS, la ruta no se abre. Después del alta, ese mismo valor también es `poliza.id`. La pantalla sigue fuera de esta spec. → *confirmado por: Mateo Garrido, 2026-12-20*
- [x] PA-7: Si `pagado=true`, `fecha_prox_pago` se corre tantos meses calendario como meses entre `fecha_inicio` y `fecha_fin`, divididos por `cuotas`. Se conserva el día DD de la fecha que cargó el PAS. Si ese DD no existe en el mes destino, se usa el último día de ese mes. Si `pagado=false`, no se corre. Si la división no da un número entero de meses, no se guarda. Con vigencia de 12 meses y 12 cuotas, el salto es de 1 mes. → *confirmado por: Mateo Garrido, 2026-12-20*
- [x] PA-8: Mateo confirmó el 2026-12-20 los wireframes y la alta fidelidad del formulario de póliza emitida en el archivo `dqM3vmFc3i8F3FyKIqiXvD`, en móvil y en escritorio, con error, duplicado, guardado y cancelación. Los textos visibles en esos frames quedan como los del diseño confirmado. → *confirmado por: Mateo Garrido, 2026-12-20*
- [x] PA-9: Si el PAS confirma el alta dos veces, el segundo intento no crea otra póliza. Si el alta ya se guardó, el aviso ya no está pendiente: el formulario no se abre y no se guarda nada. Si el primer guardado falló, el PAS puede reintentar. Si confirma dos veces antes de que termine el primer guardado, la unicidad de compañía, ramo y número rechaza el duplicado y el aviso sale de Pendientes una sola vez. → *confirmado por: Mateo Garrido, 2026-12-20*
- [x] PA-10: El bloqueo de ERP-99 no se levanta. Se implementan primero las historias en Por hacer de la cadena, en orden de bloqueo: ERP-95, ERP-98, ERP-99 y después ERP-100. → *confirmado por: Mateo Garrido, 2026-12-20*
- [ ] PA-11: Si más adelante `poliza.tipo` de Comercio pasa de `CC` a `COM`, ¿el prefijo del id de Comercio queda `CC` o pasa a `COM`? Hoy el esquema solo admite `HO`, `AU`, `CO` y `CC`. → *respuesta / quién decide: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-20 | Versión inicial en Borrador | Pedido de registrar el diseño de ERP-100 sin implementar la migración | |
| 2026-12-20 | El id pasa de `LLL-XXXXXXXX` a `RAMO-XXXXXXXX` | Mateo descartó las 3 letras y el contador alfabético. Confirmó el código de base de 2 letras y 8 dígitos por ramo, de `00000000` a `99999999`. | |
| 2026-12-20 | El id se asigna en CU-14, al enviar la propuesta | Mateo confirmó ese momento. La tabla donde se guarda la cotización sigue abierta. | |
| 2026-12-20 | PA-1 cerrada: tabla `cotizacion` | Mateo confirmó la tabla `cotizacion` con PK `id` = `RAMO-XXXXXXXX`. No se creó la tabla. | |
| 2026-12-20 | PA-2 cerrada: aviso sin póliza | Mateo confirmó que Cotización enviada se publica con `id_cotizacion` y sin `id_poliza` mientras está pendiente. No se cambió el esquema. | |
| 2026-12-20 | PA-3 cerrada: reasignación de ids enteros | Mateo confirmó reasignar las pólizas existentes a `RAMO-XXXXXXXX` por ramo, en orden del id entero, y reescribir las FK. No se ejecutó la migración. | |
| 2026-12-20 | PA-4 cerrada: `numero_poliza` de 7 dígitos | Mateo confirmó que el PAS ingresa exactamente 7 dígitos al dar de alta. La justificación de las APIs no quedó verificada. No se cambió el esquema ni los valores locales. | |
| 2026-12-20 | PA-5 cerrada: tope del contador | Mateo confirmó que, al llegar un ramo a `99999999`, el envío siguiente se rechaza y no hay reinicio ni cambio de prefijo. No se implementó. | |
| 2026-12-20 | Tipo del id: `VARCHAR(12)` | Mateo confirmó prefijo de 2 o 3 letras, por ART, y `VARCHAR(12)` con control de formato. `CHAR(12)` se descartó. No se cambió el esquema. PA-6 sigue abierta. | |
| 2026-12-20 | PA-6 cerrada: id de `/cotizar/ramo/[id]` | Mateo confirmó que ese `[id]` es `cotizacion.id`. La pantalla sigue fuera de esta spec. No se implementó. |
| 2026-12-20 | PA-7 cerrada: corrimiento de `fecha_prox_pago` | Mateo confirmó el corrimiento en meses según la vigencia y las cuotas. No se implementó. El esquema y el criterio de Jira siguen diciendo X días. | |
| 2026-12-20 | Frames del formulario de póliza emitida | Mateo pidió dibujarlos en Figma. Quedan pendientes de su revisión. PA-8 no se cierra. La spec sigue en Borrador. | |
| 2026-12-20 | Wireframes del formulario confirmados | Mateo dijo que los wireframes son correctos. PA-8 no se cierra: falta revisar la alta fidelidad. La spec sigue en Borrador. No se implementó. | |
| 2026-12-20 | PA-8 cerrada: alta fidelidad confirmada | Mateo confirmó la alta fidelidad del formulario, en móvil y en escritorio. La spec sigue en Borrador. No se implementó. | |
| 2026-12-20 | PA-9 cerrada: doble confirmación del alta | Mateo confirmó que el segundo intento no crea otra póliza. La spec sigue en Borrador. No se implementó. | |
| 2026-12-20 | PA-10 cerrada: orden de la cadena | Mateo pidió implementar primero las historias en Por hacer, en orden de bloqueo. El bloqueo de ERP-99 no se levanta. No se implementó. | |
