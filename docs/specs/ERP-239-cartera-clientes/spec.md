# Spec: Cartera de clientes del PAS (ERP-239)

| | |
|---|---|
| **US** | ERP-86, ERP-103, ERP-105, ERP-106, ERP-107, ERP-108, ERP-109, ERP-110 |
| **Épica** | ERP-239 · Cartera de clientes |
| **CU origen** | CU-22 a CU-29 en `docs/casos-de-uso/PAS/cartera-cliente/` |
| **Tipo** | Pantalla/UI · Datos/backend |
| **Estado** | Borrador |
| **Autor** | Mateo Garrido con IA |
| **Revisor** | pendiente |
| **Fecha** | 2026-12-18 |
| **Figma** | [Alta fidelidad](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=312-4107) `312:4107`, `314:4392`, `315:4935`. Wireframes `319:2`, `319:1925`. Listas previas `306:3839`, `306:3840`, `304:3969`, `304:3970`. |

## TL;DR

Los criterios de aceptación ya están en Jira. Esta spec los numera y le asigna a cada uno un test de referencia con resultado pasa / no pasa. No agrega reglas que el caso de uso no tenga. Los supuestos abiertos de cada historia quedan fuera del test: la spec no puede pasar a Aprobada mientras sigan abiertos, y sin Aprobada no hay implementación. ERP-108 pide datos de Consorcio que CU-27 no contiene; eso es PA-1, no un criterio ejecutable. El texto de “Cargando…” y de error de la lista tampoco es criterio: el caso de uso no lo fija.

## 1. Contexto y objetivo

El PAS busca clientes con póliza vigente, ve la distribución por ramo y, desde ahí, abre la ficha, el detalle, el envío y la carga inicial. Los casos de uso y las historias de Jira ya describen ese comportamiento.

**Objetivo:** cada criterio de Jira tiene un test de referencia que se puede marcar pasa o no pasa sin resolver un supuesto abierto.

## 2. Alcance

**Dentro:**

- Los criterios publicados en ERP-86, ERP-103, ERP-105, ERP-106, ERP-107, ERP-108, ERP-109 y ERP-110, salvo el punto marcado en PA-1.
- El test de referencia de cada criterio: regla pura o pantalla, con la frase exacta cuando el caso de uso la fija.

**Fuera de alcance:**

- Cerrar un SUP. El test no afirma la conducta que el supuesto deja abierta.
- Inventar campos de riesgo, prima, suma, cobertura, cuotas, medio de pago o comisión.
- Elegir Excel o CSV para la carga.
- El texto de carga y de error de la lista. Figma los muestra y el caso de uso no los fija.
- Enlaces de prototipo en la página Flujos y prototipo.
- Rediseñar el aviso de Pendientes CU-05e. El criterio de ERP-109 que entra por ese aviso se verifica en esa entrada cuando exista; no se copia un botón nuevo sobre el aviso de pago rechazado.
- Persistir la póliza emitida (CU-16 / ERP-100). Cartera la consume; no la implementa esta spec.

## 3. Componentes afectados

Todavía no hay pantalla de cartera en `front/`. El menú PAS no incluye Cartera. Esta tabla nombra el lugar previsto; el plan, cuando la spec esté aprobada, fija los archivos.

| Qué | Dónde | Cambio |
|---|---|---|
| Pantalla Cartera | `front/src/app/(app)/cartera/` | nueva, cuando se apruebe |
| Ficha, edición, detalle, envío y carga | rutas hijas de esa pantalla | nuevas, cuando se apruebe |
| Reglas de cartera | `front/src/lib/cartera/` | nuevas, sin cliente de base de datos fuera de la implementación autorizada |
| Menú | `front/src/components/layout/app-shell.tsx` | sumar Cartera cuando la pantalla exista |

## 4. Diseño

La alta fidelidad vigente es la referencia visual. El wireframe de escritorio que pone el gráfico al lado de la búsqueda no es el objetivo: en alta fidelidad el gráfico queda arriba de la búsqueda.

