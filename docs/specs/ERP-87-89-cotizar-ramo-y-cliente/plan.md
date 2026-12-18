# Plan: Cotizar: elegir ramo y seleccionar o crear cliente (ERP-87 y ERP-89)

| | |
|---|---|
| **Spec** | [`spec.md`](spec.md) (versión aprobada: 2026-11-30) |
| **US** | ERP-87 y ERP-89 |
| **Estado** | Borrador |
| **Autor** | Yaco10 con IA |
| **Revisor** | — |

## TL;DR

- Cuatro rebanadas (PR): 1) migración de `asegurado`, 2) base del flujo y ramo (ERP-87), 3) cliente existente, preseleccionado y próximo paso, 4) cliente nuevo con chequeo de documento.
- La rebanada 1 es **crítica** (ítems 1 y 2: cambio de esquema con normalización irreversible y política RLS nueva). Pide la revisión independiente sobre la migración escrita, antes del merge, y va sola en su PR.
- Las rebanadas 2 y 3 no dependen de la 1 si `ClientesRepo` arranca con una implementación de ejemplo; solo la 4 y el cambio a la implementación real necesitan la migración aplicada.
- Este plan va en PR aparte de la spec (la spec toca datos).
- Supuesto: el estado de Jira de ERP-87 y ERP-89 no se consultó al redactar; se confirma antes de arrancar (sección 2).
- Figma (secciones 3.1 y 3.2): cada tarea de front tiene sus frames mapeados. Los estados que faltaban se dibujaron el 2026-12-01 (cargando, error de carga, datos faltantes, enviando, falla de verificación, sin conexión y errores de validación de CUIT) y los frames obsoletos de "Documento de otro productor" ya no existen. Solo quedan sin frame el próximo paso (excepción PA-9) y el estado con foco.
- Sin preguntas abiertas en la spec; ninguna nueva surgió al planificar.

## 1. Resumen del enfoque

Primero los datos, porque la migración es lo más riesgoso y lo único difícil de deshacer; mientras se revisa, el front avanza contra una implementación de ejemplo de `ClientesRepo` (mismo patrón que `front/src/lib/pendientes/`). Después las pantallas de menor a mayor complejidad: ramo, cliente existente, y al final el formulario con validaciones y chequeo de unicidad, que es lo único que necesita la base real.

## 2. Antes de empezar

- [x] Spec en estado `Aprobada`, sin supuestos ni preguntas abiertas (2026-11-30).
- [ ] Confirmar en Jira el estado de ERP-87 y ERP-89 y que sus criterios coinciden con los CA de la spec (la spec dice que no se consultó Jira).
- [ ] Ramas, una por rebanada, desde `origin/main` (ver sección 3).
- [ ] **Consistencia con Figma confirmada** (sección 3.1 y 3.2): antes de ejecutar cada rebanada de front, los frames de sus tareas existen y coinciden con la spec. Hecho el 2026-12-01 con los frames nuevos; repetir si el diseño cambió después de esa fecha.
- [ ] Leer la guía de Next en `front/node_modules/next/dist/docs/` antes de escribir las rutas (CLAUDE.md).
- [ ] Spec de layout de escritorio (`ERP-sin-clave-layout-escritorio`) mergeada: se usa su punto de corte de 1024 px y el `app-shell`.
- [ ] SUP-11 (PostgreSQL 11 o posterior) y SUP-12 (`id_productor` = `auth.uid()`) ya verificados en la spec; reconfirmar SUP-11 contra la versión del proyecto antes de aplicar. SUP-13: `security_invoker` en la vista requiere PostgreSQL 15 o posterior; confirmar la versión de los entornos alojados antes de aplicar.

## 3. Rebanadas (PRs)

> Cada rebanada es un PR, un slice vertical verificable y mergeable por sí solo, con su verificación. Una rama y un worktree por rebanada, desde `origin/main`.

