# Spec: Ver la cartera por ramo (ERP-107)

| | |
|---|---|
| **US** | ERP-107 · https://garridomateosys.atlassian.net/browse/ERP-107 |
| **Épica** | ERP-239 · Cartera de clientes |
| **CU origen** | CU-26 `docs/casos-de-uso/PAS/cartera-cliente/CU-26-Cartera_Ver_Cartera_por_Ramo.md` |
| **Tipo** | Pantalla/UI · Datos/backend |
| **Estado** | Borrador |
| **Autor** | Mateo Garrido con IA |
| **Revisor** | pendiente |
| **Fecha** | 2026-12-18 |
| **Figma** | Lista con gráfico `306:3841`, vacío `306:3999`. Leyenda de color `310:4107`. Escritorio `306:3840` y `315:4935`. Archivo `dqM3vmFc3i8F3FyKIqiXvD`. |

## TL;DR

“Por ramo” cuenta pólizas vigentes, no clientes, y vive arriba de la búsqueda de ERP-86 en la misma pantalla. El color identifica al ramo. El redondeo visible, el recálculo con filtros y Accidentes Personales siguen en SUP. El ejemplo 67 % y 33 % no es regla. Estado Borrador. Criterios CA-10 a CA-19 de la spec épica ERP-239.

## 1. Contexto y objetivo

El PAS necesita ver cuántas pólizas vigentes tiene y cómo se reparte por ramo, sin salir de Cartera.

**Objetivo:** el centro del gráfico muestra el total de vigentes, cada ramo con vigentes muestra cantidad y porcentaje, y la consulta no modifica datos ni muestra otra cartera.

## 2. Alcance

**Dentro:**

- Bloque “Por ramo” en la pantalla Cartera.
- Total de pólizas vigentes, leyenda y estado vacío “0 pólizas”.
- Mapa de color ya comentado en ERP-107: Automotor, Hogar, Accidentes Personales, ART y Comercio.

**Fuera de alcance:**

- La búsqueda y la lista (ERP-86), salvo que el gráfico queda encima.
- Cerrar CU-26 SUP_1 a SUP_4.
- Tratar el redondeo del ejemplo de Figma como regla.
- Inventar color para Consorcio, Responsabilidad Civil o Vida: no hay token.

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Pantalla Cartera | `front/src/app/(app)/cartera/page.tsx` | el gráfico, cuando se apruebe |
| Cálculo | `front/src/lib/cartera/` | conteo de vigentes por ramo |
| Lectura | misma capa de ERP-86 | solo pólizas vigentes del PAS |

## 4. Diseño

### 4.1 Flujo

1. Al abrir Cartera se leen las pólizas vigentes del PAS.
2. El centro muestra el total. Cada ramo con al menos una vigente muestra color, nombre, cantidad y porcentaje.
3. Debajo siguen la búsqueda, “+” y la lista.
4. Sin vigentes: “0 pólizas”, distribución vacía, “+” sigue y abre Cotizar.

### 4.2 Pantallas y estados

| Pantalla | Estados | Mobile | Escritorio |
|---|---|---|---|
| Cartera | con vigentes, vacío | `306:3841`, `306:3999` | `306:3840` |

- Color: Automotor brand/700, Hogar green/600, Accidentes Personales amber/500, ART red/500, Comercio blue/500. Un ramo sin vigentes no se pinta. Un color reservado no hace aparecer el ramo.
- El gráfico no reemplaza el detalle de cada póliza.

### 4.3 Modelo de datos

| Entidad | Campos | Notas |
|---|---|---|
| `poliza` | `tipo`, `vigente`, `id_asegurado` | Una vigente entra una sola vez en su ramo. |
| `asegurado` | `id_productor` | Aísla la cartera. |