### 4.1 Flujo

1. Cartera abre con “Por ramo”, “Buscar clientes”, “+”, los tres filtros y la lista.
2. Elegir un cliente abre la ficha. “+” abre Cotizar. “Cargar pólizas existentes” abre la carga.
3. Desde la ficha, “Editar” abre el formulario y una póliza vigente abre su detalle.
4. Desde el detalle, “Enviar póliza” arma el texto y “Recotizar” sale hacia cotizar.

### 4.2 Pantallas y estados

| Pantalla | Estados cubiertos por un criterio | Mobile | Escritorio |
|---|---|---|---|
| Cartera | lista, vacío, sin coincidencias, varias pólizas, filtro aplicado | `306:3841` y siguientes; filtro `315:4896` | `306:4451` y siguientes; `315:7162` |
| Ficha | completa, sin vigentes, sin propuestas, sin historial | `312:4109` y siguientes | `315:4936` y siguientes |
| Editar | datos actuales, inválidos, documento duplicado | `312:4524`, `312:4641`, `312:4761` | `315:5355` y siguientes |
| Detalle | vigente, sin documentos, eliminada, no disponible | `314:4394` y siguientes | `315:5711` y siguientes |
| Enviar | varias pólizas, listo, sin envío confirmado | `314:4761` y siguientes | `315:6080` y siguientes |
| Carga | inicio, archivo inválido, previsualización, errores, ambigua, resultado, falla | `314:5016` y siguientes | `315:6339` y siguientes |

- Entrada: menú Cartera. Salida: Cotizar, ficha, detalle o la misma cartera.
- Validación de edición: obligatorio, email, DNI de 7 u 8 números, documento de otro cliente. No se guarda.
- “Cargando…” y “No se pudo mostrar la cartera.” están dibujados y no tienen criterio.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | Cartera lista solo clientes con al menos una póliza vigente y solo esas pólizas. | CU-22, CU-25, CU-26 |
| RN-2 | Una póliza eliminada no se muestra ni se envía desde Cartera; el registro pasa a Leads. | CU-22, CU-25, CU-27, CU-28, CU-29 |
| RN-3 | El PAS solo ve y edita clientes de su cartera. | CU-22, CU-24, CU-25, CU-26 |
| RN-4 | “+” no crea un cliente suelto: abre Cotizar. | CU-23 |
| RN-5 | El cliente nuevo aparece en Cartera cuando se registra la póliza emitida. | ERP-103, CU-16 |
| RN-6 | El porcentaje de un ramo es su cantidad de pólizas vigentes dividida por el total de pólizas vigentes. | CU-26 RN_4 |
| RN-7 | El mensaje de envío es el de CU-28 RN_1. “Estás al día” y “débito automático” siguen en SUP_2. | CU-28 |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Cartera sin pólizas vigentes | “0 pólizas”, distribución vacía, “+” sigue y abre Cotizar. |
| Ningún cliente coincide | “Ningún cliente coincide con esos filtros”. Limpiar filtros quita filtros y también puede limpiar el nombre. |
| Edición inválida | Se marca el campo y no se guarda. |
| Documento de otro cliente | Se informa la coincidencia, sin datos de otro productor, y no se guarda. |
| Póliza eliminada | No abre el detalle ni se envía. Informa que el registro pasó a Leads. |
| Póliza no disponible | Informa que no puede mostrarla y vuelve a la ficha. |
| Envío cancelado o dispositivo que falla | El texto sigue visible y no hay envío confirmado. |
| Archivo de carga inválido | No se incorpora ninguna fila. |
| Falla técnica de la carga | “La carga no se completó” y el reintento no duplica. |
| Otro PAS | No ve ni edita la cartera ajena. |

## 7. Criterios de aceptación verificables

Cada fila es un criterio de Jira, copiado en forma testeable, y su test de referencia. `bloqueado` significa que el test no se escribe hasta cerrar el supuesto o la pregunta. El identificador del test es el nombre que tiene que existir cuando se implemente.