| # | Rama | Tareas | Verificación | Depende de | Crítica (ítem) |
|---|---|---|---|---|---|
| 1a | `erp-89-migracion-asegurado` | T-1 | Revisión independiente de la migración escrita; auditoría de duplicados y de formato en cada entorno; la prueba de la 1b se corre sobre esta migración | — | **sí** (1 datos, 2 permisos) |
| 1b | `erp-89-pruebas-asegurado` | T-2 | Las pruebas SQL de `supabase/tests/` pasan en los cuatro escenarios (normal, limpia, duplicados, formato) y no dejan nada aplicado | 1a | no (solo pruebas) |
| 2 | `erp-87-cotizar-ramo` | T-3, T-4, T-5 | `lint`, `typecheck`, `build`, tests de validaciones y estado; recorrido manual de CA-1 a CA-5, CA-19 a CA-21 | — | no |
| 3 | `erp-89-cliente-existente` | T-6, T-7 | Tests de `ClientesRepo` de ejemplo; recorrido de CA-11 a CA-14, CA-22, CA-23 | 2 | no |
| 4a | `erp-89-cliente-nuevo` | T-8, T-9 | Tests de validaciones y de chequeo; recorrido de CA-6 a CA-10, CA-15, CA-18 con datos de ejemplo | 3 | no |
| 4b-1 | `erp-89-clientes-funcion` | T-10a | Pruebas SQL de `supabase/tests/clientes_del_productor.sql`; revisión independiente y aprobación previa de otra persona | 1a y 1b | **sí** (1 datos: migración; 2 seguridad: función `SECURITY DEFINER` que lee `poliza`) |
| 4b-2 | `erp-89-clientes-supabase` | T-10b | Tests del repo y de las acciones; recorrido con dos PAS contra la base real | 4a y 4b-1 | no |

### 3.1 Mapa de frames de Figma por tarea

Archivo `dqM3vmFc3i8F3FyKIqiXvD`; URL: `https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=<id con guion>`. Verificado contra Figma el 2026-12-01 (estructura de nodos y textos; los frames nuevos, también con capturas). La implementación sigue la **alta fidelidad**; el wireframe es referencia de comportamiento.

| Tarea | Pantalla / estado | Alta fidelidad mobile | Alta fidelidad escritorio | Wireframe mobile / escritorio |
|---|---|---|---|---|
| T-3 | Pestaña "Cotizar" en menú | `Bottom Nav` de `123:323` | `Menú lateral` de `123:983` | `120:3` / `121:3` |
| T-4 | Elegí la cobertura | `123:323` | `123:983` | `120:3` / `121:3` |
| T-5 | Datos del asegurado | `123:408` | `123:1070` | `120:58` / `121:69` |
| T-7 | Elegí el cliente (con lista) | `123:621` | `123:1295` | `120:186` / `121:236` |
| T-7 | Elegí el cliente (vacío) | `123:674` | `123:1352` | `120:216` / `121:279` |
| T-7 | Cliente preseleccionado | `123:842` | `123:1532` | `120:310` / `121:412` |
| T-8, T-9 | Nuevo cliente (DNI) | `123:457` | `123:1123` | `120:83` / `121:107` |
| T-8, T-9 | Nuevo cliente (CUIT = razón social) | `123:542` | `123:1212` | `120:137` / `121:174` |
| T-9 | Documento ya cargado (mismo PAS) | `123:715` | `123:1397` | `120:234` / `121:310` |
| T-8, T-9 | Errores de validación (solo DNI) | `123:897` | `123:1591` | `120:342` / `121:457` |
| T-7 | Elegí el cliente (cargando) | `148:1456` | `149:1165` | `150:2` / `151:2` |
| T-7 | Elegí el cliente (error de carga) | `148:1468` | `149:1210` | `150:20` / `151:33` |
| T-7 | Cliente preseleccionado (datos faltantes, "No cargado") | `148:1480` | `149:1255` | `150:38` / `151:64` |
| T-9 | Nuevo cliente (enviando, "Verificando…") | `148:1504` | `149:1312` | `150:70` / `151:109` |
| T-9 | Nuevo cliente (falla de verificación) | `148:1560` | `149:1401` | `150:124` / `151:176` |
| T-9 | Nuevo cliente (sin conexión) | `148:1618` | `149:1492` | `150:181` / `151:246` |
| T-8, T-9 | Errores de validación (CUIT: número inválido y razón social "Mínimo 2 caracteres") | `148:1676` | `149:1583` | `150:238` / `151:316` |
| T-8, T-9 | Errores de validación (tipo de documento sin elegir) | `155:724` | `156:260` | `156:436` / `156:544` |
| T-8, T-9 | Errores de validación (CUIT con razón social vacía) | `155:777` | `156:346` | `156:490` / `156:611` |
| T-1, T-2, T-6, T-10a, T-10b | Sin UI | no aplica | no aplica | no aplica |

**No implementar:** "Documento de otro productor" (PA-11). Los frames `120:273`, `121:362`, `123:780` y `123:1466` ya no existen en el archivo (verificado). No hay que tomar como vigente ninguna pantalla de ese estado.

### 3.2 Estados sin frame y cómo se resolvieron

El 2026-12-01 se dibujaron en Figma (wireframes y alta fidelidad, mobile y escritorio) los estados que la spec exigía y no tenían frame; sus IDs están en 3.1. Quedan sin frame solo estos, por decisión:

| Estado | Lo necesita | Resolución |
|---|---|---|
| Próximo paso (provisoria) | T-7 | **Excepción aprobada (PA-9)**: mensaje simple sin frame; se rediseña con CU-17 |
| Campo con foco | T-9 | Sin frame: se resuelve con el estilo de foco del sistema |

