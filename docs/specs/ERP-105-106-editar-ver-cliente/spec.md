# Spec: Ver la ficha y editar el cliente (ERP-105 y ERP-106)

| | |
|---|---|
| **US** | ERP-106 · https://garridomateosys.atlassian.net/browse/ERP-106 · ERP-105 · https://garridomateosys.atlassian.net/browse/ERP-105 |
| **Épica** | ERP-239 · Cartera de clientes |
| **CU origen** | CU-25 `docs/casos-de-uso/PAS/cartera-cliente/CU-25-Cartera_Ver_Ficha_Cliente.md` · CU-24 `docs/casos-de-uso/PAS/cartera-cliente/CU-24-Cartera_Editar_Cliente.md` |
| **Tipo** | Pantalla/UI · Datos/backend |
| **Estado** | Borrador |
| **Autor** | Mateo Garrido con IA |
| **Revisor** | pendiente |
| **Fecha** | 2026-12-18 |
| **Figma** | Ficha `312:4109`, sin vigentes `312:4216`, sin propuestas `312:4319`, sin historial `312:4422`. Editar `312:4524`, inválidos `312:4641`, duplicado `312:4761`. Escritorio: sección `315:4935`. Archivo `dqM3vmFc3i8F3FyKIqiXvD`. |

## TL;DR

ERP-106 y ERP-105 van juntas: la ficha abre la edición y la edición vuelve a la ficha. La ficha muestra email, teléfono, vigentes por ramo, propuestas e historial. La edición toca nombre, apellido, email, teléfono, DNI y comentarios. Los SUP de ambas historias siguen abiertos. Estado Borrador. Criterios CA-30 a CA-49 de la spec épica ERP-239.

## 1. Contexto y objetivo

Elegir un cliente en Cartera tiene que abrir su ficha. Desde ahí el PAS corrige datos sin crear otro registro.

**Objetivo:** la ficha muestra solo un cliente de la cartera del PAS, y la edición guarda o rechaza sin cambiar el identificador ni las pólizas.

## 2. Alcance

**Dentro:**

- Ficha: identidad, email, teléfono, vigentes agrupadas por ramo, propuestas, historial, “Editar” y “+”.
- Formulario de edición con validación y rechazo de documento duplicado.
- Aislamiento por PAS. Consultar la ficha no muta datos.

**Fuera de alcance:**

- Detalle de póliza (ERP-108), salvo el enlace desde una vigente.
- Cerrar SUP de CU-24 y CU-25.
- Inventar campos personales extra. Figma de ficha muestra email y teléfono; CU-25 SUP_4 deja abiertos DNI, CUIT, domicilio y el resto.
- Qué eventos integran el historial (CU-25 SUP_1). El test cubre el orden y el vacío, no el catálogo de eventos.

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Ficha | `front/src/app/(app)/cartera/[clienteId]/page.tsx` | nueva, cuando se apruebe |
| Edición | ruta hija de la ficha | nueva, cuando se apruebe |
| Lectura y escritura | `front/src/lib/cartera/` | nuevas; sin SDK de Supabase en la pantalla |

## 4. Diseño

### 4.1 Flujo

1. Desde la lista, el PAS abre la ficha. Si el cliente no es de su cartera, no se abre.
2. La ficha identifica por nombre y apellido o razón social y muestra email y teléfono.
3. Las vigentes se agrupan por ramo, con compañía y número. Cada una abre el detalle.
4. “Editar” abre el formulario con los datos actuales. “Cancelar” vuelve sin guardar. Guardar válido vuelve a la ficha actualizada.
5. “+” abre Cotizar con este cliente.

### 4.2 Pantallas y estados

| Pantalla | Estados | Mobile | Escritorio |
|---|---|---|---|
| Ficha | completa, sin vigentes, sin propuestas, sin historial | `312:4109`, `312:4216`, `312:4319`, `312:4422` | `315:4935` |
| Editar | datos actuales, inválidos, documento duplicado | `312:4524`, `312:4641`, `312:4761` | `315:4935` |