### ERP-86 · CU-22

| CA | Pasa cuando | Test de referencia |
|---|---|---|
| CA-1 | Al abrir Cartera se ven “Buscar clientes”, “+” y los filtros Compañía, Localidad y Ramo en Todas, Todas y Todos, con los clientes que tienen al menos una póliza vigente. | `cartera.lista.apertura` |
| CA-2 | El nombre se combina con los filtros activos y el conteo es de clientes únicos, no de pólizas. | `cartera.lista.conteo` |
| CA-3 | Cada fila muestra nombre y apellido o razón social y, de las vigentes, ramo, compañía, localidad y número de póliza. | `cartera.lista.fila` |
| CA-4 | Varias vigentes ocupan una sola fila, sin repetir ramo ni localidad, y muestran la cantidad. | `cartera.lista.varias` |
| CA-5 | Sin coincidencias se lee “Ningún cliente coincide con esos filtros”. Limpiar filtros quita los filtros y el nombre también puede limpiarse. | `cartera.lista.sin-coincidencias` |
| CA-6 | Elegir un cliente abre su ficha. | `cartera.lista.abre-ficha` |
| CA-7 | “+” abre Cotizar para sumar una póliza. | `cartera.lista.mas` |
| CA-8 | Un PAS no ve ni abre clientes de otra cartera. Una póliza eliminada no se lista. | `cartera.lista.aislamiento` |
| CA-9 | Buscar, filtrar o abrir la ficha no modifica clientes ni pólizas. | `cartera.lista.no-muta` |

### ERP-107 · CU-26

| CA | Pasa cuando | Test de referencia |
|---|---|---|
| CA-10 | “Por ramo” muestra en el centro la cantidad total de pólizas vigentes. | `cartera.ramo.total` |
| CA-11 | Ese total cuenta pólizas, no clientes. | `cartera.ramo.cuenta-polizas` |
| CA-12 | Cada ramo con al menos una vigente muestra color, nombre, cantidad y porcentaje. El color identifica al ramo. | `cartera.ramo.leyenda` |
| CA-13 | La suma de las cantidades por ramo es el total y cada póliza entra una sola vez. | `cartera.ramo.suma` |
| CA-14 | El porcentaje es la cantidad del ramo dividida por el total de vigentes. El redondeo visible queda bloqueado por CU-26 SUP_3. | `cartera.ramo.porcentaje` · bloqueado SUP_3 para el texto redondeado |
| CA-15 | La leyenda omite los ramos sin vigentes y las no vigentes no entran al total. | `cartera.ramo.solo-vigentes` |
| CA-16 | Debajo de la distribución están la búsqueda, “+” y la lista. | `cartera.ramo.debajo` |
| CA-17 | Sin vigentes se muestra “0 pólizas”, la distribución vacía y “+” abre Cotizar. | `cartera.ramo.vacio` |
| CA-18 | No se ven pólizas de otro PAS y la consulta no modifica datos. | `cartera.ramo.aislamiento` |
| CA-19 | Una póliza eliminada sale del gráfico. Las otras vigentes del mismo cliente siguen contando. Quién registra la eliminación queda en CU-26 SUP_2. | `cartera.ramo.eliminada` · SUP_2 fuera del test |

### ERP-103 · CU-23