Decisiones sobre los frames nuevos:
- **Tipo de documento sin elegir:** el frame no muestra nombre y apellido ni razón social, porque dependen del tipo; el campo "Tipo de documento" se ve como desplegable (con flecha) en rojo. Confirmado por Yaco el 2026-12-01 y escrito en la spec (sección 6).
- **Avisos de error y de sin conexión:** recuadros dentro de la pantalla (igual que "Ya tenés un cliente con este documento"), no Toast. Confirmado por Yaco el 2026-12-01.
- **Campo con foco:** sin frame; se usa el estilo de foco del sistema. Confirmado por Yaco el 2026-12-01.
- **Textos:** los de los frames nuevos son los de la spec (4.2).

Diferencias aceptadas ya documentadas en la spec: el diseño muestra el menú completo (Cotizar, Cartera, Siniestros, Pendientes, Perfil) y se implementa solo "Cotizar" además de lo existente; las listas usan datos de ejemplo ("Automotor · Rosario") y la localidad puede faltar; no hay buscador (SUP-6). El wireframe `120:215` todavía dice "localidad de su póliza" (PA-10 la movió al cliente): es una nota del wireframe, no del diseño de alta fidelidad.

Notas de orden:
- 1 y 2 tocan archivos distintos y pueden ir en paralelo (criterio de paralelizar specs).
- La rebanada 1 se parte en 1a (la migración, sola en su PR para que la revisión de migraciones la tome aislada) y 1b (las pruebas SQL, apilada sobre la 1a). No se mergea la 1b antes que la 1a.

## 4. Tareas

> Orden = orden de ejecución. Marcar `[x]` al terminar cada una.

### Fase 1 – Datos (rebanada 1)

- [x] **T-1 – Escribir la migración de `asegurado`**
  - **Qué:** columnas `telefono`, `comentarios`, `activa` (con el truco `DEFAULT TRUE` → `SET DEFAULT FALSE`) y `localidad`; normalización de `numero_documento` (DNI y CUIT solo dígitos; demás tipos `btrim` y mayúsculas) solo en las filas que cambian; auditoría de duplicados con `RAISE EXCEPTION` que lista ids; `CHECK` de formato `NOT VALID` y luego validado; `UNIQUE (id_productor, tipo_documento_sigla, numero_documento)`; política `asegurado_select_propio` con `(SELECT auth.uid()) = id_productor`, `REVOKE ALL` a `anon` y `authenticated` y `GRANT SELECT` a `authenticated`; la vista `cliente` pasa a `security_invoker` y sin permisos para `anon`. Una sola transacción, orden y reversibilidad como en 4.3.b.3. Antes de aplicar: correr la auditoría de duplicados (solo lectura) en cada entorno.
  - **Archivos:** `supabase/migrations/<timestamp>_asegurado_cotizar.sql` (nuevo); `schema.sql` no se toca (las migraciones son la fuente de verdad, spec 11)
  - **Depende de:** —
  - **Cubre:** CA-24, CA-25
  - **Verificación:** la migración corre limpia sobre una copia con datos de formato mixto y falla (sin cambios) si hay duplicados; `updated_at` de las filas sin cambios no se altera.

- [x] **T-2 – Pruebas SQL de aislamiento y unicidad**
  - **Qué:** con el patrón de `perfil_rls.sql`: el productor A lee sus clientes y no los de B; `anon` no lee nada; dos productores cargan el mismo documento sin conflicto; segundo alta del mismo documento en el mismo productor falla; el `CHECK` rechaza "30.123.456" y DNI/CUIT de longitud incorrecta; un `PASAPORTE` alfanumérico no se convierte a dígitos y se normaliza a mayúsculas sin espacios de borde; el PAS B ve solo su aviso por `avisos_del_productor()`; la vista `cliente` no cruza y `anon` no la lee; el aborto por formato inválido no deja cambios. Limitaciones: dobles espacios internos en tipos no numéricos no se deduplican y LE/LC con puntos no se normalizan.
  - **Archivos:** `supabase/tests/asegurado_cotizar_rls.sql` (nuevo)
  - **Depende de:** T-1
  - **Cubre:** CA-24, CA-25
  - **Verificación:** las pruebas corren y pasan; se repite la revisión independiente sobre T-1 y T-2 antes del merge (spec, sección Revisor).

### Fase 2 – Base del flujo y ramo (rebanada 2, ERP-87)

