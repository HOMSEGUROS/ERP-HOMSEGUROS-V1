# Spec: Ver el detalle y enviar la póliza (ERP-108 y ERP-109)

| | |
|---|---|
| **US** | ERP-108 · https://garridomateosys.atlassian.net/browse/ERP-108 · ERP-109 · https://garridomateosys.atlassian.net/browse/ERP-109 |
| **Épica** | ERP-239 · Cartera de clientes |
| **CU origen** | CU-27 `docs/casos-de-uso/PAS/cartera-cliente/CU-27-Cartera_Ver_Detalle_Poliza.md` · CU-28 `docs/casos-de-uso/PAS/cartera-cliente/CU-28-Cartera_Enviar_Poliza.md` |
| **Tipo** | Pantalla/UI · Integración |
| **Estado** | Borrador |
| **Autor** | Mateo Garrido con IA |
| **Revisor** | pendiente |
| **Fecha** | 2026-12-18 |
| **Figma** | Detalle `314:4394`, sin documentos `314:4494`, eliminada `314:4591`, no disponible `314:4676`. Enviar varias `314:4761`, listo `314:4847`, sin confirmar `314:4932`. Escritorio `315:4935`. Archivo `dqM3vmFc3i8F3FyKIqiXvD`. |

## TL;DR

ERP-108 abre el detalle de una vigente y ERP-109 arma el texto y lo entrega a la hoja de compartir. Van juntas porque el envío sale del detalle. CA-58 de Consorcio no se ejecuta: ERP-108 pide campos que CU-27 no contiene (PA-1). “Estás al día” y “débito automático” siguen en CU-28 SUP_2. Estado Borrador. Criterios CA-50 a CA-67 de la spec épica ERP-239.

## 1. Contexto y objetivo

Desde la ficha el PAS consulta una póliza vigente y puede compartirla por WhatsApp sin que el ERP envíe el documento solo.

**Objetivo:** el detalle muestra identidad, vigencia y próximo vencimiento, y el envío deja el texto visible sin modificar la póliza ni registrar un envío confirmado si el PAS cancela.

## 2. Alcance

**Dentro:**

- Detalle de una póliza vigente de la cartera del PAS.
- Acciones “Enviar póliza” y “Recotizar” (esta última solo el contrato de salida hacia CU-11).
- Armado del texto y entrega a la hoja de compartir.
- Entrada desde Cartera. La entrada desde el aviso CU-05e se verifica en Pendientes cuando exista; no se rediseña ese aviso.

**Fuera de alcance:**

- Inventar campos de riesgo, prima, suma, cobertura, cuotas, medio de pago o comisión.
- Adjuntar PDF o enlace (CU-28 SUP_1).
- Cerrar SUP de CU-27 y CU-28.
- Ejecutar CA-58 mientras PA-1 siga abierta.

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Detalle | ruta hija de la ficha | nueva, cuando se apruebe |
| Envío | ruta hija del detalle | nueva, cuando se apruebe |
| Lectura | `front/src/lib/cartera/` | póliza vigente del PAS |
| Compartir | hoja de compartir del dispositivo | entrega el texto; no hay API de WhatsApp en esta spec |

## 4. Diseño

### 4.1 Flujo

1. Desde la ficha se abre una vigente. Si no está vigente, no está disponible o no es de su cartera, se informa y se vuelve a la ficha. Si fue eliminada, se informa que pasó a Leads.
2. El detalle muestra nombre del cliente, ramo, compañía, número, estado, vigencia y próximo vencimiento en `dd/mm/aaaa`.
3. Se muestran los datos de riesgo que ya existan. Sin documentos: “No hay documentos disponibles.”
4. “Enviar póliza” arma el texto y lo entrega a la hoja de compartir. Con varias vigentes, el botón nombra el ramo.
5. Tras entregar se muestra “Listo para WhatsApp” y el texto sigue visible. Si cancela o el dispositivo falla, no hay envío confirmado.

### 4.2 Pantallas y estados