| CA | Pasa cuando | Test de referencia |
|---|---|---|
| CA-20 | “+” está en Cartera y en la ficha. | `cartera.mas.entradas` |
| CA-21 | “+” abre Cotizar y no un alta de cliente suelta. | `cartera.mas.cotizar` |
| CA-22 | Desde la ficha, ese cliente queda seleccionado en Cotizar. Desde Cartera, el PAS sigue el flujo de cliente de Cotizar. | `cartera.mas.cliente-seleccionado` |
| CA-23 | Si el documento ya pertenece a un cliente, se reutiliza ese cliente y no se crea otro. | `cartera.mas.reutiliza-documento` |
| CA-24 | El cliente se lista en Cartera solo cuando la póliza emitida queda registrada y `activa=true`. Enviar la propuesta con `activa=false` no lo lista. CU-23 SUP_1 sigue abierto en el caso de uso; el test sigue este criterio de Jira. | `cartera.mas.solo-emitida` |
| CA-25 | Abandonar Cotizar sin enviar la propuesta no persiste al cliente nuevo. | `cartera.mas.abandono` |
| CA-26 | Si el cliente ya estaba en Cartera y la póliza nueva no se registra, queda como estaba. | `cartera.mas.sin-cambio` |
| CA-27 | Al quedar vigente se abre su ficha y Cartera solo expone vigentes. | `cartera.mas.ficha-vigente` |
| CA-28 | El cliente incorporado pertenece al PAS de la sesión. | `cartera.mas.dueno` |
| CA-29 | La incorporación queda en auditoría con PAS, cliente, póliza, fecha y hora. | `cartera.mas.auditoria` |

### ERP-105 · CU-24

| CA | Pasa cuando | Test de referencia |
|---|---|---|
| CA-30 | “Editar” abre el formulario con los datos actuales. | `cartera.editar.abre` |
| CA-31 | Se pueden modificar nombre, apellido, email, teléfono, DNI y comentarios. Ningún campo extra. | `cartera.editar.campos` · SUP_1 fuera del test |
| CA-32 | Falta un obligatorio, el email no es válido o el DNI no tiene 7 u 8 números: se marca el campo y no se guarda. | `cartera.editar.invalido` |
| CA-33 | Si el documento es de otro cliente, se informa la coincidencia sin datos de otro productor y no se guarda. | `cartera.editar.duplicado` |
| CA-34 | “Cancelar” vuelve a la ficha con los datos anteriores. | `cartera.editar.cancelar` |
| CA-35 | Guardar con datos válidos vuelve a la ficha actualizada. | `cartera.editar.guarda` |
| CA-36 | No se crea otro registro ni cambia el identificador. Pólizas, propuestas e historial siguen en el mismo cliente. | `cartera.editar.mismo-cliente` |
| CA-37 | Este formulario no edita datos de la póliza ni cambia las propuestas ya generadas. | `cartera.editar.no-toca-poliza` |
| CA-38 | Un PAS no edita clientes de otra cartera. | `cartera.editar.aislamiento` |
| CA-39 | La auditoría guarda los campos modificados, el PAS, la fecha y la hora, y conserva el valor anterior. | `cartera.editar.auditoria` |

### ERP-106 · CU-25

| CA | Pasa cuando | Test de referencia |
|---|---|---|
| CA-40 | La ficha identifica al cliente por nombre y apellido o razón social. | `cartera.ficha.identidad` |
| CA-41 | Muestra email y teléfono. DNI, CUIT, domicilio y el resto de datos personales no se exigen: CU-25 SUP_4 está abierto. | `cartera.ficha.contacto` · SUP_4 fuera del test |
| CA-42 | Las vigentes se agrupan por ramo, con compañía y número. Las no vigentes y las eliminadas no se listan. | `cartera.ficha.vigentes` |
| CA-43 | Cada propuesta muestra ramo, compañía, fecha y estado. Sin propuestas se lee “Todavía no tiene propuestas.” | `cartera.ficha.propuestas` |
| CA-44 | El historial va del evento más reciente al más antiguo. Sin eventos se lee “Todavía no tiene historial.” Qué eventos entran queda en CU-25 SUP_1. | `cartera.ficha.historial` · SUP_1 fuera del test |
| CA-45 | Cada póliza vigente abre su detalle. | `cartera.ficha.abre-detalle` |
| CA-46 | “Editar” abre CU-24 y “+” abre Cotizar con este cliente. | `cartera.ficha.acciones` |
| CA-47 | Sin vigentes no se listan pólizas y el resto de la ficha sigue visible. | `cartera.ficha.sin-vigentes` |
| CA-48 | No se abre la ficha de un cliente de otra cartera. | `cartera.ficha.aislamiento` |
| CA-49 | Abrir la ficha no modifica cliente, pólizas ni propuestas, y no lo pasa a Lead. | `cartera.ficha.no-muta` |