- [x] **T-3 – Pestaña "Cotizar" y layout del flujo**
  - **Qué:** ítem "Cotizar" en `MENU_PAS` (no en `MENU_RED`); layout de `/cotizar` que provee el estado en memoria y redirige al rol de red a `/red`; redirección a `/cotizar` si se entra a `/cotizar/asegurado...` sin ramo.
  - **Archivos:** `front/src/components/layout/app-shell.tsx` (modificar), `front/src/app/(app)/cotizar/layout.tsx` (nuevo), `front/src/lib/cotizar/estado.ts` (nuevo)
  - **Depende de:** —
  - **Frames Figma:** `Bottom Nav` de `123:323` (mobile) y `Menú lateral` de `123:983` (escritorio); ver 3.1
  - **Cubre:** CA-1, CA-19, CA-20
  - **Verificación:** test del estado (descarta al volver, sin almacenamiento persistente); manual: PAS ve la pestaña, rol de red no y es redirigido.

- [x] **T-4 – Pantalla "Elegí la cobertura"**
  - **Qué:** 8 ramos; solo Automotor habilitado, los otros 7 grisados con "Próximamente" sin acción; al elegir Automotor se guarda el ramo y se va a "Datos del asegurado". Textos y estados según 4.2 y Figma.
  - **Archivos:** `front/src/app/(app)/cotizar/page.tsx`, `front/src/components/cotizar/selector-ramo.tsx` (nuevos)
  - **Depende de:** T-3
  - **Frames Figma:** `123:323` (mobile, grilla de 2 columnas) y `123:983` (escritorio, 4 columnas); ver 3.1
  - **Cubre:** CA-2, CA-3, CA-4 (parte ramo)
  - **Verificación:** test de componente de ramos habilitados y no habilitados; manual contra Figma mobile y escritorio.

- [x] **T-5 – "Datos del asegurado" (pregunta inicial)**
  - **Qué:** chip del ramo, "¿A quién querés asegurar?" con "Nuevo cliente" y "Cliente existente"; "Volver" descarta la cotización.
  - **Archivos:** `front/src/app/(app)/cotizar/asegurado/page.tsx`, `front/src/components/cotizar/opcion-asegurado.tsx` (nuevos)
  - **Depende de:** T-4
  - **Frames Figma:** `123:408` (mobile) y `123:1070` (escritorio); ver 3.1
  - **Cubre:** CA-4, CA-5, CA-21
  - **Verificación:** manual a 390, 768, 1024 y 1440 px sin scroll horizontal; `lint`, `typecheck`, `build`.

### Fase 3 – Cliente existente (rebanada 3)

- [x] **T-6 – `ClientesRepo` con implementación de ejemplo**
  - **Qué:** interfaz `ClientesRepo` (`listarClientesDelProductor`, `obtenerCliente`, `buscarPorDocumentoEnMiCartera`), implementación de ejemplo con datos sintéticos y `index.ts` como punto único. La implementación Supabase queda para la rebanada 4.
  - **Archivos:** `front/src/lib/cotizar/clientes.ts`, `clientes.ejemplo.ts`, `index.ts` (nuevos)
  - **Depende de:** —
  - **Frames Figma:** no aplica (sin UI)
  - **Cubre:** CA-11 (datos), CA-14 (datos)
  - **Verificación:** tests de la implementación de ejemplo; ningún import del SDK de Supabase fuera de la implementación (grep).

- [x] **T-7 – "Elegí el cliente", preseleccionado y próximo paso**
  - **Qué:** lista con nombre, ramo o cantidad de pólizas y localidad (solo el ramo si no hay); estado vacío con "Nuevo cliente"; "Cambiar a cliente nuevo"; al elegir se cargan nombre, email, teléfono y documento sin modificar al cliente; contrato del cliente preseleccionado ("Confirmar cliente", "Elegir otro cliente"); pantalla provisoria de próximo paso con "Volver".
  - **Archivos:** `front/src/app/(app)/cotizar/asegurado/existente/page.tsx`, `front/src/app/(app)/cotizar/proximo-paso/page.tsx`, `front/src/components/cotizar/lista-clientes.tsx`, `cliente-preseleccionado.tsx`, `proximo-paso.tsx` (nuevos)
  - **Depende de:** T-5, T-6
  - **Frames Figma:** lista `123:621` / `123:1295`; vacío `123:674` / `123:1352`; preseleccionado `123:842` / `123:1532`; cargando `148:1456` / `149:1165`; error de carga `148:1468` / `149:1210`; datos faltantes ("No cargado") `148:1480` / `149:1255` (mobile / escritorio). **Sin frame:** próximo paso (excepción PA-9, 3.2)
  - **Cubre:** CA-11, CA-12, CA-13, CA-14, CA-22, CA-23
  - **Verificación:** tests de la lista y del estado vacío; manual contra Figma.

### Fase 4 – Cliente nuevo (rebanada 4)

