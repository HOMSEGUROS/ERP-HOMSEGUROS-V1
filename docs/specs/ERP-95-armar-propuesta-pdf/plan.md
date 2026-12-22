# Plan: Armar la propuesta y generar el PDF (ERP-95)

| | |
|---|---|
| **Spec** | [`spec.md`](spec.md) (aprobada el 2026-12-18, enmienda aprobada el 2026-12-22) |
| **US** | ERP-95 |
| **Estado** | Aprobada (Yaco, 2026-12-18). Rebanadas 1 y 2 en `main`. Enmienda aprobada por Yaco el 2026-12-22 |
| **Autor** | Yaco con IA |
| **Revisor** | Pendiente |

## TL;DR

- Las rebanadas 1 (datos y permisos en la base) y 2 (modelo puro y estado) ya están en `main`. Se cortaron por capa. Lo que falta se reagrupó el 2026-12-22 en dos rebanadas verticales, cada una con algo que el PAS puede hacer (`AGENTS.md`, Trabajo, punto 2).
- A. El PAS revisa el resumen, con precio y suma estimada por opción, y escribe el comentario. «Generar PDF» se ve deshabilitado. Reemplaza la pantalla provisoria y lleva la spec, el plan y CU-13 corregidos. Nivel 2 estimado.
- B. El PAS genera el PDF, lo abre y recibe un aviso si cambiaron los precios. Lleva la migración, la dependencia, la acción y las pantallas de resultado. Nivel 3 con aprobación previa de otra persona.
- Los frames están aprobados por Yaco (2026-12-22). La B espera la A y la aprobación de otra persona. La vigencia por opción quedó diferida (spec PA-8).
- Ningún cambio en `front/src/lib/audit/**`, `front/src/lib/supabase/**`, `front/src/lib/auth/**`, `supabase/functions/**` ni `next.config.ts` (spec 3).
- El E2E solo llega al resumen con un hub falso, que no existe (ERP-330 T-12). Sin él, el recorrido con precios queda en tests de la vista y de la acción, y en una corrida opcional contra apidev que necesita tu autorización.

## 1. Resumen del enfoque

La base y el modelo ya están. La A llega a una pantalla que el PAS usa, con lo que ya hay en memoria y sin escribir datos. La B agrega todo lo que hace falta para que exista un PDF, de la base a la pantalla, porque ninguna de sus partes sirve sola. La migración va en la B, que es la primera en llamar a `registrar_propuesta`.

## 2. Antes de implementar

- [ ] Spec en estado `Aprobada`, sin supuestos ni preguntas abiertas. PA-1 a PA-5 están resueltas desde el 2026-12-18. La enmienda, PA-7, PA-8 y los supuestos se cerraron el 2026-12-22. PA-6 y PA-9 (frames) también. Falta medir SUP-15, en T-10.
- [ ] Ramas creadas, una por rebanada desde `origin/main` (tabla 3).
- [ ] Plan de nivel 3 mostrado y aprobado por otra persona antes de seguir con la rebanada B (`docs/RISK.md`). T-17 se escribió en local con la aprobación de Yaco y le falta la de otra persona. En el PR #123 no quedó registrada esa aprobación, así que la revisión de la B incluye la función y las políticas de la 1.
- [ ] Docker y la CLI de Supabase disponibles para `./scripts/verify.sh db` (`docs/politica-evidencia.md`).
- [ ] Antes de cada rebanada, releer en `front/node_modules/next/dist/docs/` las guías de Server Actions (`app/guides/server-actions.md`), seguridad de datos (`app/guides/data-security.md`), segmentos dinámicos (`app/api-reference/file-conventions/dynamic-routes.md`) y Route Handlers (`app/api-reference/file-conventions/route.md`).
- [ ] Los frames siguen existiendo y coinciden con 2.1, actualizada según la respuesta a PA-9. Se verifica con `get_metadata` antes de cada rebanada.

### 2.1 Figma por tarea de front

Archivo `dqM3vmFc3i8F3FyKIqiXvD`, base `https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/`. Orden: wireframe mobile, wireframe escritorio, alta fidelidad mobile, alta fidelidad escritorio. Se implementa la alta fidelidad.

| Tarea | Frames |
|---|---|
| T-8 (documento PDF) | C1 PDF completo `297:3`, `297:3950` · C2 PDF sin comentario `297:59`, `297:4008`. El logo de HOM ya está dibujado (spec PA-6). |
| T-12 (vista del resumen, rebanada A) | A1 `290:3`, `293:4980`, `293:6374`, `295:3800` · A2 `290:164`, `293:5158`, `293:6537`, `295:3970` · A3 `290:325`, `293:5336`, `293:6700`, `295:4140` |
| T-19 (generar, rebanada B) | A4 `290:486`, `293:5514`, `293:6863`, `295:4310` · A5 `290:647`, `293:5692`, `293:7026`, `295:4480` · A6 `290:810`, `293:5872`, `293:7191`, `295:4652`. La vista previa de A1 a A6 lleva el logo de HOM (spec PA-6). A7 `290:975`, `293:6054`, `293:7358`, `295:4826` no está vigente y no se implementa |
| T-13 (contenedor del resumen) | Los de T-12. El contenedor decide qué estado se ve |
| T-14 (propuesta generada) | B1 `290:1137`, `293:6233`, `293:7520`, `295:4995` |
| T-15 (retirar la provisoria) | Dejan de usarse «Próximo paso (provisoria) · Con selección» `210:740`, `212:831`, `212:3772`, `212:4806`. Su borrado lo hace Yaco |