| Pantalla | Estados | Mobile | Escritorio |
|---|---|---|---|
| Detalle | vigente, sin documentos, eliminada, no disponible | `314:4394`, `314:4494`, `314:4591`, `314:4676` | `315:4935` |
| Enviar | varias pólizas, listo, sin envío confirmado | `314:4761`, `314:4847`, `314:4932` | `315:4935` |

- Plantilla de CU-28 RN_1: “Hola {primer nombre}, soy {PAS} de HOM Seguros. Te envío la póliza de {ramo} de {compañía}. Estás al día y el próximo vencimiento es el {dd/mm/aaaa}, por débito automático.” El test de plantilla no afirma “Estás al día” ni “débito automático” mientras SUP_2 siga abierto.
- Figma del detalle de Consorcio no se toma como criterio mientras PA-1 siga abierta.

### 4.3 Modelo de datos

| Entidad | Campos | Notas |
|---|---|---|
| `poliza` | `numero_poliza`, `tipo`, `vigente`, `fecha_inicio`, `fecha_fin`, `fecha_prox_pago`, `id_aseguradora`, `id_asegurado` | El esquema dice que vigencia y próximo cobro viven en `poliza`. |
| `poliza_consorcio` | `nombre_edificio`, `administrador_nombre`, `administrador_telefono` | Existen en el esquema. CU-27 no los pide. ERP-108 sí. |
| `asegurado` | nombre para el detalle y primer nombre para el envío | |

- Ver el detalle no modifica la póliza ni sus cuotas.
- Ningún documento se envía sin acción explícita.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | El detalle solo se abre para una vigente de la cartera del PAS. | CU-27 RN_2, RN_8 |
| RN-2 | El próximo cobro se muestra en `dd/mm/aaaa`. | CU-27 RN_4 |
| RN-3 | Ver el detalle no cambia el estado de la póliza ni de sus cuotas. | CU-27 RN_6 |
| RN-4 | El nombre que firma el mensaje es el del PAS autenticado. | CU-28 RN_2 |
| RN-5 | Con varias pólizas, el botón identifica el ramo. | CU-28 RN_4 |
| RN-6 | La hoja de compartir no prueba que WhatsApp entregó el mensaje. | CU-28 RN_5 |
| RN-7 | Desde Cartera solo se envía una vigente. Una eliminada no se envía. | CU-28 RN_9 |
| RN-8 | Enviar desde Cartera no cierra un aviso de Pendientes. | CU-28 RN_6 |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Póliza eliminada | “Esa póliza fue eliminada. El registro pasó a Leads.” No abre el detalle. |
| No vigente, no disponible o ajena | “No se puede mostrar esta póliza.” Vuelve a la ficha. |
| Sin documentos | “No hay documentos disponibles.” |
| Cancela o falla al compartir | El texto sigue visible. No hay envío confirmado. En la falla también se muestra “Listo para WhatsApp”. |
| Varias vigentes | “Enviar póliza de Automotor”, “Enviar póliza de Hogar” o el ramo que corresponda. |

## 7. Criterios de aceptación verificables