- [x] **T-8 – Validaciones del formulario**
  - **Qué:** documento por tipo (DNI 7 u 8 dígitos, CUIT 11), razón social de 2 o más caracteres, email, teléfono de 8 o más números, obligatorios; cambio DNI ↔ CUIT conserva el resto y revalida.
  - **Archivos:** `front/src/lib/cotizar/validaciones.ts` y su test (nuevos)
  - **Depende de:** —
  - **Frames Figma:** errores de DNI `123:897` / `123:1591`; errores de CUIT `148:1676` / `149:1583`; tipo sin elegir `155:724` / `156:260`; razón social vacía `155:777` / `156:346` (mobile / escritorio); ver 3.1
  - **Cubre:** CA-7, CA-8
  - **Verificación:** tests unitarios con los casos de la spec (incluido "30.123.456" normalizado).

- [x] **T-9 – Formulario "Nuevo cliente" y aviso de documento duplicado**
  - **Qué:** campos y variante CUIT; "Cotizar ahora" valida, consulta `buscarPorDocumentoEnMiCartera`, y asocia sin escribir en base; si hay coincidencia en el mismo PAS (también `activa=false`) muestra el aviso con "Usar este cliente" / "Corregir documento"; falla de la consulta no avanza y permite reintentar; botón deshabilitado durante el envío; "Volver" descarta.
  - **Archivos:** `front/src/app/(app)/cotizar/asegurado/nuevo/page.tsx`, `front/src/components/cotizar/formulario-cliente.tsx`, `aviso-documento.tsx` (nuevos)
  - **Depende de:** T-7, T-8
  - **Frames Figma:** DNI `123:457` / `123:1123`; CUIT `123:542` / `123:1212`; documento ya cargado `123:715` / `123:1397`; errores `123:897` / `123:1591`; enviando `148:1504` / `149:1312`; falla de verificación `148:1560` / `149:1401`; sin conexión `148:1618` / `149:1492`; más los errores de validación de 3.1. **Sin frame:** campo con foco (3.2)
  - **Cubre:** CA-6, CA-9, CA-10, CA-15, CA-18
  - **Verificación:** tests de componente (inválidos, duplicado, error de consulta, doble envío); manual contra Figma.

- [x] **T-10a – Función `clientes_del_productor()` y sus pruebas (rebanada 4b-1)**
  - **Qué:** función `SECURITY DEFINER` (`search_path` vacío) que devuelve, por cada cliente del productor de la sesión (`auth.uid()`), id, nombre, apellido, documento, localidad, ramo (si tiene una sola póliza) y cantidad de pólizas; `EXECUTE` solo para `authenticated`. Necesaria porque `poliza_select` no lee con Supabase Auth (spec 4.3.e).
  - **Archivos:** `supabase/migrations/20261204120000_clientes_del_productor.sql` (nuevo), `supabase/tests/clientes_del_productor.sql` (nuevo)
  - **Depende de:** T-1
  - **Cubre:** CA-11, CA-25
  - **Verificación:** las pruebas SQL pasan (aislamiento entre dos productores con el mismo documento, ramo y cantidad, `anon` sin acceso, sin sesión 0 filas); revisión independiente y aprobación de otra persona antes del merge (cambio crítico).

- [x] **T-10b – Implementación Supabase de `ClientesRepo` (rebanada 4b-2)**
  - **Qué:** implementación real que corre en el servidor (spec 8) y se expone a los componentes de cliente mediante Server Actions con `verifySession`; el documento se normaliza antes de comparar; se activa en `index.ts`. Lista y chequeo usan `clientes_del_productor()`; `obtenerCliente` lee `asegurado` con la política `asegurado_select_propio`.
  - **Archivos:** `front/src/lib/cotizar/clientes.supabase.ts` (nuevo, `server-only`), `clientes.acciones.ts` (nuevo, `"use server"`), `clientes.remoto.ts` y `clientes.mapeo.ts` (nuevos), `index.ts` (modificar), `front/vitest.config.mts` y `front/src/test/server-only.ts` (alias de `server-only` para las pruebas)
  - **Depende de:** T-9 y T-10a aplicada
  - **Frames Figma:** no aplica (sin UI)
  - **Cubre:** CA-11, CA-15, CA-25 (de punta a punta)
  - **Verificación:** con dos PAS de prueba, cada uno ve solo sus clientes y puede cargar el mismo documento; el SDK solo se importa en esta implementación.

## 5. Trazabilidad con la spec