### ERP-108 · CU-27

| CA | Pasa cuando | Test de referencia |
|---|---|---|
| CA-50 | Desde la ficha se abre una póliza vigente. | `cartera.detalle.abre` |
| CA-51 | Muestra nombre del cliente, ramo, compañía, número y estado. | `cartera.detalle.identidad` |
| CA-52 | Muestra vigencia y próximo vencimiento en `dd/mm/aaaa`. | `cartera.detalle.fechas` |
| CA-53 | Muestra los datos de riesgo que ya existan. Los campos por ramo de Automotor, Hogar, Accidentes Personales y ART quedan en CU-27 SUP_2. | `cartera.detalle.riesgo` · SUP_2 fuera del test |
| CA-54 | Con documentos, se consultan sin salir del detalle. Sin documentos se informa que no hay disponibles. | `cartera.detalle.documentos` |
| CA-55 | “Enviar póliza” abre el envío. “Recotizar” inicia una cotización con los datos reutilizables de la póliza y del cliente. | `cartera.detalle.acciones` |
| CA-56 | Si no está vigente, no está disponible o no es de su cartera, informa que no puede mostrarla y vuelve a la ficha. Si fue eliminada, informa que pasó a Leads y no abre el detalle. | `cartera.detalle.no-disponible` |
| CA-57 | Ver el detalle no modifica la póliza ni sus cuotas, y no envía un documento sin una acción explícita. | `cartera.detalle.no-muta` |

CA-58 no se ejecuta. Jira ERP-108 pide edificio, vigencia desde-hasta, fecha del cupón mensual y contacto del administrador para Consorcio. CU-27 no contiene esos campos. Queda en PA-1.

### ERP-109 · CU-28

| CA | Pasa cuando | Test de referencia |
|---|---|---|
| CA-59 | “Enviar póliza” sale del detalle. La entrada desde el aviso “Enviar póliza” de Pendientes se verifica en esa pantalla, no sobre el aviso de pago rechazado. | `cartera.enviar.entrada` |
| CA-60 | El texto usa primer nombre, nombre del PAS en sesión, ramo, compañía y próximo vencimiento `dd/mm/aaaa`, con la plantilla de CU-28 RN_1. SUP_2 decide cuándo corresponden “Estás al día” y “débito automático”. | `cartera.enviar.plantilla` · SUP_2 fuera del test |
| CA-61 | El texto se entrega a la hoja de compartir. El PAS elige WhatsApp y el destinatario. SUP_1 decide si además va un PDF o un enlace. | `cartera.enviar.compartir` · SUP_1 fuera del test |
| CA-62 | Después de entregar se muestra “Listo para WhatsApp” y el texto sigue visible. | `cartera.enviar.listo` |
| CA-63 | Con varias vigentes, el botón nombra el ramo, por ejemplo “Enviar póliza de Automotor” y “Enviar póliza de Hogar”. | `cartera.enviar.varias` |
| CA-64 | Si cancela la hoja de compartir o el dispositivo falla, el texto sigue visible y no queda un envío confirmado. En la falla, también se muestra “Listo para WhatsApp”. | `cartera.enviar.sin-confirmar` |
| CA-65 | Desde el aviso, “Enviar WhatsApp” usa la misma plantilla y saca el aviso de la vista. Desde Cartera no se cierra ningún aviso. | `cartera.enviar.aviso` |
| CA-66 | Solo se envía una vigente. Una eliminada no se envía desde Cartera. | `cartera.enviar.solo-vigente` |
| CA-67 | Si se entregó al canal, la auditoría guarda PAS, póliza, canal, fecha y hora. El envío no cambia la póliza ni el próximo cobro. Qué cuenta como entrega confirmada queda en CU-28 SUP_4. | `cartera.enviar.auditoria` · SUP_4 fuera del test |