- [ ] CA-50: Desde la ficha se abre una póliza vigente. Test `cartera.detalle.abre`.
- [ ] CA-51: Muestra nombre del cliente, ramo, compañía, número y estado. Test `cartera.detalle.identidad`.
- [ ] CA-52: Muestra vigencia y próximo vencimiento en `dd/mm/aaaa`. Test `cartera.detalle.fechas`.
- [ ] CA-53: Muestra los datos de riesgo que ya existan. Test `cartera.detalle.riesgo`. CU-27 SUP_2 fuera del test.
- [ ] CA-54: Con documentos, se consultan sin salir del detalle. Sin documentos se informa que no hay disponibles. Test `cartera.detalle.documentos`.
- [ ] CA-55: “Enviar póliza” abre el envío. “Recotizar” inicia una cotización con los datos reutilizables. Test `cartera.detalle.acciones`.
- [ ] CA-56: Si no está vigente, no está disponible o no es de su cartera, informa que no puede mostrarla y vuelve a la ficha. Si fue eliminada, informa que pasó a Leads. Test `cartera.detalle.no-disponible`.
- [ ] CA-57: Ver el detalle no modifica la póliza ni sus cuotas, y no envía un documento sin acción explícita. Test `cartera.detalle.no-muta`.
- [ ] CA-59: “Enviar póliza” sale del detalle. La entrada desde el aviso de Pendientes se verifica en esa pantalla. Test `cartera.enviar.entrada`.
- [ ] CA-60: El texto usa primer nombre, nombre del PAS, ramo, compañía y próximo vencimiento `dd/mm/aaaa`. Test `cartera.enviar.plantilla`. SUP_2 fuera del test.
- [ ] CA-61: El texto se entrega a la hoja de compartir. El PAS elige WhatsApp y el destinatario. Test `cartera.enviar.compartir`. SUP_1 fuera del test.
- [ ] CA-62: Después de entregar se muestra “Listo para WhatsApp” y el texto sigue visible. Test `cartera.enviar.listo`.
- [ ] CA-63: Con varias vigentes, el botón nombra el ramo. Test `cartera.enviar.varias`.
- [ ] CA-64: Si cancela o el dispositivo falla, el texto sigue visible y no queda un envío confirmado. Test `cartera.enviar.sin-confirmar`.
- [ ] CA-65: Desde el aviso, “Enviar WhatsApp” usa la misma plantilla y saca el aviso de la vista. Desde Cartera no se cierra ningún aviso. Test `cartera.enviar.aviso`.
- [ ] CA-66: Solo se envía una vigente. Una eliminada no se envía desde Cartera. Test `cartera.enviar.solo-vigente`.
- [ ] CA-67: Si se entregó al canal, la auditoría guarda PAS, póliza, canal, fecha y hora. El envío no cambia la póliza ni el próximo cobro. Test `cartera.enviar.auditoria`. SUP_4 fuera del test.

CA-58 no se ejecuta. Queda en PA-1.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Tratar CA-58 como criterio ejecutable | CU-27 no contiene esos campos. |
| Afirmar “Estás al día” y “débito automático” | CU-28 SUP_2 sigue abierto. |
| Enviar por una API de WhatsApp | CU-28 usa la hoja de compartir del dispositivo. |
| Rediseñar el aviso de pago rechazado | ERP-109 entra por el aviso “Enviar póliza”, no por ese otro aviso. |

## 9. Supuestos

- [ ] SUP-1: Quién actualiza el estado de la póliza y qué estados existen además de vigente (CU-27). → *confirmado por: ___*
- [ ] SUP-2: Qué campos del riesgo se muestran por ramo (CU-27). → *confirmado por: ___*
- [ ] SUP-3: Si el detalle incluye prima, suma, cobertura, cuotas, medio de pago y comisión (CU-27). → *confirmado por: ___*
- [ ] SUP-4: De dónde sale el PDF y qué pasa si la aseguradora lo reemplaza (CU-27). → *confirmado por: ___*
- [ ] SUP-5: Si el PAS puede corregir datos de la póliza (CU-27). → *confirmado por: ___*
- [ ] SUP-6: Si se adjunta PDF o enlace (CU-28 SUP_1). → *confirmado por: ___*
- [ ] SUP-7: Si “Estás al día” y “débito automático” dependen de cobranza (CU-28 SUP_2). → *confirmado por: ___*
- [ ] SUP-8: Si el teléfono abre una conversación específica (CU-28 SUP_3). → *confirmado por: ___*
- [ ] SUP-9: Qué evento se audita como envío confirmado (CU-28 SUP_4). → *confirmado por: ___*

## 10. Preguntas abiertas

- [ ] PA-1: ERP-108 pide, para Consorcio, edificio, vigencia desde-hasta, fecha del cupón mensual y contacto del administrador. CU-27 no lo dice. El esquema tiene `nombre_edificio`, `administrador_nombre`, `administrador_telefono`, `fecha_inicio`, `fecha_fin` y `fecha_prox_pago`. CA-58 no se testea hasta indicar la fuente y el mapeo. → *respuesta / quién decide: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-18 | Versión inicial, estado Borrador | Spec de la rebanada ERP-108 y ERP-109 | |