| Criterio de la spec | Tareas |
|---|---|
| CA-1 | T-3 |
| CA-2, CA-3 | T-4 |
| CA-4 | T-4, T-5 |
| CA-5 | T-5 |
| CA-6 | T-9 |
| CA-7, CA-8 | T-8, T-9 |
| CA-9, CA-10 | T-9 |
| CA-11 | T-6, T-7, T-10a, T-10b |
| CA-12, CA-13 | T-7 |
| CA-14 | T-6, T-7 |
| CA-15 | T-9, T-10b |
| CA-16, CA-17 | retirados (PA-11) |
| CA-18 | T-9 |
| CA-19, CA-20 | T-3 |
| CA-21 | T-5, y recorrido en cada pantalla nueva |
| CA-22, CA-23 | T-7 |
| CA-24 | T-1, T-2 |
| CA-25 | T-1, T-2, T-10a, T-10b |

## 6. Riesgos y puntos de atención

| Riesgo | Mitigación / cómo detectarlo |
|---|---|
| La normalización del documento es irreversible y podría chocar con datos existentes | Auditoría de duplicados de solo lectura en cada entorno antes de aplicar; si alguna vez corre sobre datos reales, volcado previo de `asegurado`; probar sobre copia con datos |
| `CREATE UNIQUE INDEX` sin `CONCURRENTLY` bloquea escrituras un momento | Aceptado en la spec (escrituras solo de admin, tabla chica); se aplica fuera de horario |
| Política de lectura nueva mal acotada deja ver clientes de otro productor | Pruebas SQL de T-2 y segunda revisión independiente sobre la migración escrita |
| Carrera: dos altas simultáneas del mismo documento en un PAS | La base rechaza la segunda; el error de unicidad se trata como "Ya tenés un cliente con este documento" (CA-15) |
| Cambiar `app-shell` afecta otras pantallas | Solo se agrega un ítem a `MENU_PAS`; revisar los usos y recorrer las pestañas existentes |
| El front avanza con datos de ejemplo y diverge de la base real | T-10b conecta la implementación real y se prueba con dos PAS antes de dar por cerrada la 4 |
| Implementar sin frame para un estado y rehacer la pantalla después | Cada tarea de front lleva sus frames (3.1) y la regla está en `CLAUDE.md`; los estados sin frame (3.2) son una excepción o decisión explícita |

## 7. Validación final

- [ ] `npm run lint` sin errores
- [ ] `npm run build` pasa
- [ ] `typecheck` y tests pasan
- [ ] Todos los criterios de aceptación de la spec recorridos y marcados
- [ ] Spec actualizada si el diseño cambió durante la implementación
- [ ] Jira: ERP-87 y ERP-89 con lo verificado en la descripción y los estados al día
- [ ] PR abierto y revisado por <persona> (uno por rebanada)
- [ ] Tras el merge de cada rebanada: worktree y rama eliminados (con confirmación)

## 8. Bitácora de ejecución