- Validación: obligatorio faltante, email no válido, DNI sin 7 u 8 números. Figma: “Este campo es obligatorio”, “El email no es válido.”, “El DNI informado no tiene 7 u 8 números.”, “Revisá los campos marcados. Los cambios no se guardaron.”
- Duplicado: “El documento corresponde a otro cliente.” y “El documento corresponde a otro cliente. No se guardó.” Sin datos de otro productor.
- Sin propuestas: “Todavía no tiene propuestas.” Sin historial: “Todavía no tiene historial.” Sin vigentes: “No hay pólizas vigentes para exponer.”

### 4.3 Modelo de datos

| Entidad | Campos | Notas |
|---|---|---|
| `asegurado` | `nombre`, `apellido`, `email`, `telefono`, `numero_documento`, `comentarios`, `id_productor` | `telefono` y `comentarios` vienen de la migración `20261201120000_asegurado_cotizar.sql`. |
| `poliza` | vigentes del cliente | La ficha no lista no vigentes ni eliminadas. |

- Editar no cambia `asegurado.id` ni reasigna pólizas o propuestas.
- Unicidad del documento: dentro del mismo PAS, como ya fija la spec ERP-87/89. Otro productor puede tener el mismo documento.
- Escritura: solo el PAS dueño. Esta spec no escribe la migración ni una política nueva; el plan la detalla si hace falta.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | La ficha reúne contacto, vigentes, propuestas e historial del mismo cliente. | CU-25 RN_1 |
| RN-2 | En la ficha solo se exponen vigentes. | CU-25 RN_2 |
| RN-3 | Consultar la ficha no modifica al cliente ni lo pasa a Lead. | CU-25 RN_5 |
| RN-4 | Editar no crea otro registro ni cambia el identificador. | CU-24 RN_1 |
| RN-5 | El documento no puede quedar asociado a dos clientes. | CU-24 RN_2 |
| RN-6 | El formulario no edita datos de la póliza ni las propuestas ya generadas. | CU-24 RN_3, RN_6 |
| RN-7 | Un PAS solo edita clientes de su cartera. | CU-24 RN_4 |
| RN-8 | La auditoría identifica los campos cambiados y conserva el valor anterior. | CU-24 RN_5 |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Cliente de otro PAS | No se abre la ficha ni se edita. |
| Sin vigentes | No se listan pólizas; el resto de la ficha sigue. |
| Datos inválidos | Se marca el campo y no se guarda. |
| Documento de otro cliente | Se informa la coincidencia y no se guarda. |
| Cancelar | Vuelve a la ficha con los datos anteriores. |

## 7. Criterios de aceptación verificables