### ERP-110 · CU-29

| CA | Pasa cuando | Test de referencia |
|---|---|---|
| CA-68 | “Cargar pólizas existentes” muestra “La carga contiene datos personales y de pólizas”, los campos mínimos y “Descargar formato admitido”. | `cartera.carga.aviso` |
| CA-69 | El PAS elige la compañía y adjunta el archivo. Se validan formato, campos obligatorios y que las filas sean de esa compañía. El formato de archivo queda en CU-29 SUP_1. | `cartera.carga.valida` · SUP_1 fuera del test |
| CA-70 | Archivo vacío, dañado, con formato no admitido o sin las columnas requeridas: se informan los errores y no entra ninguna fila. | `cartera.carga.archivo-invalido` |
| CA-71 | La previsualización cuenta clientes nuevos, clientes existentes, pólizas nuevas, duplicados y filas con errores, con fila y motivo. | `cartera.carga.preview` |
| CA-72 | Si hay más de un cliente posible, no se asocia solo: el PAS elige el cliente tocando la card de ese cliente existente, o indica crear uno nuevo. No hay un botón que elija un candidato. | `cartera.carga.ambigua` |
| CA-73 | Al confirmar, un cliente nuevo se crea solo si la fila trae cobertura o póliza. El existente se vincula. La póliza nueva entra sin pisar ni repetir la misma compañía y número. | `cartera.carga.confirma` |
| CA-74 | Una fila con póliza eliminada no queda en Cartera: pasa a Leads. Cartera solo expone las vigentes de esa carga. | `cartera.carga.eliminada` |
| CA-75 | Se muestra el resultado y las filas no incorporadas. Cancelar o una falla técnica no deja registros parciales y el reintento no duplica. La falla dice “La carga no se completó”. | `cartera.carga.resultado` |
| CA-76 | El archivo y la previsualización solo los ve el PAS autorizado. Los temporales se borran al terminar o cancelar. | `cartera.carga.privacidad` |
| CA-77 | La auditoría guarda PAS, compañía, archivo, cantidades, fecha y hora. | `cartera.carga.auditoria` |

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Numerar criterios distintos de los de Jira | Jira ya es la fuente de los criterios. Esta spec los vuelve testeables. |
| Tratar el ejemplo 67 % y 33 % como regla de redondeo | CU-26 SUP_3 sigue abierto. El test cubre el cociente, no el texto redondeado. |
| Exigir DNI, domicilio o campos de riesgo en la ficha y el detalle | CU-25 SUP_4 y CU-27 SUP_2 y SUP_3 siguen abiertos. |
| Implementar con la spec en Borrador | La guía solo habilita código con la spec Aprobada, y no se aprueba con supuestos abiertos. |
| Elegir un candidato con un botón que nombra a uno solo, por ejemplo «Usar el cliente de Rosario» | No escala cuando hay más de dos coincidencias o cuando el dato que las distingue no es la localidad. La elección es la card del cliente existente. |

## 9. Supuestos

No se agregan supuestos nuevos. Siguen abiertos los de cada historia de Jira y los SUP del caso de uso correspondiente. Ninguno pasa a regla en esta spec.

## 10. Preguntas abiertas

- [ ] PA-1: ERP-108 pide, para Consorcio, edificio, vigencia desde-hasta, fecha del cupón mensual y contacto del administrador. CU-27 no lo dice. CA-58 no se testea hasta indicar la fuente. → *respuesta / quién decide: ___*
- [ ] PA-2: CU-23 SUP_1 sigue abierto en el caso de uso, y ERP-103 ya fija que el cliente entra a Cartera solo con la póliza emitida registrada. El test CA-24 sigue a Jira. → *respuesta / quién decide: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-18 | Versión inicial, estado Borrador | Definir los criterios de Jira y el test de referencia de cada uno | |
| 2026-12-21 | CA-72: la coincidencia ambigua se resuelve tocando la card del cliente existente | Mateo confirmó que un botón que elige un candidato no es una opción | |
