# Spec: Sumar una póliza desde Cartera con "+" (ERP-103)

| | |
|---|---|
| **US** | ERP-103 · https://garridomateosys.atlassian.net/browse/ERP-103 |
| **Épica** | ERP-239 · Cartera de clientes |
| **CU origen** | CU-23 `docs/casos-de-uso/PAS/cartera-cliente/CU-23-Cartera_Dar_de_Alta_Cliente.md` |
| **Tipo** | Pantalla/UI |
| **Estado** | Borrador |
| **Autor** | Mateo Garrido con IA |
| **Revisor** | pendiente |
| **Fecha** | 2026-12-18 |
| **Figma** | El “+” está en la lista `306:3841` y en la ficha `312:4109`. No hay formulario propio de alta. Archivo `dqM3vmFc3i8F3FyKIqiXvD`. |

## TL;DR

“+” no crea un cliente suelto: abre Cotizar. Desde la ficha, ese cliente queda seleccionado. El cliente entra a Cartera solo cuando se registra la póliza emitida con `activa=true`. CU-23 SUP_1 sigue abierto en el caso de uso; el test CA-24 sigue a Jira y queda en PA-2. Esta spec no implementa CU-16. Estado Borrador: no habilita código. Criterios CA-20 a CA-29 de la spec épica ERP-239.

## 1. Contexto y objetivo

Cartera necesita una entrada para sumar una póliza sin un alta paralela de cliente.

**Objetivo:** “+” redirige a Cotizar, reutiliza el cliente si el documento ya existe, y Cartera solo lista al cliente cuando la póliza emitida queda registrada.

## 2. Alcance

**Dentro:**

- Control “+” en Cartera y en la ficha.
- Redirección a Cotizar (CU-09 / ERP-87).
- Cliente preseleccionado cuando el origen es la ficha.
- Criterio de aparición en Cartera según ERP-103.

**Fuera de alcance:**

- El flujo interno de Cotizar, salvo el contrato de entrada.
- Registrar la póliza emitida (CU-16 / ERP-100).
- Carga inicial (ERP-110).
- Cerrar CU-23 SUP_1 a SUP_4.

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Control “+” | pantalla Cartera y ficha | nuevo, cuando se apruebe |
| Cotizar | `front/src/app/(app)/cotizar/` | entrada con cliente preseleccionado; el origen ficha es de esta US |
| Persistencia de emisión | CU-16 | fuera: Cartera consume el resultado |

## 4. Diseño

### 4.1 Flujo

1. El PAS pulsa “+” en Cartera o en la ficha.
2. El sistema abre Cotizar. No abre un alta de cliente suelta.
3. Desde la ficha, ese cliente queda seleccionado. Desde Cartera, el PAS sigue el flujo de cliente de Cotizar.
4. Si el documento ya pertenece a un cliente, se reutiliza ese registro.
5. El cliente se lista en Cartera solo cuando la póliza emitida queda registrada y `activa=true`. Enviar la propuesta con `activa=false` no lo lista.
6. Al quedar vigente se abre su ficha. Cartera solo expone vigentes.

### 4.2 Pantallas y estados

| Pantalla | Estados | Mobile | Escritorio |
|---|---|---|---|
| Cartera | “+” visible, también en vacío | `306:3841`, `306:3999` | `306:3840` |
| Ficha | “+” junto al nombre | `312:4109` | `315:4935` |

- Entrada: “+”. Salida: Cotizar. No hay frame de alta de cliente en Cartera.
- Abandonar Cotizar sin enviar la propuesta no persiste al cliente nuevo.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | “+” redirige a Cotizar. | CU-23 RN_2 |
| RN-2 | Un documento existente reutiliza el cliente. | CU-23 RN_3 |
| RN-3 | El cliente incorporado pertenece al PAS de la sesión. | CU-23 RN_4 |
| RN-4 | En Cartera solo se exponen pólizas vigentes. | CU-23 RN_5 |
| RN-5 | “+” no emite la póliza legal. | CU-23 RN_6 |
| RN-6 | El cliente se muestra en Cartera solo con la póliza emitida registrada y `activa=true`. | ERP-103 |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Abandono de Cotizar sin propuesta | El cliente nuevo no queda persistido. |
| Cliente ya en Cartera y póliza nueva no registrada | Queda como estaba. |
| Documento ya existente | Se reutiliza; no se crea otro registro. |
| Otro PAS | El cliente incorporado no entra a una cartera ajena. |

## 7. Criterios de aceptación verificables

- [ ] CA-20: “+” está en Cartera y en la ficha. Test `cartera.mas.entradas`.
- [ ] CA-21: “+” abre Cotizar y no un alta de cliente suelta. Test `cartera.mas.cotizar`.
- [ ] CA-22: Desde la ficha, ese cliente queda seleccionado en Cotizar. Desde Cartera, el PAS sigue el flujo de cliente de Cotizar. Test `cartera.mas.cliente-seleccionado`.
- [ ] CA-23: Si el documento ya pertenece a un cliente, se reutiliza ese cliente y no se crea otro. Test `cartera.mas.reutiliza-documento`.
- [ ] CA-24: El cliente se lista en Cartera solo cuando la póliza emitida queda registrada y `activa=true`. Enviar la propuesta con `activa=false` no lo lista. Test `cartera.mas.solo-emitida`.
- [ ] CA-25: Abandonar Cotizar sin enviar la propuesta no persiste al cliente nuevo. Test `cartera.mas.abandono`.
- [ ] CA-26: Si el cliente ya estaba en Cartera y la póliza nueva no se registra, queda como estaba. Test `cartera.mas.sin-cambio`.
- [ ] CA-27: Al quedar vigente se abre su ficha y Cartera solo expone vigentes. Test `cartera.mas.ficha-vigente`.
- [ ] CA-28: El cliente incorporado pertenece al PAS de la sesión. Test `cartera.mas.dueno`.
- [ ] CA-29: La incorporación queda en auditoría con PAS, cliente, póliza, fecha y hora. Test `cartera.mas.auditoria`.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Formulario de alta en Cartera | CU-23 y Figma redirigen a Cotizar. |
| Listar al cliente al enviar la propuesta | ERP-103 exige `activa=true`. |
| Cerrar CU-23 SUP_1 en esta spec | El supuesto sigue abierto en el caso de uso. El test sigue a Jira y la contradicción queda en PA-2. |

## 9. Supuestos

- [ ] SUP-1: Si una propuesta enviada ya cuenta como cobertura asociada, o si el cliente se incorpora recién al registrar la póliza. → *confirmado por: ___*
- [ ] SUP-2: Cómo se incorpora una persona jurídica. → *confirmado por: ___*
- [ ] SUP-3: Dónde se consulta un cliente cuya única póliza dejó de estar vigente sin haber sido eliminada. → *confirmado por: ___*
- [ ] SUP-4: Quién registra que se eliminó la póliza. → *confirmado por: ___*

## 10. Preguntas abiertas

- [ ] PA-2: CU-23 SUP_1 sigue abierto, y ERP-103 ya fija que el cliente entra a Cartera solo con la póliza emitida registrada. El test CA-24 sigue a Jira. → *respuesta / quién decide: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-18 | Versión inicial, estado Borrador | Spec de la rebanada ERP-103 | |
