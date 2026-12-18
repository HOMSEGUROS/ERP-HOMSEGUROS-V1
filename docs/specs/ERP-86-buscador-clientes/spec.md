# Spec: Buscar y filtrar clientes de la cartera (ERP-86)

| | |
|---|---|
| **US** | ERP-86 · https://garridomateosys.atlassian.net/browse/ERP-86 |
| **Épica** | ERP-239 · Cartera de clientes |
| **CU origen** | CU-22 `docs/casos-de-uso/PAS/cartera-cliente/CU-22-Cartera_Buscar_y_Filtrar_Clientes.md` |
| **Tipo** | Pantalla/UI · Datos/backend |
| **Estado** | Borrador |
| **Autor** | Mateo Garrido con IA |
| **Revisor** | pendiente |
| **Fecha** | 2026-12-18 |
| **Figma** | Alta fidelidad lista `306:3841`, vacío `306:3999`, sin coincidencias `306:4143`, varias pólizas `306:4296`, filtro aplicado `315:4896`. Escritorio: sección `306:3840` y `315:4935`. Wireframes `304:3969`, `304:3970`, `319:2`, `319:1925`. Archivo `dqM3vmFc3i8F3FyKIqiXvD`. |

## TL;DR

Esta rebanada abre Cartera, busca por nombre, filtra por compañía, localidad y ramo, y lista clientes con al menos una póliza vigente. El gráfico “Por ramo” vive en la misma pantalla y se especifica en ERP-107. `clientes_del_productor()` no alcanza: cuenta todas las pólizas y no expone compañía ni número. Los SUP de CU-22 siguen abiertos. La spec queda en Borrador y no habilita implementación. Los criterios CA-1 a CA-9 son los de la spec épica ERP-239.

## 1. Contexto y objetivo

Hoy el menú PAS no tiene Cartera y no hay ruta `/cartera`. ERP-86 pide encontrar un cliente de la cartera del PAS y abrir su ficha.

**Objetivo:** el PAS ve solo clientes propios con póliza vigente, combina nombre y filtros, y al elegir uno navega a la ficha, sin modificar datos.

## 2. Alcance

**Dentro:**

- Pantalla Cartera: “Buscar clientes”, “+”, filtros Compañía, Localidad y Ramo, conteo de clientes únicos y lista.
- Lectura aislada por PAS de clientes y pólizas vigentes.
- Navegación a la ficha (ERP-106) y el contrato de “+” hacia Cotizar (ERP-103). Esta spec no construye esas pantallas.

**Fuera de alcance:**

- El gráfico “Por ramo” (ERP-107), aunque Figma lo muestra arriba de la búsqueda.
- Ficha, edición, detalle, envío y carga.
- Cerrar CU-22 SUP_1, SUP_2 o SUP_3.
- El texto “Cargando…” y “No se pudo mostrar la cartera.”: Figma los dibuja y el caso de uso no los fija.
- Reutilizar `clientes_del_productor()` como contrato de Cartera.

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Menú PAS | `front/src/components/layout/app-shell.tsx` | sumar Cartera cuando la pantalla exista |
| Pantalla | `front/src/app/(app)/cartera/page.tsx` | nueva, cuando se apruebe |
| Lectura | `front/src/lib/cartera/` | nueva; la pantalla no importa el SDK de Supabase |
| Función actual | `clientes_del_productor()` | no se usa para esta lista |

## 4. Diseño

La alta fidelidad vigente pone el gráfico arriba y la búsqueda debajo. El wireframe de escritorio que pone el gráfico al lado no es el objetivo.

### 4.1 Flujo

1. El PAS abre Cartera. Los filtros arrancan en Todas / Todas / Todos (CU-22 RN_7).
2. La lectura trae solo clientes del PAS de la sesión con al menos una póliza vigente.
3. El nombre se combina con los filtros. El conteo es de clientes únicos.
4. Elegir un cliente abre su ficha. “+” abre Cotizar.

### 4.2 Pantallas y estados

| Pantalla | Estados con criterio | Mobile | Escritorio |
|---|---|---|---|
| Cartera | lista, vacío, sin coincidencias, varias pólizas, filtro aplicado | `306:3841`, `306:3999`, `306:4143`, `306:4296`, `315:4896` | sección `306:3840` y `315:4935` |

- Entrada: menú Cartera. Salida: ficha o Cotizar.
- Sin coincidencias: “Ningún cliente coincide con esos filtros”. “Limpiar filtros” quita los tres filtros; el nombre también puede limpiarse.
- Vacío de cartera: Figma muestra “No hay clientes con póliza vigente.” El criterio de ERP-86 no fija esa frase; el vacío del gráfico es CA-17 de ERP-107.

### 4.3 Modelo de datos

| Entidad | Campos que esta lista necesita | Notas |
|---|---|---|
| `asegurado` | `id`, `nombre`, `apellido`, `tipo_documento_sigla`, `id_productor`, `localidad` | Con CUIT la razón social vive en `apellido`. |
| `poliza` | `id_asegurado`, `id_aseguradora`, `tipo`, `numero_poliza`, `vigente` | Cartera expone solo `vigente`. |
| `aseguradora` | `nombre` | La fila muestra el nombre de la compañía. |