Estados sin frame:
- «Reemplazada». Sin pantalla (spec SUP-9).
- Cargando. No existe. El resumen se arma desde el estado en memoria.
- Vacío. Sin selección, la pantalla redirige a `/cotizar/resultado`.
- Plan que ya no se ofrece en A6. Está en la nota del frame.

## 3. Rebanadas (PRs)

> Cada rebanada es un PR vertical: un objetivo funcional que atraviesa las capas necesarias, integrable por sí solo y con su verificación. Una rama y un worktree por rebanada, desde `origin/main`.

| # | Rama | Qué puede hacer o comprobar el usuario | Tareas | Verificación | Depende de | Crítica (ítem) |
|---|---|---|---|---|---|---|
| 1 | `erp-95-propuesta-datos` | Nada. Rebanada técnica, ya mergeada | T-1, T-2, T-3, T-4 | `./scripts/verify.sh db` | spec Aprobada | sí. Nivel 3 con aprobación previa de otra persona (`supabase/migrations/**`, `supabase/tests/**`). RLS, Storage, auditoría y concurrencia |
| 2 | `erp-95-propuesta-modelo` | Nada. Rebanada técnica, ya mergeada | T-5, T-6 | `cd front && npm test -- propuesta estado`, `./scripts/verify.sh front` | spec Aprobada | no. Nivel 2 (`front/src/lib/cotizar/**`). Toca tests existentes de `estado.test.ts` |
| A | `erp-95-ajuste-spec` | El PAS toca «Armar propuesta», revisa cliente, vehículo y opciones con su suma estimada, escribe el comentario y vuelve a corregir lo que haga falta | T-18, T-12, T-13, T-15, T-16 | `./scripts/verify.sh front`, `cd front && npm run e2e -- cotizar-propuesta.spec.ts` | 2, spec PA-9 | no por ruta (nivel 2). Nivel 3 por impacto, según el diff final. Escribir el comentario solo lo prueba el E2E con precios, que no corre por defecto, y se modifican tests existentes, que piden la aprobación de otra persona. Cambia el redondeo que muestra «Comparar primas» en casos de tres decimales. E2E y revisión de Yaco antes del merge |
| B | `erp-95-propuesta-pdf` | El PAS toca «Generar PDF», la propuesta queda guardada y abre el PDF para el cliente | T-17, T-7, T-8, T-9, T-10, T-11, T-14, T-19, T-20 | `./scripts/verify.sh db`, `./scripts/verify.sh front`, `cd front && npm audit --audit-level=high`, `cd front && npm run e2e -- cotizar-propuesta.spec.ts` | A, spec PA-9 | sí. Nivel 3 con aprobación previa de otra persona (`supabase/migrations/**`, `supabase/tests/**`). Reemplaza una función `SECURITY DEFINER`, suma una dependencia y escribe datos personales y persistentes, Storage y concurrencia |

Archivos por rebanada:
- 1: `supabase/migrations/20261218120000_auditoria_propuesta.sql`, `20261218120100_propuesta.sql`, `20261218120200_propuesta_storage.sql`, `20261218120300_registrar_propuesta.sql`, `supabase/tests/propuesta_rls.sql`.
- 2: `front/src/lib/cotizar/propuesta.ts`, `propuesta.test.ts`, `estado.ts`, `estado.test.ts`.
- A: `front/src/lib/cotizar/propuesta.ts`, `propuesta.test.ts`, `propuesta.paridad.test.ts`, `comparacion.ts`, `resultado.ts`, `resultado.test.ts`, `front/src/components/cotizar/resumen-propuesta.tsx`, `resumen-propuesta.test.tsx`, `front/src/app/(app)/cotizar/propuesta/page.tsx`, `page.test.tsx`, borra `propuesta-provisoria.tsx` y `propuesta-provisoria.test.tsx`, `front/e2e/cotizar-propuesta.spec.ts`, spec, plan, INDEX y CU-13.
- B: `supabase/migrations/20261222120000_propuesta_ajuste.sql`, `supabase/tests/propuesta_rls.sql`, `front/package.json`, `front/package-lock.json`, en `front/src/lib/cotizar/` `propuesta-pdf.tsx`, `propuestas.ts`, `propuestas.supabase.ts` y `propuestas.acciones.ts` con sus tests, `front/src/app/(app)/propuestas/[id]/pdf/route.ts`, `route.test.ts`, `front/src/components/cotizar/propuesta-generada.tsx`, `propuesta-generada.test.tsx`, `resumen-propuesta.tsx`, `resumen-propuesta.test.tsx`, `front/src/app/(app)/cotizar/propuesta/generada/page.tsx`, `page.test.tsx`, `front/e2e/cotizar-propuesta.spec.ts`.

Las rebanadas 1 y 2 son solo técnicas y se mergearon antes de que la guía definiera el corte vertical. La 1 deja la tabla, los permisos y `registrar_propuesta`, que usa la B, y se verificó sola con `./scripts/verify.sh db`. La 2 deja el modelo, que usan la A y la B, y se verificó sola con sus tests. Lo que faltaba se reagrupó en A y B, que son verticales.

La B es grande. No se divide por tamaño, porque un PDF que no se guarda o no se abre no le sirve al PAS (`AGENTS.md`, Trabajo, punto 2).

## 4. Tareas

> Orden = orden de ejecución. Marcar `[x]` al terminar cada una.

### Fase 1. Base de datos

