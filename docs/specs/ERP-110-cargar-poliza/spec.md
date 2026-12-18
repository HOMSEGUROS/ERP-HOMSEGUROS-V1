# Spec: Cargar pólizas existentes (ERP-110)

| | |
|---|---|
| **US** | ERP-110 · https://garridomateosys.atlassian.net/browse/ERP-110 |
| **Épica** | ERP-239 · Cartera de clientes |
| **CU origen** | CU-29 `docs/casos-de-uso/PAS/cartera-cliente/CU-29-Cartera_Cargar_Polizas_Existentes.md` |
| **Tipo** | Pantalla/UI · Datos/backend · Integración |
| **Estado** | Borrador |
| **Autor** | Mateo Garrido con IA |
| **Revisor** | pendiente |
| **Fecha** | 2026-12-18 |
| **Figma** | Inicio `314:5016`, archivo inválido `314:5120`, previsualización `314:5207`, errores de fila `314:5307`, ambigua `314:5398`, resultado `314:5490`, falla `314:5582`. Escritorio `315:4935`. Archivo `dqM3vmFc3i8F3FyKIqiXvD`. |

## TL;DR

La carga inicial incorpora pólizas ya emitidas fuera del ERP. No emite la póliza legal. El formato del archivo, los campos por ramo y si un error bloquea todo el archivo siguen en SUP. La carga es sensible: datos personales, aislamiento por PAS y borrado de temporales. Estado Borrador. Criterios CA-68 a CA-77 de la spec épica ERP-239. CU-29 está marcado sensible.

## 1. Contexto y objetivo

El PAS ya emitió pólizas fuera del sistema y necesita incorporarlas sin cargarlas una por una.

**Objetivo:** validar el archivo, previsualizar, confirmar sin duplicar ni dejar registros parciales, y exponer en Cartera solo las vigentes de esa carga.

## 2. Alcance

**Dentro:**

- Entrada “Cargar pólizas existentes” desde Cartera.
- Aviso de datos personales, campos mínimos de CU-29 RN_2 y descarga del formato admitido.
- Validación, previsualización, coincidencia ambigua, confirmación, resultado y falla técnica.
- Auditoría e aislamiento.

**Fuera de alcance:**

- Elegir Excel, CSV o un formato de aseguradora (SUP_1).
- Definir campos por ramo más allá del mínimo de RN_2 (SUP_3).
- Decidir si las filas válidas entran y las inválidas quedan pendientes (SUP_4).
- Carga por Back-office (SUP_2).
- Registro de emisión CU-16, salvo que la carga no lo reemplaza.

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Entrada | pantalla Cartera | enlace “Cargar pólizas existentes” |
| Flujo de carga | ruta hija de Cartera | nueva, cuando se apruebe |
| Persistencia | `front/src/lib/cartera/` y, si hace falta, migración | diseño ahora; escritura después de aprobar. Datos persistentes: riesgo nivel 3 |

## 4. Diseño

### 4.1 Flujo

1. El PAS abre “Cargar pólizas existentes”. Ve “La carga contiene datos personales y de pólizas.”, los campos mínimos y “Descargar formato admitido”.
2. Elige la compañía y adjunta el archivo.
3. Si el archivo es inválido, se informan los errores y no entra ninguna fila.
4. La previsualización cuenta clientes nuevos, existentes, pólizas nuevas, duplicados y filas con errores, con fila y motivo.
5. Si hay más de un cliente posible, el PAS elige uno o indica crear uno nuevo.
6. Al confirmar, un cliente nuevo se crea solo si la fila trae cobertura o póliza. El existente se vincula. La misma compañía y número no se duplica ni se pisa.
7. Una fila con póliza eliminada pasa a Leads. Cartera solo expone vigentes.
8. Cancelar o una falla técnica no deja registros parciales. El reintento no duplica. La falla dice “La carga no se completó”.

### 4.2 Pantallas y estados

| Pantalla | Estados | Mobile | Escritorio |
|---|---|---|---|
| Carga | inicio, archivo inválido, previsualización, errores, ambigua, resultado, falla | `314:5016`, `314:5120`, `314:5207`, `314:5307`, `314:5398`, `314:5490`, `314:5582` | `315:4935` |

- Campos mínimos en Figma: “Cliente identificable, compañía, ramo, número de póliza y vigencia.”
- El formato del archivo no se elige en esta spec.

### 4.3 Modelo de datos

| Entidad | Campos mínimos | Notas |
|---|---|---|
| `asegurado` | identidad del cliente, `id_productor` | No se crea un cliente sin cobertura o póliza. |
| `poliza` | compañía, ramo, número, vigencia | Unicidad de negocio: misma compañía y número, según CU-29 RN_3. El esquema ya tiene `uk_poliza_legal (id_aseguradora, tipo, numero_poliza)`. |
| Temporales | archivo y previsualización | Solo el PAS autorizado. Se borran al terminar o cancelar. |