- `clientes_del_productor()` devuelve `cantidad_polizas` de todas las pólizas, `ramo` solo si hay exactamente una, y no devuelve compañía ni número.
- La lectura nueva filtra `poliza.vigente` y el `id_productor` de la sesión. RLS vigente: `asegurado` propio y `poliza_select_propio`.
- Esta spec no escribe la migración. Si hace falta una función nueva, se diseña en el plan y es cambio de datos, riesgo nivel 3.

### 4.4 Contratos

La pantalla pide a `front/src/lib/cartera/` la lista del PAS autenticado. No hay endpoint público nuevo.

- Autenticación: sesión PAS. Un rol que no es PAS no opera esta cartera.
- Cada fila: identidad del cliente y, de sus vigentes, ramo, compañía, localidad y número. Varias vigentes: una fila, ramos y localidades sin repetir, y la cantidad.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | Filtros: Compañía, Localidad y Ramo. Cada uno admite una opción o Todas/Todos. | CU-22 RN_1 |
| RN-2 | El nombre se combina con los filtros activos. | CU-22 RN_2 |
| RN-3 | El conteo es de clientes únicos. | CU-22 RN_3 |
| RN-4 | Varias vigentes: una sola fila. Las no vigentes no se listan. | CU-22 RN_4 |
| RN-5 | El PAS solo ve clientes de su cartera. | CU-22 RN_6 |
| RN-6 | Una póliza eliminada no aparece. El cliente sigue si le queda otra vigente. | CU-22 RN_9 |
| RN-7 | Buscar, filtrar o abrir la ficha no modifica clientes ni pólizas. | CU-22 postcondiciones |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Sin nombre ni filtros | Lista los clientes con al menos una vigente. |
| Ningún cliente coincide | “Ningún cliente coincide con esos filtros”. |
| Cliente de otro PAS | No se lista ni se abre. |
| Póliza eliminada | No se lista. |
| Falla de lectura | No se presenta la lista como vacía. El texto de error no es criterio de esta historia. |

## 7. Criterios de aceptación verificables

- [ ] CA-1: Al abrir Cartera se ven “Buscar clientes”, “+” y los filtros Compañía, Localidad y Ramo en Todas, Todas y Todos, con los clientes que tienen al menos una póliza vigente. Test `cartera.lista.apertura`.
- [ ] CA-2: El nombre se combina con los filtros activos y el conteo es de clientes únicos. Test `cartera.lista.conteo`.
- [ ] CA-3: Cada fila muestra nombre y apellido o razón social y, de las vigentes, ramo, compañía, localidad y número de póliza. Test `cartera.lista.fila`.
- [ ] CA-4: Varias vigentes ocupan una sola fila, sin repetir ramo ni localidad, y muestran la cantidad. Test `cartera.lista.varias`.
- [ ] CA-5: Sin coincidencias se lee “Ningún cliente coincide con esos filtros”. Limpiar filtros quita los filtros y el nombre también puede limpiarse. Test `cartera.lista.sin-coincidencias`.
- [ ] CA-6: Elegir un cliente abre su ficha. Test `cartera.lista.abre-ficha`.
- [ ] CA-7: “+” abre Cotizar para sumar una póliza. Test `cartera.lista.mas`.
- [ ] CA-8: Un PAS no ve ni abre clientes de otra cartera. Una póliza eliminada no se lista. Test `cartera.lista.aislamiento`.
- [ ] CA-9: Buscar, filtrar o abrir la ficha no modifica clientes ni pólizas. Test `cartera.lista.no-muta`.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Usar `clientes_del_productor()` | Cuenta pólizas no vigentes y no expone compañía ni número. |
| Buscar también por DNI, CUIT, teléfono o número de póliza | CU-22 SUP_1 sigue abierto. |
| Fijar orden inicial o coincidencia sin tildes | CU-22 SUP_2 y SUP_3 siguen abiertos. |
| Implementar con la spec en Borrador | La guía exige spec Aprobada, y no se aprueba con supuestos abiertos. |

## 9. Supuestos

- [ ] SUP-1: Si la búsqueda por nombre también consulta DNI, CUIT, teléfono y número de póliza. → *confirmado por: ___*
- [ ] SUP-2: Si la coincidencia ignora tildes y busca por cualquier parte del nombre o la razón social. → *confirmado por: ___*
- [ ] SUP-3: Orden inicial de los clientes y si el PAS puede cambiarlo. → *confirmado por: ___*

## 10. Preguntas abiertas

- [ ] PA-1: CU-22 pide la localidad de las pólizas vigentes. La función actual lee `asegurado.localidad`. Falta confirmar si esa es la localidad de la fila. → *respuesta / quién decide: ___*
- [ ] PA-2: El esquema admite `poliza.tipo` HO, AU, CO y CC. El índice de CU nombra también Accidentes Personales, ART, Responsabilidad Civil y Vida. El filtro Ramo no inventa códigos fuera del esquema. → *respuesta / quién decide: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-18 | Versión inicial, estado Borrador | Spec de la rebanada ERP-86 | |