- [x] **T-1. Auditoría de la generación**
  - **Qué:** `ALTER TYPE accion_auditoria ADD VALUE 'propuesta-generada'` y `ALTER TABLE auditoria ADD COLUMN referencia uuid NULL`. Archivo propio, porque el valor nuevo no se puede usar en la misma transacción (spec 4.3). Comentario de cabecera con reversibilidad, como `20261201120000_asegurado_cotizar.sql`. La columna se puede quitar. El valor de enum no se puede quitar sin recrear el tipo, y se anota.
  - **Archivos:** `supabase/migrations/20261218120000_auditoria_propuesta.sql` (nuevo).
  - **Depende de:** ninguna.
  - **Cubre:** RN-4, CA-14.
  - **Verificación:** `./scripts/verify.sh db` aplica todas las migraciones desde cero y corre los tests existentes sin cambios.

- [x] **T-2. Tablas, índices y lectura propia**
  - **Qué:** tipo `estado_propuesta`, tablas `propuesta` y `propuesta_opcion` (con `firma` opcional, sin verificar, PA-7) con las columnas, FK, CHECK e índices de la spec 4.3, incluido el único parcial `(id_productor, cotizacion_id) WHERE estado = 'generada'`. RLS `ENABLE` y `FORCE`, políticas de lectura propia, `REVOKE ALL FROM anon, authenticated` y `GRANT SELECT TO authenticated`.
  - **Archivos:** `supabase/migrations/20261218120100_propuesta.sql` (nuevo), `supabase/tests/propuesta_rls.sql` (nuevo).
  - **Depende de:** T-1.
  - **Cubre:** RN-13, CA-15.
  - **Verificación:** el test, en una transacción con `ROLLBACK` como `supabase/tests/poliza_select_propio.sql`, siembra dos PAS con una propuesta cada uno como `postgres`. Con `request.jwt.claims` y `SET LOCAL ROLE authenticated` comprueba: cada PAS lee solo su propuesta y sus opciones; `INSERT`, `UPDATE` y `DELETE` directos fallan con `insufficient_privilege`; `anon` no lee. Como `postgres`, un segundo `generada` de la misma cotización y productor viola el índice; prima 0, moneda `EUR`, comentario de 501 caracteres y `reemplazada` sin `reemplazada_en` violan sus CHECK.

- [x] **T-3. Bucket y permisos de Storage**
  - **Qué:** bucket `propuestas` privado, 5 MB, solo `application/pdf`. Políticas `INSERT`, `SELECT` y `DELETE` sobre `storage.objects` para la carpeta propia. `DELETE` solo sin propuesta que referencie el archivo. Sin `UPDATE`.
  - **Archivos:** `supabase/migrations/20261218120200_propuesta_storage.sql` (nuevo), `supabase/tests/propuesta_rls.sql`.
  - **Depende de:** T-2.
  - **Cubre:** CA-15, CA-17.
  - **Verificación:** bloque nuevo del test con filas en `storage.objects` como `authenticated`. Un PAS inserta en su carpeta y no en la de otro. No lee objetos ajenos. Borra un objeto propio sin propuesta y no puede borrar uno referenciado. No actualiza. El bucket existe con `public = false`.

- [x] **T-4. Función `registrar_propuesta`**
  - **Qué:** la función de la spec 4.3, pasos 1 a 8, `SECURITY DEFINER`, `SET search_path = ''`, `REVOKE ALL FROM PUBLIC, anon` y `GRANT EXECUTE TO authenticated`. Excepciones con prefijo `propuesta:` y los motivos `invalida`, `sin_archivo` y `sin_permiso`. Sin ventana de vigencia. Acepta `firma` opcional por opción y la guarda sin verificar (PA-7).
  - **Archivos:** `supabase/migrations/20261218120300_registrar_propuesta.sql` (nuevo), `supabase/tests/propuesta_rls.sql`.
  - **Depende de:** T-3.
  - **Cubre:** RN-4, RN-7, RN-8, RN-9, RN-10, RN-12, RN-13, CA-4, CA-9, CA-10, CA-11, CA-12, CA-14, CA-15.
  - **Verificación:** bloque nuevo del test, como `authenticated`.
    - Acepta una `p_cotizada_en` de hace 3 días y guarda la `firma` de una opción, con NULL en la otra y en las que llegan sin firma.
    - Registra una propuesta con su objeto y deja una fila `generada`, sus opciones y una fila de `auditoria` con `referencia`.
    - Una segunda con la misma cotización deja la primera `reemplazada` con fecha.
    - Rechaza con su motivo: sin objeto, `p_cotizada_en` NULL, `firma` que no es texto, dos destacadas, destacada que no es la más barata, comentario de 501, `p_id_asegurado` de otro PAS, rol distinto de PAS y `anon`.
    - Después de cada rechazo no quedan filas nuevas en `propuesta` ni en `auditoria`.
    - Con `id_asegurado` NULL no crea fila en `asegurado`.
    - Para la concurrencia, el test corre dos llamadas seguidas en la misma transacción y comprueba que queda una sola `generada`. El bloqueo entre sesiones distintas se revisa en el PR con dos `psql` a mano, y se declara en «Qué NO se verificó» si no se corre.

### Fase 2. Modelo puro y estado

- [x] **T-5. Modelo de la propuesta**
  - **Qué:** `propuesta.ts` con los tipos de la spec 4.3 y las funciones `resumenDePropuesta`, `validarComentario`, `leerEntradaPropuesta` y `rotulos`. `rotulos` y `resumenDePropuesta` reusan `planesElegidos` y `destacada` de `comparacion.ts`. También la constante del tope del comentario.
  - **Archivos:** `front/src/lib/cotizar/propuesta.ts` (nuevo), `propuesta.test.ts` (nuevo).
  - **Depende de:** ninguna.
  - **Cubre:** RN-2, RN-9, RN-10, RN-11, RN-16, CA-1, CA-11, CA-16.
  - **Verificación:** tests de resumen sin cliente, sin vehículo y sin planes; destacada primero; empate; comentario de 500 y de 501; comentario solo con espacios; entrada con `estimado: true`, con `error`, con prima 0, con moneda inválida, con 51 opciones y con `consultadaEn` texto. `npm test -- propuesta` pasa.