| Fecha | Tarea | Nota |
|---|---|---|
| 2026-12-01 | — | Plan redactado como borrador a partir de la spec aprobada |
| 2026-12-01 | — | Se agrega el mapa de frames por tarea (3.1) y los huecos de Figma (3.2), tras verificar el archivo con el MCP de Figma. Los frames obsoletos de "Documento de otro productor" ya no existen |
| 2026-12-01 | T-1 | Se quita `docs/sql/schema/schema.sql` de la tarea: no se actualiza, las migraciones son la fuente de verdad (decisión de Yaco). Spec ajustada en el mismo PR |
| 2026-12-01 | T-1, T-2 | Correcciones de la revisión independiente: auditoría de formato antes del `CHECK`, comentario de locks corregido, `NOTICE` con conteo de DNI/CUIT raros, prueba con `\i` en un solo archivo (cliente efímero con el repo montado), aborto exigido con la variable `ERROR` de psql (duplicados y formato), sesión de B en `avisos_del_productor()`, SUP-13. Nota: tras el `REVOKE`, `authenticated` solo tiene `SELECT` sobre `asegurado`; el backend futuro no debe escribir `asegurado` como `authenticated` (CU-14 es un cambio de permisos aparte). T-1 hecha; las pruebas (T-2) van en la rebanada 1b y pasaron en normal, `limpia`, `duplicados` y `formato` |
| 2026-12-01 | 1 | La rebanada 1 se parte en dos PR por tamaño (decisión de Yaco): 1a con la migración (T-1) y 1b con las pruebas SQL (T-2), apilada sobre la 1a. El PR 1b se abre junto con el 1a para que quien revise la migración pueda correr las pruebas |
| 2026-12-01 | T-7, T-8, T-9 | Se dibujaron en Figma los estados sin frame (36 frames: 9 estados en las 4 variantes) y se agregan sus IDs a 3.1 y a cada tarea; 3.2 pasa a listar solo lo que sigue sin frame. Decisión de Yaco: el frame de tipo de documento sin elegir no muestra nombre y apellido ni razón social. Esa regla de UI se escribe en la spec (sección 6, casos borde) en el mismo PR. También se agrega la flecha del desplegable a los 4 frames de tipo sin elegir. Confirmados por Yaco: avisos como recuadro fijo (no Toast) y foco con el estilo del sistema |
| 2026-12-01 | T-2 | Pruebas SQL de la migración (rebanada 1b): cuatro escenarios (normal, limpia, duplicados, formato), todos OK contra el Postgres local con ROLLBACK y sin dejar nada aplicado; también sobre una base reseteada hasta la migración anterior, con el seed |
| 2026-12-01 | T-3 | Hecha en la rebanada 2: ítem "Cotizar" (primero, solo PAS) con el ícono de Figma, layout de `/cotizar` con el estado en memoria (reductor puro en `lib/cotizar/estado.ts` y proveedor en `components/cotizar/`), redirección del rol de red a `/red` y de `/cotizar/...` sin ramo a `/cotizar`. Desvío menor: la spec nombra `estado.ts` como contexto; se separó el reductor puro (testeable) del proveedor de React. El layout solo no es una barrera de autorización (no se re-ejecuta entre páginas hermanas): cada página y acción de T-4 y T-5 debe llamar a `verifySession` como en el resto de la app |
| 2026-12-01 | T-4 | Hecha: pantalla `/cotizar` ("Elegí la cobertura") con los 8 ramos de `lib/cotizar/ramos.ts`; solo Automotor es un botón (elige el ramo y va a `/cotizar/asegurado`); los otros 7 no son botón ni enlace, llevan `aria-disabled` y la etiqueta "Próximamente". Medidas, textos y colores tomados de los frames `123:323` (mobile) y `123:983` (escritorio) con los tokens del proyecto; los íconos son los cuadrados provisorios de Figma. Pendiente: recorrido manual en navegador (mobile y escritorio) de T-3 a T-5 antes de abrir el PR de la rebanada 2; los tests de marcado no cubren el clic ni la comparación visual |
| 2026-12-01 | T-5 | Hecha: pantalla `/cotizar/asegurado` con «‹ Volver» (enlace a `/cotizar` que descarta la cotización), título, «Ramo» + chip del ramo elegido, la pregunta y las opciones «Nuevo cliente» y «Cliente existente» (enlaces a `/cotizar/asegurado/nuevo` y `/existente`, que hacen T-9 y T-7: hasta entonces dan 404). Figma `123:408` / `123:1070`. Desvío menor: en escritorio la barra superior de Figma muestra solo «Cotizar» (no «‹ Cotizar») porque la pantalla trae su propio «‹ Volver»; se agregó `sinVolver` al ítem de menú de Cotizar para no duplicar el volver. El proveedor acepta un estado `inicial` solo para pruebas. Cierra T-3 a T-5 (rebanada 2); falta el recorrido manual en navegador |
| 2026-12-01 | T-4 | Por pedido de Yaco, las tarjetas de ramo llevan un ícono en lugar del cuadrado provisorio de Figma: Lucide (licencia ISC; mismo trazo que el resto de los íconos) en el color de la app (`text-primary` sobre `bg-brand-subtle` en Automotor; apagado en los 7 no habilitados). Automotor, casa, edificio, tienda, ambulancia, casco, balanza y corazón con pulso. Figma sigue mostrando los cuadrados provisorios: queda por actualizar el diseño |
| 2026-12-01 | T-4 | Por pedido de Yaco, en escritorio (`lg`) las tarjetas de ramo se agrandan con medidas estándar de Tailwind: padding 24 (`p-6`), recuadro de ícono de 48 (`size-12`) con ícono de 24, texto de 16 (`text-base`), separación de 16 (`gap-4`) y contenedor de página `max-w-6xl` (1152, antes 880 + padding). Mobile sigue los frames de Figma. Figma de escritorio (`123:983`) conserva las medidas anteriores: queda por actualizar |
| 2026-12-02 | T-6 | Hecha en la rebanada 3: `ClientesRepo` (`lib/cotizar/clientes.ts`) con `listarClientesDelProductor`, `obtenerCliente` y `buscarPorDocumentoEnMiCartera` (async, solo lectura), implementación de ejemplo con 4 clientes sintéticos (uno con 2 pólizas, uno sin localidad, email ni teléfono) y `index.ts` como punto único. Se agregan `descripcionCliente` (regla de la segunda línea de la lista) y `normalizarDocumento` (mismo criterio que el `CHECK`; lo reutiliza T-10). Sin imports del SDK de Supabase en `lib/cotizar` ni `components/cotizar` (grep) |
| 2026-12-02 | T-7 | Hecha: `/cotizar/asegurado/existente` (lista, vacío, cargando y error de carga con «Reintentar») y `/cotizar/proximo-paso` (provisoria, PA-9), más `ClientePreseleccionado`, que `DatosAsegurado` muestra en lugar de la pregunta cuando la cotización ya trae cliente (CA-22). Figma `123:621`/`123:1295`, `123:674`, `148:1456`, `148:1468`, `123:842`/`123:1532` y `148:1480`, verificados contra capturas y metadatos. Decisiones menores: acción nueva `quitarCliente` en el estado (sirve a «Elegir otro cliente» y al «Volver» del próximo paso; conserva el ramo); si falla `obtenerCliente` al elegir se muestra el mismo error de carga con «Reintentar»; «Cambiar a cliente nuevo» y «Nuevo cliente» apuntan a `/cotizar/asegurado/nuevo`, que da 404 hasta la rebanada 4. Pendiente: recorrido manual en navegador a 390, 768, 1024 y 1440 px |
| 2026-12-03 | T-8, T-9 | Rebanada 4a (`erp-89-cliente-nuevo`): la rebanada 4 se parte (como preveía 3) en 4a con T-8 y T-9 y 4b con T-10, que necesita la migración aplicada. Hecho: `validaciones.ts` (reglas y mensajes de la spec; DNI/CUIT normalizados antes de validar), `nuevo-cliente.ts` (valida, consulta `buscarPorDocumentoEnMiCartera`, falla o sin conexión no avanzan), `FormularioCliente` y `AvisoDocumento`, página `/cotizar/asegurado/nuevo`. Figma reconfirmado el 2026-12-03 contra capturas de `123:457`, `123:715`, `148:1560`, `148:1676` y `155:724` (mobile). Decisiones menores: la falla y la sin conexión usan el recuadro de error con «Reintentar» en lugar de «Cotizar ahora» (frame `148:1560`); con el documento duplicado se ocultan los demás campos (frame `123:715`); «Usar este cliente» vuelve a leer el cliente con `obtenerCliente` y, si falla, muestra «No pudimos verificar el documento». Tests: marcado estático (como el resto) y lógica pura; `lint`, `tsc`, tests y `build` pasan. Pendiente: recorrido manual en navegador a 390, 768, 1024 y 1440 px y comparación visual con las variantes de escritorio |
| 2026-12-03 | T-8, T-9 | Revisión adversarial del PR #36 (dos adversarios, hallazgos reproducidos). Corregido: un DNI o CUIT con letras ya no se limpia en silencio y da el mensaje de longitud (CA-7); «Corregir documento», editar o salir de la pantalla invalidan el pedido en curso, que ya no asocia ni navega (CA-10, CA-15); «Usar este cliente» se deshabilita mientras asocia. Se probó con el componente real en jsdom instalado sin guardar; no se agregó `jsdom` al repo porque es una dependencia nueva (decisión de Yaco), así que esas carreras no tienen test automático. `comentarios` no viaja en la cotización: queda para CU-14, a confirmar con Yaco |
| 2026-12-04 | T-10 | La rebanada 4b se parte en 4b-1 (T-10a, función de base, crítica) y 4b-2 (T-10b, repo y acciones de servidor). Desvío de la spec: el ramo y la cantidad de pólizas no se pueden leer con la sesión de Supabase Auth porque `poliza_select` sigue usando `app.*`; la spec 4.3.d daba por suficiente la lectura de `asegurado`. Se agrega la función `clientes_del_productor()` (spec 4.3.e). Decisión de Yaco: el acceso es desde el servidor (spec 8), con Server Actions hacia los componentes de cliente. T-10a hecha: pruebas SQL pasan (a a i) contra el Postgres local |
| 2026-12-04 | T-10b | Rebanada 4b-2 (`erp-89-clientes-supabase`, apilada sobre 4b-1): `ClientesRepoSupabase` (`server-only`; lista y chequeo con `clientes_del_productor()`, `obtenerCliente` lee `asegurado`), tres Server Actions con `verifySession` y rol PAS (otro rol lanza «Sin permiso» sin leer), `ClientesRepoRemoto` para los componentes de cliente y `index.ts` apuntando a él; el repo de ejemplo queda para pruebas. Desvío de plan: `vitest.config.mts` alias `server-only` a un stub, porque los tests de componentes llegan a las acciones por `index.ts`. Supuesto: con CUIT la razón social vive en `apellido` (comentario del esquema). El email es `NOT NULL` en `asegurado`, así que «No cargado» en la práctica solo aparece por el teléfono. Verificado: `tsc`, `eslint`, `build` y 260 tests; recorrido en navegador (Playwright, 1024 px, base local con datos de prueba ya borrados): la lista muestra solo los clientes de Martín con ramo, localidad y «2 pólizas»; los datos del cliente muestran su email y «No cargado»; un DNI que tienen Martín y Juan avisa duplicado con el cliente de Martín y no el de Juan; un DNI que solo tiene Juan no avisa. Aislamiento entre dos PAS también cubierto por las pruebas SQL de T-10a |