- La carga no sobrescribe una póliza previa.
- Confirmar es una operación que no puede dejar la cartera a medias. El plan define la transacción. Es cambio de datos.

### 4.4 Contratos

- Autenticación: PAS autorizado. El archivo y la previsualización no se exponen a otro PAS.
- No hay integración automática con la aseguradora en esta spec.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | La carga registra una copia operativa. No emite ni modifica la póliza legal. | CU-29 RN_1 |
| RN-2 | Mínimo: cliente identificable, compañía, ramo, número y vigencia. | CU-29 RN_2 |
| RN-3 | Misma compañía y mismo número no se importa dos veces. | CU-29 RN_3 |
| RN-4 | Un cliente existente se reutiliza si se identifica de forma unívoca. | CU-29 RN_4 |
| RN-5 | Con más de una coincidencia no se asocia solo. | CU-29 RN_5 |
| RN-6 | Reintentar el mismo archivo no duplica. | CU-29 RN_8 |
| RN-7 | Cartera solo expone las vigentes de la carga. Una eliminada pasa a Leads. | CU-29 RN_10 |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Archivo vacío, dañado, formato no admitido o sin columnas | Se informan los errores y no entra ninguna fila. |
| Fila sin cobertura ni póliza | No se incorpora el cliente y se marca la fila. |
| Coincidencia ambigua | El PAS elige o indica crear uno nuevo. |
| Falla técnica | “La carga no se completó”. Sin parciales. Reintento sin duplicar. |
| Cancelar | Se descarta la previsualización y no se incorpora nada. |

## 7. Criterios de aceptación verificables

- [ ] CA-68: “Cargar pólizas existentes” muestra “La carga contiene datos personales y de pólizas”, los campos mínimos y “Descargar formato admitido”. Test `cartera.carga.aviso`.
- [ ] CA-69: El PAS elige la compañía y adjunta el archivo. Se validan formato, campos obligatorios y que las filas sean de esa compañía. Test `cartera.carga.valida`. SUP_1 fuera del test.
- [ ] CA-70: Archivo vacío, dañado, con formato no admitido o sin las columnas requeridas: se informan los errores y no entra ninguna fila. Test `cartera.carga.archivo-invalido`.
- [ ] CA-71: La previsualización cuenta clientes nuevos, clientes existentes, pólizas nuevas, duplicados y filas con errores, con fila y motivo. Test `cartera.carga.preview`.
- [ ] CA-72: Si hay más de un cliente posible, no se asocia solo: el PAS elige uno o indica crear uno nuevo. Test `cartera.carga.ambigua`.
- [ ] CA-73: Al confirmar, un cliente nuevo se crea solo si la fila trae cobertura o póliza. El existente se vincula. La póliza nueva entra sin pisar ni repetir la misma compañía y número. Test `cartera.carga.confirma`.
- [ ] CA-74: Una fila con póliza eliminada no queda en Cartera: pasa a Leads. Cartera solo expone las vigentes de esa carga. Test `cartera.carga.eliminada`.
- [ ] CA-75: Se muestra el resultado y las filas no incorporadas. Cancelar o una falla técnica no deja registros parciales y el reintento no duplica. La falla dice “La carga no se completó”. Test `cartera.carga.resultado`.
- [ ] CA-76: El archivo y la previsualización solo los ve el PAS autorizado. Los temporales se borran al terminar o cancelar. Test `cartera.carga.privacidad`.
- [ ] CA-77: La auditoría guarda PAS, compañía, archivo, cantidades, fecha y hora. Test `cartera.carga.auditoria`.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Elegir Excel o CSV ahora | CU-29 SUP_1 sigue abierto. |
| Importar filas válidas y dejar las inválidas | CU-29 SUP_4 sigue abierto. El criterio de archivo inválido bloquea el archivo entero. |
| Tratar esta carga como sustituto de CU-16 | CU-29 registra pólizas ya emitidas fuera del ERP. |

## 9. Supuestos

- [ ] SUP-1: Si el MVP admite Excel, CSV, archivos de cada aseguradora o integración automática. → *confirmado por: ___*
- [ ] SUP-2: Si carga el PAS, Back-office o ambos. → *confirmado por: ___*
- [ ] SUP-3: Campos obligatorios y formato por ramo. → *confirmado por: ___*
- [ ] SUP-4: Si se importan las filas válidas y las inválidas quedan pendientes. → *confirmado por: ___*
- [ ] SUP-5: Qué dato identifica a personas humanas y jurídicas sin DNI o CUIT. → *confirmado por: ___*
- [ ] SUP-6: Límite de tamaño y filas, y si las cargas grandes van en segundo plano. → *confirmado por: ___*

## 10. Preguntas abiertas

- [ ] PA-1: CU-29 RN_3 habla de misma compañía y número. El esquema también incluye `tipo` en `uk_poliza_legal`. ¿El duplicado de la carga usa compañía y número, o compañía, ramo y número? → *respuesta / quién decide: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-18 | Versión inicial, estado Borrador | Spec de la rebanada ERP-110 | |