- [x] **T-6. Comentario y propuesta en el estado**
  - **Qué:** `comentario?` y `propuesta?` en `EstadoCotizacion`. Acciones `escribirComentario` y `propuestaGenerada`. `sinResultado` conserva los dos campos. `elegirRamo`, `elegirCliente`, `quitarCliente` y `descartar` los borran (spec 4.3).
  - **Archivos:** `front/src/lib/cotizar/estado.ts`, `estado.test.ts`.
  - **Depende de:** T-5.
  - **Cubre:** CA-3, CA-13, SUP-6, SUP-7.
  - **Verificación:** tests nuevos de cada acción y de qué acciones conservan o borran los campos. Los tests existentes con igualdad completa del estado se revisan uno por uno. Si alguno cambia, el PR lo marca como test existente modificado.

### Rebanada A. El PAS revisa el resumen de la propuesta

- [x] **T-18. Suma y nombre de Sancor en el modelo**
  - **Qué:** `OpcionPropuesta` suma `sumaEstimada`. `opcionesDePlanes` recibe el valor de referencia del vehículo (spec SUP-16). `nombreCompania` suma `prov_sancor_seguros`. Se comprueba el hallazgo de Codex en el PR #124, que el resumen redondee igual que `formatearPrima`, con primas como `100.005`.
  - **Archivos:** `front/src/lib/cotizar/propuesta.ts`, `propuesta.test.ts`, `propuesta.paridad.test.ts`, `resultado.ts`, `resultado.test.ts`, `comparacion.ts` (`redondearPrima` pasa a `resultado.ts` y `formatearPrima` la usa).
  - **Depende de:** T-5.
  - **Cubre:** RN-18, CA-22.
  - **Verificación:** tests con y sin suma, con Sancor y Mercantil juntos y con primas de tres decimales. `npm test -- propuesta resultado` pasa.

- [x] **T-12. Vista pura del resumen**
  - **Qué:** `VistaResumenPropuesta` con los bloques y textos de la spec 4.2. Estados A1, A2 y A3 por props: comentario vacío, escrito y con error de largo. A4, A5 y A6 llegan en la rebanada B (T-19). Hasta entonces «Generar PDF» se ve deshabilitado, porque la acción no existe. La vista previa muestra el logo de HOM con `next/image` y `/hom-logo.png`, como `top-bar.tsx`. Encabezado con `Encabezado` y «‹ Volver a elegir».
  - **Archivos:** `front/src/components/cotizar/resumen-propuesta.tsx` (nuevo), `resumen-propuesta.test.tsx` (nuevo).
  - **Depende de:** T-5, T-18, spec PA-9.
  - **Figma:** ver 2.1, fila T-12.
  - **Cubre:** CA-1, CA-11, CA-19, CA-22, RN-17, RN-18.
  - **Verificación:** tests con `renderToStaticMarkup`, como `tarjeta-compania.test.tsx`. Un caso por estado: A1 con `0/500` y el logo de HOM en la vista previa; A2 con el contador; A3 con el mensaje. Suma estimada en cada opción, y «No informada» sin valor. «Generar PDF» deshabilitado en los tres. Destacada primero. El comentario se escapa como texto.

- [x] **T-13. Contenedor y ruta del resumen**
  - **Qué:** `ResumenPropuesta` lee el estado, arma el resumen, redirige sin selección. El comentario despacha `escribirComentario`. `page.tsx` verifica sesión y rol, lee el nombre del PAS con `UsuarioRepoSupabase.porId` y monta el contenedor. «Corregir datos» del cliente enlaza a `/cotizar/asegurado` sin cambiar el reductor (spec PA-5).
  - **Archivos:** `front/src/components/cotizar/resumen-propuesta.tsx`, `resumen-propuesta.test.tsx`, `front/src/app/(app)/cotizar/propuesta/page.tsx`, `page.test.tsx`.
  - **Depende de:** T-6, T-12.
  - **Figma:** ver 2.1, fila T-13.
  - **Cubre:** CA-2, CA-3.
  - **Verificación:** tests con `CotizacionProvider inicial` y `renderToStaticMarkup`. Sin selección no se ve nada. Con selección se ve A1. El repo no tiene jsdom (ERP-104 T-7), así que la navegación se cubre en T-16.

- [x] **T-15. Retirar la propuesta provisoria**
  - **Qué:** borrar `propuesta-provisoria.tsx` y su test. Pedir a Yaco que borre los frames «Próximo paso (provisoria)».
  - **Archivos:** `front/src/components/cotizar/propuesta-provisoria.tsx`, `propuesta-provisoria.test.tsx` (se borran).
  - **Depende de:** T-13.
  - **Cubre:** CA-19.
  - **Verificación:** `rg "propuesta-provisoria|PropuestaProvisoria" front/src` sin resultados. `./scripts/verify.sh front` pasa. El PR lista los tests borrados.