- [ ] CA-30: “Editar” abre el formulario con los datos actuales. Test `cartera.editar.abre`.
- [ ] CA-31: Se pueden modificar nombre, apellido, email, teléfono, DNI y comentarios. Ningún campo extra. Test `cartera.editar.campos`. SUP_1 de CU-24 fuera del test.
- [ ] CA-32: Falta un obligatorio, el email no es válido o el DNI no tiene 7 u 8 números: se marca el campo y no se guarda. Test `cartera.editar.invalido`.
- [ ] CA-33: Si el documento es de otro cliente, se informa la coincidencia sin datos de otro productor y no se guarda. Test `cartera.editar.duplicado`.
- [ ] CA-34: “Cancelar” vuelve a la ficha con los datos anteriores. Test `cartera.editar.cancelar`.
- [ ] CA-35: Guardar con datos válidos vuelve a la ficha actualizada. Test `cartera.editar.guarda`.
- [ ] CA-36: No se crea otro registro ni cambia el identificador. Pólizas, propuestas e historial siguen en el mismo cliente. Test `cartera.editar.mismo-cliente`.
- [ ] CA-37: Este formulario no edita datos de la póliza ni cambia las propuestas ya generadas. Test `cartera.editar.no-toca-poliza`.
- [ ] CA-38: Un PAS no edita clientes de otra cartera. Test `cartera.editar.aislamiento`.
- [ ] CA-39: La auditoría guarda los campos modificados, el PAS, la fecha y la hora, y conserva el valor anterior. Test `cartera.editar.auditoria`.
- [ ] CA-40: La ficha identifica al cliente por nombre y apellido o razón social. Test `cartera.ficha.identidad`.
- [ ] CA-41: Muestra email y teléfono. DNI, CUIT, domicilio y el resto no se exigen. Test `cartera.ficha.contacto`. CU-25 SUP_4 fuera del test.
- [ ] CA-42: Las vigentes se agrupan por ramo, con compañía y número. Las no vigentes y las eliminadas no se listan. Test `cartera.ficha.vigentes`.
- [ ] CA-43: Cada propuesta muestra ramo, compañía, fecha y estado. Sin propuestas se lee “Todavía no tiene propuestas.” Test `cartera.ficha.propuestas`.
- [ ] CA-44: El historial va del más reciente al más antiguo. Sin eventos se lee “Todavía no tiene historial.” Test `cartera.ficha.historial`. CU-25 SUP_1 fuera del test.
- [ ] CA-45: Cada póliza vigente abre su detalle. Test `cartera.ficha.abre-detalle`.
- [ ] CA-46: “Editar” abre CU-24 y “+” abre Cotizar con este cliente. Test `cartera.ficha.acciones`.
- [ ] CA-47: Sin vigentes no se listan pólizas y el resto de la ficha sigue visible. Test `cartera.ficha.sin-vigentes`.
- [ ] CA-48: No se abre la ficha de un cliente de otra cartera. Test `cartera.ficha.aislamiento`.
- [ ] CA-49: Abrir la ficha no modifica cliente, pólizas ni propuestas, y no lo pasa a Lead. Test `cartera.ficha.no-muta`.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Specs separadas que se contradigan en la vuelta ficha ↔ edición | Comparten pantalla de origen, identificador y aislamiento. |
| Exigir DNI, domicilio o comentarios en la ficha | CU-25 SUP_4 sigue abierto. |
| Confirmar el cambio de documento o nombre | CU-24 SUP_2 sigue abierto. |

## 9. Supuestos

- [ ] SUP-1: Qué campos, además de nombre, apellido, email, teléfono, DNI y comentarios, se pueden editar (CU-24). → *confirmado por: ___*
- [ ] SUP-2: Si cambiar documento, nombre o razón social requiere confirmación adicional (CU-24). → *confirmado por: ___*
- [ ] SUP-3: Quién registra que se eliminó una póliza (CU-24). → *confirmado por: ___*
- [ ] SUP-4: Si los cambios de contacto se propagan a avisos, leads y siniestros abiertos (CU-24). → *confirmado por: ___*
- [ ] SUP-5: Qué eventos integran el historial (CU-25 SUP_1). → *confirmado por: ___*
- [ ] SUP-6: Si las secciones se muestran juntas, en pestañas o como tarjetas (CU-25 SUP_2). Figma las muestra juntas; el supuesto del CU sigue abierto. → *confirmado por: ___*
- [ ] SUP-7: Si el historial conserva pólizas que dejaron de estar vigentes (CU-25 SUP_3). → *confirmado por: ___*
- [ ] SUP-8: Si deben mostrarse DNI/CUIT, domicilio, localidad, fecha de nacimiento y comentarios en la ficha (CU-25 SUP_4). → *confirmado por: ___*

## 10. Preguntas abiertas

- [ ] PA-1: ¿La edición de una persona jurídica usa razón social en lugar de nombre y apellido? CU-24 nombra nombre y apellido. CU-25 admite razón social en la identidad. → *respuesta / quién decide: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-18 | Versión inicial, estado Borrador | Spec de la rebanada ERP-105 y ERP-106 | |