- `clientes_del_productor()` no sirve: no filtra vigentes y no agrupa por ramo con cantidad.
- El porcentaje es cantidad del ramo dividida por el total de vigentes. El texto redondeado queda bloqueado por SUP_3.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | El total cuenta pólizas vigentes, no clientes. | CU-26 RN_1 |
| RN-2 | Una vigente se cuenta una sola vez en su ramo. | CU-26 RN_2 |
| RN-3 | La suma de cantidades por ramo es el total. | CU-26 RN_3 |
| RN-4 | El porcentaje es la cantidad del ramo dividida por el total de vigentes. | CU-26 RN_4 |
| RN-5 | La leyenda omite ramos sin vigentes. | CU-26 RN_5 |
| RN-6 | El PAS no ve pólizas de otro PAS. | CU-26 RN_6 |
| RN-7 | Una eliminada sale del gráfico. Las otras vigentes del mismo cliente siguen. | CU-26 RN_9 |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Sin vigentes | “0 pólizas”, distribución vacía, “+” disponible. |
| Póliza no vigente | No entra al total ni a la leyenda. |
| Póliza eliminada | Sale del gráfico. Quién registra la eliminación queda en SUP_2. |
| Filtros de la lista | Si el gráfico se recalcula queda en SUP_1. El test no lo afirma. |

## 7. Criterios de aceptación verificables

- [ ] CA-10: “Por ramo” muestra en el centro la cantidad total de pólizas vigentes. Test `cartera.ramo.total`.
- [ ] CA-11: Ese total cuenta pólizas, no clientes. Test `cartera.ramo.cuenta-polizas`.
- [ ] CA-12: Cada ramo con al menos una vigente muestra color, nombre, cantidad y porcentaje. El color identifica al ramo. Test `cartera.ramo.leyenda`.
- [ ] CA-13: La suma de las cantidades por ramo es el total y cada póliza entra una sola vez. Test `cartera.ramo.suma`.
- [ ] CA-14: El porcentaje es la cantidad del ramo dividida por el total de vigentes. El redondeo visible queda bloqueado por CU-26 SUP_3. Test `cartera.ramo.porcentaje`.
- [ ] CA-15: La leyenda omite los ramos sin vigentes y las no vigentes no entran al total. Test `cartera.ramo.solo-vigentes`.
- [ ] CA-16: Debajo de la distribución están la búsqueda, “+” y la lista. Test `cartera.ramo.debajo`.
- [ ] CA-17: Sin vigentes se muestra “0 pólizas”, la distribución vacía y “+” abre Cotizar. Test `cartera.ramo.vacio`.
- [ ] CA-18: No se ven pólizas de otro PAS y la consulta no modifica datos. Test `cartera.ramo.aislamiento`.
- [ ] CA-19: Una póliza eliminada sale del gráfico. Las otras vigentes del mismo cliente siguen contando. Test `cartera.ramo.eliminada`. SUP_2 fuera del test.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Contar clientes en el centro | CU-26 RN_1 cuenta pólizas. |
| Paleta por orden de aparición | El color identifica al ramo. |
| Tomar 67 % y 33 % como redondeo | CU-26 SUP_3 sigue abierto. |
| Recalcular el gráfico con los filtros | CU-26 SUP_1 sigue abierto. |

## 9. Supuestos

- [ ] SUP-1: Si el gráfico debe recalcularse al aplicar Compañía, Localidad o Ramo. → *confirmado por: ___*
- [ ] SUP-2: Cómo se registra que se eliminó una póliza. → *confirmado por: ___*
- [ ] SUP-3: Cómo se redondean los porcentajes para que la suma visible sea 100 %. → *confirmado por: ___*
- [ ] SUP-4: Si Accidentes Personales integra el gráfico. → *confirmado por: ___*

## 10. Preguntas abiertas

- [ ] PA-1: Consorcio está en el esquema (`CO`) y no tiene token de color. ¿Entra al gráfico cuando tenga vigentes, y con qué color? → *respuesta / quién decide: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-18 | Versión inicial, estado Borrador | Spec de la rebanada ERP-107 | |