- [x] **T-16. E2E del resumen**
  - **Qué:** `cotizar-propuesta.spec.ts` contra Supabase local, en escritorio y mobile. Siempre corre la entrada a `/cotizar/propuesta` sin planes elegidos. El recorrido con precios (selección, resumen, comentario largo y corto, volver a elegir, corregir vehículo y cliente) necesita catálogo y precios, y queda detrás de `E2E_MERCANTIL_REAL=1`, porque contra apidev registra cotizaciones reales.
  - **Archivos:** `front/e2e/cotizar-propuesta.spec.ts` (nuevo).
  - **Depende de:** T-13, T-15.
  - **Cubre:** CA-1, CA-2, CA-3, CA-11, CA-19, CA-22.
  - **Verificación:** `cd front && npm run e2e -- cotizar-propuesta.spec.ts`. El recorrido con precios se corrió contra un hub falso temporal, que no está en el repo. No se corrió contra apidev.

### Rebanada B. El PAS genera el PDF y lo abre

- [x] **T-17. Migración de ajuste**
  - **Qué:** migración nueva, porque las de la rebanada 1 ya están en `main`. Agrega a `propuesta_opcion` `firma` y `suma_estimada`, las dos NULL. Reemplaza `registrar_propuesta` con la misma firma de argumentos, sin la ventana de 30 minutos ni el motivo `caducada`, y con la validación de los campos nuevos (spec 4.3). El contenido de `9cba638` se usa como base.
  - **Hallazgo de Codex en el PR #123:** borrar el PDF mientras se registra la propuesta puede dejar una fila sin archivo. Se reproduce con dos sesiones y se corrige acá. El borrado y el registro toman el mismo candado, en los dos órdenes. La política de borrado llama a `propuesta_pdf_sin_uso`, una función nueva sin permisos elevados.
  - **Archivos:** `supabase/migrations/20261222120000_propuesta_ajuste.sql` (nuevo), `supabase/tests/propuesta_rls.sql`.
  - **Depende de:** T-4. Hecha en local. Viaja en la rama de la rebanada B, porque nada la usa antes.
  - **Cubre:** RN-7, RN-18, CA-10, CA-21, CA-22.
  - **Verificación:** `./scripts/verify.sh db`. Acepta una `p_cotizada_en` de hace 3 días. Guarda firma y suma, y NULL cuando faltan. Rechaza firma que no es texto, y suma 0 o que no es número. Los dos casos `caducada` del test actual cambian por decisión del 2026-12-19, y el PR los marca como test existente modificado. Prueba manual con dos `psql` del reemplazo concurrente y del borrado concurrente.

- [x] **T-7. Dependencia `@react-pdf/renderer`**
  - **Qué:** `npm install @react-pdf/renderer@4.9.2` en `front/`. Antes de instalar, revisar de nuevo con `npm view` versión, fecha y licencia, y anotarlo en el PR.
  - **Archivos:** `front/package.json`, `front/package-lock.json`.
  - **Depende de:** ninguna.
  - **Cubre:** decisión «Librería» de la spec, sección 4, «Decisiones técnicas».
  - **Verificación:** `npm ci` limpio, `npm audit --audit-level=high` sin hallazgos nuevos, `npm run build` sin cambiar `next.config.ts`.

- [x] **T-8. Plantilla A4 de la propuesta**
  - **Qué:** `propuesta-pdf.tsx` con `import "server-only"`. Recibe `ResumenPropuesta`, el nombre del PAS y la fecha de generación, y devuelve el `Uint8Array` con `renderToBuffer`. Separa el armado de textos y filas, una función pura `modeloDelPdf`, del dibujo. Fechas con `es-AR` y `America/Argentina/Buenos_Aires` (SUP-3). Helvetica (SUP-8). Encabezado con el logo de HOM. Lee `front/public/hom-logo.png` con `readFile(join(process.cwd(), "public", "hom-logo.png"))` en la primera generación, lo guarda en memoria del proceso y lo pasa a `<Image>` como `{ data, format: "png" }` (spec 4, «Logo del PDF»). Si la lectura falla, lanza y la acción responde `error`.
  - **Archivos:** `front/src/lib/cotizar/propuesta-pdf.tsx` (nuevo), `propuesta-pdf.test.tsx` (nuevo).
  - **Depende de:** T-7, T-18, spec PA-9.
  - **Figma:** ver 2.1, fila T-8.
  - **Cubre:** RN-6, RN-9, RN-14, RN-17, CA-5, CA-20.
  - **Verificación:** tests de `modeloDelPdf` con y sin comentario, con una y tres opciones, rótulos, fecha a las 23:30 UTC que en Buenos Aires es otro día, leyenda exacta, suma estimada por fila, «No informada» sin suma, y ausencia de comisión, descuento y condiciones. Prueba de humo: el buffer empieza con `%PDF-`, tiene un `/MediaBox` de 595,28 × 841,89 y un objeto `/Subtype /Image`, el logo. El `/MediaBox` se compara con una expresión regular, porque react-pdf 4.9.2 escribe `[0 0 595.280029 841.890015]` (medido en el prototipo de la spec). Si el texto de la página queda comprimido y no se puede leer en el test, el contenido se cubre con `modeloDelPdf` y se adjunta al PR una captura de C1 y C2 generados.

