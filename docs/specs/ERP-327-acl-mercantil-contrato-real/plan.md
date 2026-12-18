# Plan: Corregir el ACL de Mercantil Andina contra el contrato real de la API (ERP-327)

| | |
|---|---|
| **Spec** | [`../ERP-241-acl-mercantil-andina/spec.md`](../ERP-241-acl-mercantil-andina/spec.md) (aprobada 2026-11-30). No hay spec propia: ERP-327 corrige defectos de esa spec y la enmienda en la rebanada de implementación. |
| **US** | [ERP-327](https://garridomateosys.atlassian.net/browse/ERP-327). Relacionada con ERP-241, ERP-243 y ERP-101 |
| **Estado** | Borrador |
| **Autor** | Yaco10 con IA |
| **Revisor** | Mateo Garrido |
| **Evidencia de origen** | [`APIS/MercantilAndina/WIRE-REAL.md`](../../../APIS/MercantilAndina/WIRE-REAL.md) (medido el 2026-12-08 contra `apidev`) |

## TL;DR

- **Problema:** `POST /cotizar` responde 200 con un único elemento de error. Mercantil sí cotiza (7 planes, medido directo), pero el ACL no llega a pedirlo.
- **Causas medidas:** (1) busca la localidad por CP y la API devuelve vacío; (2) lee las listas como array y los campos con otros nombres; (3) el timeout global de 4 s no alcanza: cotizar solo tarda 11 a 12 s.
- **Corrección:** el ACL lee el formato real, busca la localidad por nombre y filtra por CP, y Mercantil usa un timeout propio. Una rebanada, alrededor de 300 líneas (estimado).
- **Toca:** `supabase/functions/**` y docs. Nivel 3 (contrato y entorno). No hay migraciones ni cambios en `front/`.
- **Decisiones pendientes de Yaco (4):** timeout de 25 s (cambia ADR-009), campo opcional `localidad`, campo opcional `vehiculo.infoauto`, qué hacer con versiones ambiguas de vehículo.
- **Riesgos:** cada llamada a cotizar registra una cotización en Mercantil; el front tendrá que mostrar «cargando» hasta 25 s; la prueba de punta a punta usa credenciales de desarrollo.
- **Fuera:** token compartido o `refresh_token`, errores de la API sin probar, ERP-244, ERP-300, ERP-301, cablear el front y el campo «Localidad» del formulario (ERP-329).

## 1. Problema

Prueba de punta a punta del 2026-12-08 sobre `origin/main` (`ad44437`): `POST /cotizar` con un Palio 2007, CP 7000.

| Qué pasa | Evidencia | Dónde |
|---|---|---|
| Responde 200 con `error: "sin respuesta del proveedor"` a los 4026 ms | Corrida con el handler real en Deno | `orquestador.ts` (`TIEMPO_ESPERA_GLOBAL_MS = 4000`) |
| Con 60 s de timeout falla igual, en 2,7 s, con `localidad no encontrada` | Corrida del ACL con `Orquestador(..., 60000)` | `prov_mercantil_andina.ts` (`buscarLocalidad`) |
| `GET /generales/v1/localidades?q=7000` devuelve `{"datos":[],"cantidad":0}`; con `q=TANDIL` devuelve `inder` 20512 y `codigoPostal` 7000 | curl a `apidev` | idem |
| Las listas vienen como `{"datos":[...],"cantidad":n}`, con campos `inder` y `codigoPostal`; el ACL espera un array con `id` y `codigo_postal` | Comparación del código con las respuestas reales | `LocalidadWire`, `VehiculoWire`, `buscarLocalidad`, `buscarInfoauto` |
| Cotizar tarda 12,0 s y 11,1 s (token 1,9 a 7,9 s) | curl a `apidev`, dos corridas | `orquestador.ts`, `handler.ts` |
| Una búsqueda de vehículo por texto devuelve varias versiones (3P y 5P) y el ACL toma la primera | curl a `apidev` | `buscarInfoauto` |
| El front no captura el nombre de la localidad: el formulario del vehículo pide solo el CP de 4 números (ERP-101), `asegurado.localidad` es la del cliente y está vacía en los clientes nuevos, y el decodificador devuelve solo marca, modelo y año | Lectura de `origin/main` (`3f36fbb`): specs de ERP-101 y ERP-87/89, `front/src/lib/cotizar/` | Fuera de este plan: ERP-329 |
| Los tests de contrato pasan porque usan fixtures con el formato viejo | Lectura de `prov_mercantil_andina_test.ts` (ERP-243) | `prov_mercantil_andina_test.ts` |

El segundo punto es el importante: el error no es solo de tiempo. Subir el timeout sin corregir el ACL no devuelve planes. Los puntos de formato son inferidos (el ACL nunca llega a esa lectura con respuestas reales). Los demás son medidos.

## 2. Cómo se corrige

| # | Cambio | Detalle |
|---|---|---|
| C-1 | Formato de respuesta | Tipos y lectura de `{ datos: [...] }`. Campos `inder` y `codigoPostal` de la localidad. |
| C-2 | Localidad | Búsqueda por nombre (`q=<nombre>`) y filtro por `codigoPostal`. Sin nombre: elemento de error «falta la localidad». Varias coincidencias con el mismo CP: la primera, con log (se mantiene SUP-14). El nombre lo manda el front (ERP-329); hasta entonces solo lo envía el script de prueba. |
| C-3 | Vehículo | Si la solicitud trae `vehiculo.infoauto`, no se busca. Si no, se busca por texto y, con varias versiones, se toma la primera con log (decisión 4). |
| C-4 | Paralelismo | Con el token ya obtenido, localidad y vehículo se piden a la vez (ahorra ~1,5 s). |
| C-5 | Timeout por proveedor | `Orquestador` ya recibe `tiempoEsperaMs` en el constructor. El handler pasa un valor propio para Mercantil (propuesta: 25 s). |
| C-6 | Contrato | `SolicitudCotizacion` suma `localidad?: string` y `vehiculo.infoauto?: number`, opcionales (aditivo). El handler los valida. |

## 3. Dónde se toca

| Archivo | Cambio |
|---|---|
| `supabase/functions/cotizar/acl/mappers/prov_mercantil_andina.ts` | C-1 a C-4 |
| `supabase/functions/cotizar/acl/mappers/prov_mercantil_andina_test.ts` | Fixtures reales y casos nuevos (ver «Tests existentes modificados») |
| `supabase/functions/cotizar/handler.ts` | C-5 y validación de C-6 |
| `supabase/functions/_shared/types.ts` | C-6 |
| `supabase/functions/cotizar/handler.test.ts`, `orquestador.test.ts` | Casos de timeout propio y de los campos nuevos |
| `supabase/functions/cotizar/e2e_mercantil.ts` (nuevo, ruta a confirmar) | Script de prueba de punta a punta contra `apidev`, es la evidencia |
| `docs/specs/ERP-241-acl-mercantil-andina/spec.md` | Se enmiendan SUP-14, PA-1, el paso 4 del flujo y la fila de localidad de la tabla de mapeo |
| `docs/ADRs/ADR-009.md` | Nota: el timeout deja de ser único (de 4 s global a 4 s por defecto, con valor propio por proveedor) |
| `APIS/MercantilAndina/WIRE-REAL.md` | Ya creado; se enlaza desde la spec |

No se toca `front/`, `supabase/migrations/**` ni la configuración de despliegue.

## 4. Antes de empezar

- [ ] Decisiones 1, 3 y 4 de la sección 7 resueltas por Yaco (la 2 ya está decidida).
- [x] Se verificó que el decodificador de ERP-101 **no** devuelve `infoauto` (solo marca, modelo y año, con implementación de ejemplo): C-3 queda como capacidad del backend que el front todavía no usa.
- [ ] Se avisa a Mateo (ya hay un comentario de aviso en ERP-241 y ERP-243) y se espera si tiene algo abierto en estos archivos.
- [ ] Rama `erp-327-acl-mercantil-contrato-real` desde `origin/main` (ya creada para el PR de este plan).

## 5. Rebanadas (PRs)

| # | Rama | Tareas | Verificación | Depende de | Crítica (ítem) |
|---|---|---|---|---|---|
| 0 | `erp-327-acl-mercantil-contrato-real` | este plan y `WIRE-REAL.md` | revisión del plan | — | no (documentos) |
| 1 | `erp-327-acl-mercantil-formato-y-timeout` | T-1 a T-6 | tests de contrato Deno y script de punta a punta | rebanada 0 y decisiones 1, 3 y 4 | sí, ítem 3 (contratos) y 5 (entorno) |

Una sola rebanada de código. Es un slice vertical verificable. Tamaño estimado: ~80 líneas en el ACL, ~150 en tests y fixtures, ~50 en handler y tipos, ~40 en el script, ~40 en docs. El tamaño no obliga a partirlo.

## 6. Tareas (rebanada 1)

- [ ] **T-1 – Ampliar el contrato de la solicitud**
  - **Qué:** `localidad?: string` y `vehiculo.infoauto?: number`, opcionales. El handler los acepta y los valida (texto no vacío y número finito).
  - **Archivos:** `_shared/types.ts`, `cotizar/handler.ts`, `cotizar/handler.test.ts`
  - **Cubre:** CA-B
  - **Verificación:** `deno test` del handler con y sin los campos nuevos; una solicitud sin ellos sigue siendo válida.

- [ ] **T-2 – Leer el formato real de localidad y vehículo**
  - **Qué:** tipos con `datos`, campos `inder` y `codigoPostal`. Localidad por nombre y filtro por CP. Error claro si falta el nombre o no hay coincidencia.
  - **Archivos:** `prov_mercantil_andina.ts`
  - **Depende de:** T-1
  - **Cubre:** CA-A, CA-B
  - **Verificación:** tests con las respuestas reales guardadas como fixtures (T-5).

- [ ] **T-3 – Vehículo por `infoauto` y paralelismo**
  - **Qué:** saltear la búsqueda si hay `infoauto`; si no, buscar. Pedir localidad y vehículo en paralelo.
  - **Archivos:** `prov_mercantil_andina.ts`
  - **Depende de:** T-2
  - **Cubre:** CA-A
  - **Verificación:** test que cuenta las llamadas HTTP (con `infoauto` no hay llamada de vehículo) y test de que ambas salen antes de que termine la primera.

- [ ] **T-4 – Timeout propio de Mercantil**
  - **Qué:** constante exportada en el handler y `new Orquestador(acls, TIEMPO_ESPERA_MERCANTIL_MS)`. El valor por defecto de 4 s del orquestador no cambia.
  - **Archivos:** `handler.ts`, `orquestador.test.ts`
  - **Depende de:** decisión 1
  - **Cubre:** CA-A
  - **Verificación:** test de que con una ACL que tarda más de 4 s y menos que el nuevo límite el resultado es el plan y no el error de timeout.

- [ ] **T-5 – Fixtures reales y tests de contrato**
  - **Qué:** reemplazar los fixtures del test por respuestas reales de `apidev` (sin datos de personas, sin credenciales ni tokens). Casos: éxito, localidad sin coincidencia, sin nombre de localidad, vehículo no encontrado, 401 y renovación de token (los que ya había, adaptados).
  - **Archivos:** `prov_mercantil_andina_test.ts`
  - **Depende de:** T-2, T-3
  - **Cubre:** CA-B
  - **Verificación:** `deno test supabase/functions/cotizar` en verde.

- [ ] **T-6 – Script de prueba de punta a punta y docs**
  - **Qué:** script que corre el handler con Deno contra `apidev` y la solicitud del Palio 2007. Enmienda de la spec de ERP-241 y nota en ADR-009.
  - **Archivos:** `cotizar/e2e_mercantil.ts`, `spec.md` de ERP-241, `ADR-009.md`
  - **Depende de:** T-4, T-5
  - **Cubre:** CA-A
  - **Verificación:** el comando del PR (Docker con Deno y variables de entorno) devuelve al menos un plan con `estimado: false` y sin `error`.

## 7. Decisiones pendientes

Necesitan respuesta de Yaco antes de la rebanada 1, salvo la 2, ya decidida. Cada una tiene una propuesta.

| # | Decisión | Propuesta | Alternativa descartada |
|---|---|---|---|
| 1 | Timeout de Mercantil | 25 s propios (cambia ADR-009; el front muestra «cargando») | Respuesta asíncrona con consulta posterior: más correcta y mucho más trabajo |
| 2 | Cómo llega la localidad | **Decidido (2026-12-08):** el PAS la escribe junto al CP en el formulario del vehículo (ERP-329) y viaja en el campo opcional `localidad` de la solicitud. Este plan agrega solo el campo y la búsqueda en el backend. | Usar `asegurado.localidad` (es la localidad del cliente y está vacía en los nuevos, regla de negocio no documentada); deducir el nombre desde el CP (no es confiable) |
| 3 | Cómo se evita la ambigüedad del vehículo | Campo opcional `vehiculo.infoauto` | Que el ACL elija por heurística de texto |
| 4 | Versión ambigua sin `infoauto` | Tomar la primera y dejar log | Devolver error «vehículo ambiguo» (más seguro, bloquea al PAS) |

## 8. Trazabilidad con el criterio de cierre de ERP-327

| Criterio | Tareas |
|---|---|
| **CA-A.** El comando de punta a punta devuelve al menos un plan con `estimado: false` y sin `error` | T-2, T-3, T-4, T-6 |
| **CA-B.** Los tests de contrato corren con fixtures reales | T-1, T-2, T-5 |

## 9. Riesgos y puntos de atención

| Riesgo | Mitigación / cómo detectarlo |
|---|---|
| Cada `POST /cotizaciones/v2/auto` registra una cotización en Mercantil (`guardar: true`) | Se corre el script pocas veces y solo en desarrollo. Queda anotado en el PR |
| El front espera hasta 25 s | La pantalla de comparación necesita el estado «cargando» y un tope de espera. Se anota como Tarea enlazada, no entra acá |
| Límite de tiempo de la Edge Function de Supabase | A verificar antes de fijar los 25 s (no medido) |
| Cotizar la versión equivocada del vehículo | `infoauto` desde el front cuando exista; mientras tanto, log de la elección (decisión 4) |
| La localidad por nombre devuelve coincidencias de otras provincias | Filtro por CP; si siguen varias, la primera y log |
| El token se pide de nuevo en cada arranque en frío (1,9 a 7,9 s medidos) | Fuera de este plan. Se evalúa token compartido o `refresh_token` aparte |
| El script usa credenciales | Solo desarrollo, desde variables de entorno, nunca versionadas. ERP-301 trata las ya versionadas |
| Se modifican tests existentes | Se avisa en el PR (sección siguiente) |

## 10. Tests existentes modificados (aviso)

La rebanada 1 reemplaza los fixtures de `prov_mercantil_andina_test.ts`, porque reflejan un formato que la API real no devuelve. No se debilita ningún caso: se conservan éxito, falla, caché de token, margen de 60 s, 401 y configuración inválida, con datos reales. Se avisa en el PR y se pide revisión de ese archivo en particular.

## 11. Validación final

- [ ] `deno test supabase/functions/cotizar` sin errores
- [ ] El comando de punta a punta del PR devuelve al menos un plan sin `error`
- [ ] CA-A y CA-B recorridos y marcados
- [ ] Spec de ERP-241 y ADR-009 actualizados
- [ ] PR abierto, revisado por Mateo; el merge lo decide una persona
- [ ] Tras el merge: worktree y rama eliminados (con confirmación)
- [ ] ERP-327 pasa a En revisión al abrir el PR y a Finalizado al cerrarse

## 12. Qué queda fuera (se anota como Tarea si el equipo lo quiere)

- Token compartido entre instancias o renovación con `refresh_token`.
- Casos de error de la API (token inválido, plan con `error`, `advertencia` por póliza de otro PAS: ERP-305).
- Uso comercial, GNC, 0 km y producción.
- ERP-244 (variables de entorno en el despliegue), ERP-300 (JWT), ERP-301 (rotar credenciales).
- Estado «cargando» y tope de espera en el front.
- Campo «Localidad» en el formulario del vehículo y su diseño en Figma: ERP-329 (relacionado con ERP-327 y ERP-101). Puede chocar con SUP-4 de ERP-101 («el CP no se usa para tarifa»), que Mercantil contradice.

## 13. Bitácora de ejecución

| Fecha | Tarea | Nota |
|---|---|---|
| 2026-12-08 | Plan | Borrador escrito a partir de la prueba del mismo día. Sin implementar. |
| 2026-12-08 | Plan | Decidida la decisión 2 (la localidad la escribe el PAS). El front pasa a ERP-329; este ticket queda solo en backend. Se verificó que el front no captura el nombre y que el decodificador no devuelve `infoauto`. |