- [x] **T-9. Repositorio de propuestas**
  - **Qué:** interfaz `PropuestasRepo` y `PropuestasRepoSupabase`, con `import "server-only"`, como `clientes.supabase.ts`. `guardar` sube con `upsert: false`, llama a `rpc("registrar_propuesta")`, borra el archivo si el RPC falla y registra `propuesta.pdf_huerfano` si el borrado falla. `urlDelPdf` lee `pdf_path` por RLS y firma 60 segundos (SUP-2).
  - **Archivos:** `front/src/lib/cotizar/propuestas.ts` (nuevo), `propuestas.supabase.ts` (nuevo), `propuestas.supabase.test.ts` (nuevo).
  - **Depende de:** T-4, T-5.
  - **Cubre:** CA-4, CA-6, CA-17.
  - **Verificación:** tests con un cliente de Supabase simulado. Orden subida y luego RPC. Borrado tras un RPC fallido. Log sin datos del cliente cuando el borrado también falla. `null` para una propuesta que no se lee. URL pedida con 60 segundos. `rg "@supabase" front/src/lib/cotizar` solo encuentra los archivos `*.supabase.ts`.

- [x] **T-10. Server Action `generarPropuestaAccion`**
  - **Qué:** el contrato de la spec 4.4. Valida sesión y rol, lee la entrada con `leerEntradaPropuesta`, valida el vehículo con `vehiculoDesdeEntrada`, relee el cliente existente con `ClientesRepoSupabase.obtenerCliente`, lee el nombre del PAS con `UsuarioRepoSupabase.porId`, crea `id` y, si falta, `cotizacionId`. Consulta de nuevo al hub con el cliente y el vehículo, compara los planes elegidos con los nuevos y, si alguno cambió, responde `{ tipo: "cambiaron", planes, cambios }` sin armar nada (spec 4.4, RN-7, PA-7). Sin cambios, usa la hora de la consulta nueva como `consultadaEn`, arma el PDF y llama a `guardar`. Cualquier error de la función o del hub se traduce a `{ tipo: "error" }`, con un log sin datos personales. Valida la forma, sin verificar firma (spec PA-3, PA-7).
  - **Archivos:** `front/src/lib/cotizar/propuestas.acciones.ts` (nuevo), `propuestas.acciones.test.ts` (nuevo).
  - **Depende de:** T-6, T-8, T-9.
  - **Cubre:** RN-1, RN-3, RN-5, RN-7, RN-10, RN-12, CA-4, CA-9, CA-10, CA-16, CA-20.
  - **Verificación:** tests con repos dobles, como `cotizador.acciones.test.ts`. Sin sesión o con rol de red, lanza. Entrada inválida, plan estimado o prima 0 responden `error` sin llamar a `guardar`. Un precio distinto, un plan que ya no viene o uno con error o estimado en la consulta nueva responden `cambiaron` con el antes y el ahora, sin armar el PDF ni llamar a `guardar`. Un hub que no responde da `error`. Sin cambios, `guardar` recibe la hora de la consulta nueva. Un cliente existente usa los datos leídos de la base y no los del navegador. Un cliente que no se lee responde `error`. Un fallo al armar el PDF, como el logo ilegible, responde `error` sin llamar a `guardar`. Sin `cotizacionId` crea uno y con él lo reusa. Los tests usan un hub doble. Ningún test llama al hub real. Para SUP-15, `npm run build` y búsqueda de `public/hom-logo.png` en los `.nft.json` de `.next/server` de la ruta `/cotizar/propuesta`. Si no aparece, se para y se consulta, porque la salida toca `next.config.ts`.

- [x] **T-11. Ruta «Ver PDF»**
  - **Qué:** Route Handler `GET` en `/propuestas/[id]/pdf`. `verifySession`, rol PAS, `id` con forma de uuid, `urlDelPdf` y `redirect` 302. 404 en cualquier otro caso.
  - **Archivos:** `front/src/app/(app)/propuestas/[id]/pdf/route.ts` (nuevo), `route.test.ts` (nuevo).
  - **Depende de:** T-9.
  - **Cubre:** CA-8, CA-17.
  - **Verificación:** tests con repo doble. Propia redirige a la URL firmada. Ajena, inexistente o con id inválido responde 404. Rol de red responde 404. `./scripts/verify.sh db` sigue cubriendo la lectura ajena por RLS (T-2 y T-3).

- [x] **T-14. Propuesta generada**
  - **Qué:** ruta `/cotizar/propuesta/generada` con `verifySession` y rol PAS. Vista pura `VistaPropuestaGenerada` con los textos de B1 y contenedor que lee `estado.propuesta`. Sin propuesta en el estado vuelve a `/cotizar/propuesta`. «Ver PDF» es un enlace a `/propuestas/<id>/pdf` con `target="_blank"` y `rel="noopener"`. «Enviar a <cliente>» se muestra deshabilitado (spec PA-4). «Volver al inicio» enlaza a `inicioDelRol("pas")`.
  - **Archivos:** `front/src/components/cotizar/propuesta-generada.tsx` (nuevo), `propuesta-generada.test.tsx` (nuevo), `front/src/app/(app)/cotizar/propuesta/generada/page.tsx` (nuevo), `page.test.tsx` (nuevo).
  - **Depende de:** T-6, T-11.
  - **Figma:** ver 2.1, fila T-14.
  - **Cubre:** CA-8, CA-19.
  - **Verificación:** tests de la vista con el nombre del cliente en el subtítulo y en el botón, el enlace de «Ver PDF» con el id, «Volver al inicio» a `/pendientes`, y «Enviar a <cliente>» deshabilitado. Test de la página por rol, como `front/src/app/(app)/cotizar/propuesta/page.test.tsx`.

- [x] **T-19. Generar desde el resumen**
  - **Qué:** habilita «Generar PDF» y suma A4, A5 y A6 a `VistaResumenPropuesta` y su contenedor. Guarda la promesa en curso para no llamar dos veces, llama a `generarPropuestaAccion`, despacha `propuestaGenerada` y navega a `/cotizar/propuesta/generada`. `cambiaron` reemplaza `resultado` y `seleccion` con los precios nuevos y pasa a A6. `error` o un rechazo de la promesa pasan a A5.
  - **Archivos:** `front/src/components/cotizar/resumen-propuesta.tsx`, `resumen-propuesta.test.tsx`.
  - **Depende de:** T-10, T-13, T-14, spec PA-9.
  - **Figma:** ver 2.1, fila T-19.
  - **Cubre:** CA-4, CA-6, CA-7, CA-10, CA-19, RN-7, RN-15.
  - **Verificación:** un caso por estado. A4 con «Generando PDF…» y los enlaces y el campo deshabilitados. A5 con el aviso y «Reintentar». A6 con el aviso, el antes y el ahora de cada plan, la selección nueva y «Generar PDF» habilitado. En A3 el botón sigue deshabilitado. La función de generar, probada aparte del componente, llama una sola vez a la acción con dos toques seguidos y traduce cada respuesta a su estado.

- [x] **T-20. E2E de la generación**
  - **Qué:** suma a `cotizar-propuesta.spec.ts` «Generar PDF», B1, «Ver PDF» y precios que cambian entre dos consultas. Usa un servidor falso nuevo, aprobado por Yaco el 2026-12-22, que responde precios y catálogo de prueba y reenvía el resto a Supabase local. Es el modo por defecto de Playwright. Con `E2E_MERCANTIL_REAL=1` se usan las Edge Functions reales, y las pruebas de generación se saltean.
  - **Archivos:** `front/e2e/cotizar-propuesta.spec.ts`, `front/e2e/support/servidor-falso.mjs` (nuevo), `front/e2e/support/datos.ts`, `front/playwright.config.ts`.
  - **Depende de:** T-11, T-14, T-16, T-19.
  - **Cubre:** CA-4, CA-8, CA-10, CA-19.
  - **Verificación:** `cd front && npm run e2e -- cotizar-propuesta.spec.ts` pasa en los dos proyectos.

## 5. Trazabilidad con la spec

| Criterio de la spec | Tareas |
|---|---|
| CA-1 | T-5, T-12, T-18 |
| CA-2 | T-13, T-16 |
| CA-3 | T-6, T-13, T-16 |
| CA-4 | T-4, T-9, T-10, T-19, T-20 |
| CA-5 | T-8 |
| CA-6 | T-9, T-19 |
| CA-7 | T-19 |
| CA-8 | T-11, T-14, T-20 |
| CA-9 | T-4, T-10 |
| CA-10 | T-4, T-10, T-17, T-19, T-20 |
| CA-11 | T-4, T-5, T-12 |
| CA-12 | T-4 |
| CA-13 | T-6 |
| CA-14 | T-1, T-4 |
| CA-15 | T-2, T-3, T-4 |
| CA-16 | T-5, T-10 |
| CA-17 | T-3, T-9, T-11 |
| CA-19 | T-12, T-14, T-15, T-16, T-19, T-20 |
| CA-20 | T-8, T-10 |
| CA-21 | T-17 |
| CA-22 | T-8, T-12, T-17, T-18 |

CA-18 se retiró de la spec el 2026-12-18 (PA-1, logo fijo de HOM).

## 6. Riesgos y puntos de atención

| Riesgo | Mitigación / cómo detectarlo |
|---|---|
| Un error de RLS expone propuestas o PDFs con datos personales a otro PAS | Tests de T-2, T-3 y T-4 con dos PAS y `anon`. Revisión previa de otra persona en la rebanada 1. CodeQL en el PR |
| `registrar_propuesta` es `SECURITY DEFINER` y salta la RLS | `search_path` vacío, filtro por `auth.uid()` en cada sentencia, validación de todos los argumentos y tests de rechazo de T-4 |
| Un PDF queda subido sin fila | Borrado en `guardar` y log `propuesta.pdf_huerfano`. La limpieza automática es una Tarea aparte (SUP-11) |
| El valor nuevo del enum de auditoría no se puede revertir | Migración propia (T-1) con la reversión documentada. Se aplica en local y CI. En producción la aplica una persona |
| El PDF difiere de C1 y C2 por la fuente, el ancho de la tabla o el logo | Capturas de C1 y C2 en el PR de la rebanada B y comparación con los frames vigentes tras PA-9 |
| El logo de HOM no llega al servidor desplegado (spec SUP-15) | Búsqueda en los `.nft.json` tras `npm run build` en T-10. Si falta, se consulta antes de tocar `next.config.ts`. Mientras tanto, un logo ilegible lleva a A5 sin guardar nada (CA-20) |
| Un PAS registra precios inventados con forma válida (spec PA-3) | Límite aceptado por Yaco. La acción compara con el hub antes de generar y la función rechaza forma inválida. Una llamada directa a la función con precios inventados sigue posible hasta que exista la firma (PA-7). Se declara en el PR |
| `@react-pdf/renderer` suma peso al servidor o una vulnerabilidad | `npm audit` en T-7. Next ya la deja fuera del bundle. Se revisa el tiempo de `npm run build` antes y después |
| El hub tarda o no responde en la consulta nueva | La acción responde `error` y no genera. Rige el tiempo de espera del hub, hoy 25 s para Automotor |
| El servidor falso responde distinto que el hub real | Los contratos se validan en `hub.http.ts` y sus tests. Una corrida contra apidev necesita autorización y se declara en el PR si no se hizo |
| Entre la A y la B, el PAS ve «Generar PDF» deshabilitado | Reemplaza a la provisoria, que hoy tampoco avanza. Se declara en el PR de la A |
| La B junta base, dependencia y pantallas y es difícil de revisar | Commits por tarea en el orden del plan y mapa de lectura en el PR |

## 7. Validación final

- [ ] Verificaciones aplicables de `docs/politica-evidencia.md` ejecutadas y resultados comprobados. Por rebanada, los comandos de la tabla 3
- [ ] Todos los criterios de aceptación de la spec recorridos y marcados, con su prueba o la nota de por qué no
- [ ] Spec actualizada si el diseño cambió durante la implementación
- [ ] Cada PR declara su nivel de riesgo y su motivo, el mapa criterio a prueba y «Qué NO se verificó»
- [ ] PR abierto, revisado por otra persona en la B y por Yaco en las dos
- [ ] Aviso a Yaco para borrar los frames «Próximo paso (provisoria)» tras la rebanada A
- [ ] Tras el merge de cada rebanada: limpieza ofrecida (solo borrar con confirmación)

## 8. Bitácora de ejecución

| Fecha | Tarea | Nota |
|---|---|---|
| 2026-12-18 | Plan | Versión inicial (borrador) junto con la spec |
| 2026-12-18 | Plan | Decisiones de Yaco sobre PA-1 a PA-5. Sin contingencia de logo por broker. T-8 incrusta el logo fijo de HOM y corrige la comparación del `/MediaBox`. T-10 comprueba SUP-15. T-12 pasa a A1 a A6. CA-18 sale y entra CA-20. PA-6 bloquea la aprobación de la spec |
| 2026-12-18 | T-1 a T-4 | Rebanada 1 implementada en la rama `erp-95-propuesta-datos`. `./scripts/verify.sh db` pasa (exit 0). El test usa `storage.allow_delete_query` para simular la API de Storage, porque el trigger `storage.protect_delete` bloquea el DELETE por SQL. Sin commit ni PR todavía |
| 2026-12-19 | T-2, T-4, T-10, T-12, T-13 | Decisión de Yaco (spec PA-7). Sin ventana de 30 minutos. La acción consulta de nuevo al hub y compara. `propuesta_opcion.firma` opcional y sin verificar. Se quita el motivo `caducada`. El frame de A6 hay que redibujarlo. Test nuevo (a2) en `propuesta_rls.sql` |
| 2026-12-20 | T-5, T-6 | Rebanada 2 implementada en la rama `erp-95-propuesta-modelo`. Se agregó `opcionesDePlanes` y `MAX_OPCIONES` a `propuesta.ts`. `destacada` de `comparacion.ts` compara primas redondeadas, igual que `registrar_propuesta`, y `rotulos` usa la misma regla (`posicionDestacada`). `resumenDePropuesta` devuelve un resultado con motivo: `incompleta` o `comentario_largo`. `leerEntradaPropuesta` deja el vehículo como `unknown`: lo valida la acción con `vehiculoDesdeEntrada` |
| 2026-12-22 | Plan, T-17, T-18 | Se restaura la decisión del 2026-12-19 y se suma la rebanada 2b con las decisiones de Mateo (spec, sección 11). Las tareas nuevas usan los números 17 y 18 para no renumerar las citadas en los PR |
| 2026-12-22 | T-17, T-18 | Rebanada 2b implementada en local, sin commit ni PR. `verify.sh front` (68 archivos, 800 tests, build) y `verify-db.sh` pasan. Con dos sesiones de `psql` en una base descartable, el borrado concurrente dejaba una propuesta sin archivo en los dos órdenes. Con la migración, borrar primero lleva a `sin_archivo` y registrar primero conserva el PDF. Dos registros de la misma cotización dejan una `generada` y una `reemplazada` |
| 2026-12-22 | Plan | Yaco aprobó reagrupar lo que falta en dos rebanadas verticales, A y B, en lugar de la 2b, 3, 4 y 5, que cortaban por capa. T-18 queda en la A y T-17 en la B. T-19 y T-20 son nuevas y toman de T-12, T-13 y T-16 lo que depende de generar |
| 2026-12-22 | T-12, T-13, T-15, T-16 | Frames aprobados por Yaco. Pantalla del resumen, su ruta y sus tests, y retiro de la provisoria. Los textos del cliente, el vehículo, la suma y las fechas quedan en `propuesta.ts` para que el PDF use los mismos. E2E: 6 de 6 en escritorio y mobile, con un hub falso temporal delante de Supabase local. La pantalla se comparó con A1 y A3 por captura. Sin commit ni PR |
| 2026-12-22 | A | Se suma la columna de resultado para el usuario y se justifican las rebanadas 1 y 2, según la guía nueva de `main`. El riesgo de la A pasa a nivel 3 |
| 2026-12-22 | T-7 a T-11, T-14, T-17, T-19, T-20 | Rebanada B implementada en la rama `erp-95-propuesta-pdf`. Servidor falso nuevo para el E2E, aprobado por Yaco. SUP-15 medido con `next build` y `next start`. Con dos sesiones de `psql`, el borrado concurrente ya no deja una propuesta sin archivo |
| 2026-12-22 | B | `interrogate` con dos revisores sobre el diff final. Ocho hallazgos distintos, todos reproducidos y corregidos con su test: comentario de muchos renglones encimado en el PDF, segundo pedido distinto que recibía la respuesta del primero, dos «Generada» si se perdía la respuesta, signos y letras perdidos en el PDF, guion agregado en enlaces, plan equivocado con la cobertura repetida, archivo sin borrar si se perdía la respuesta de la subida y `E2E_MERCANTIL_REAL=0` que activaba Mercantil |
