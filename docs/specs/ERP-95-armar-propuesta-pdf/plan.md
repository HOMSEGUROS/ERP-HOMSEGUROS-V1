# Plan: Armar la propuesta y generar el PDF (ERP-95)

| | |
|---|---|
| **Spec** | [`spec.md`](spec.md) (versión aprobada: pendiente. Este plan no se mergea antes que la spec, que toca datos y seguridad) |
| **US** | ERP-95 |
| **Estado** | Aprobada (Yaco, 2026-12-18). En ejecución, rebanada 1 hecha |
| **Autor** | Yaco con IA |
| **Revisor** | Pendiente |

## TL;DR

- Cinco rebanadas. 1) datos y permisos en la base, 2) modelo puro y estado, 3) documento PDF con la dependencia nueva, 4) generar y abrir el PDF desde el servidor, 5) pantallas y retiro de la provisoria.
- Nivel 3 con aprobación previa de otra persona. La 1, por `supabase/migrations/**` y `supabase/tests/**`.
- Nivel 3 según impacto. La 3, por `front/package.json`. La 4, por escribir datos persistentes y personales con concurrencia.
- Nivel 2 con E2E. La 2 y la 5. La 5 espera tu revisión porque cambia lo que ve el PAS.
- La 1 y la 2 salen de `main` y pueden ir en paralelo porque tocan archivos distintos.
- Bloquea el inicio. La spec aprobada, con PA-6 (frames con el logo de HOM) resuelta y los supuestos confirmados. PA-1 a PA-5 ya están resueltas. El logo es fijo y no suma rebanada.
- Ningún cambio en `front/src/lib/audit/**`, `front/src/lib/supabase/**`, `front/src/lib/auth/**`, `supabase/functions/**` ni `next.config.ts` (spec 3).
- El E2E solo llega al resumen con un hub falso, que no existe (ERP-330 T-12). Sin él, el recorrido con precios queda en tests de la vista y de la acción, y en una corrida opcional contra apidev que necesita tu autorización.
- Los tamaños son estimaciones mías (inferido), no medidas.

## 1. Resumen del enfoque

Primero la base, porque fija qué puede escribir un PAS y es lo más caro de corregir. En paralelo, el modelo puro, que se prueba sin navegador ni base. Después el PDF aislado con su dependencia, para revisar la dependencia sola. Luego la acción que une archivo, función y auditoría. Al final, la pantalla que llega a todo eso, que reemplaza la provisoria en un paso revisable.

## 2. Antes de implementar

- [ ] Spec en estado `Aprobada`, sin supuestos ni preguntas abiertas. PA-1 a PA-5 están resueltas desde el 2026-12-18. PA-6 bloquea. Su respuesta cambia los IDs de 2.1 o deja una excepción escrita.
- [ ] Ramas creadas, una por rebanada desde `origin/main` (tabla 3).
- [ ] Plan de nivel 3 mostrado y aprobado por otra persona antes de las rebanadas 1, 3 y 4 (`docs/RISK.md`).
- [ ] Docker y la CLI de Supabase disponibles para `./scripts/verify.sh db` (`docs/politica-evidencia.md`).
- [ ] Antes de las rebanadas 4 y 5, releer en `front/node_modules/next/dist/docs/` las guías de Server Actions (`app/guides/server-actions.md`), seguridad de datos (`app/guides/data-security.md`), segmentos dinámicos (`app/api-reference/file-conventions/dynamic-routes.md`) y Route Handlers (`app/api-reference/file-conventions/route.md`).
- [ ] Los frames siguen existiendo y coinciden con 2.1, actualizada según la respuesta a PA-6. Se verifica con `get_metadata` antes de las rebanadas 3 y 5.

### 2.1 Figma por tarea de front

Archivo `dqM3vmFc3i8F3FyKIqiXvD`, base `https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/`. Orden: wireframe mobile, wireframe escritorio, alta fidelidad mobile, alta fidelidad escritorio. Se implementa la alta fidelidad.

| Tarea | Frames |
|---|---|
| T-8 (documento PDF) | C1 PDF completo `297:3`, `297:3950` · C2 PDF sin comentario `297:59`, `297:4008`. El encabezado lleva el logo de HOM, no el de ejemplo de C1 ni el nombre del broker de C2 (spec PA-6) |
| T-12 (vista del resumen) | A1 `290:3`, `293:4980`, `293:6374`, `295:3800` · A2 `290:164`, `293:5158`, `293:6537`, `295:3970` · A3 `290:325`, `293:5336`, `293:6700`, `295:4140` · A4 `290:486`, `293:5514`, `293:6863`, `295:4310` · A5 `290:647`, `293:5692`, `293:7026`, `295:4480` · A6 `290:810`, `293:5872`, `293:7191`, `295:4652`. La vista previa lleva el logo de HOM (spec PA-6). A7 `290:975`, `293:6054`, `293:7358`, `295:4826` no está vigente y no se implementa |
| T-13 (contenedor del resumen) | Los de T-12. El contenedor decide qué estado se ve |
| T-14 (propuesta generada) | B1 `290:1137`, `293:6233`, `293:7520`, `295:4995` |
| T-15 (retirar la provisoria) | Dejan de usarse «Próximo paso (provisoria) · Con selección» `210:740`, `212:831`, `212:3772`, `212:4806`. Su borrado lo hace Yaco |

Estados sin frame:
- «Reemplazada». Sin pantalla (spec SUP-9).
- Cargando. No existe. El resumen se arma desde el estado en memoria.
- Vacío. Sin selección, la pantalla redirige a `/cotizar/resultado`.
- Logo de HOM en la vista previa y en el PDF. Ningún frame lo muestra. Hasta que se resuelva la spec PA-6 no se implementa ese detalle por cuenta propia.

## 3. Rebanadas (PRs)

> Cada rebanada es un PR con un objetivo funcional, integrable por sí solo y con su verificación. Una rama y un worktree por rebanada, desde `origin/main`.

| # | Rama | Tareas | Verificación | Depende de | Crítica (ítem) |
|---|---|---|---|---|---|
| 1 | `erp-95-propuesta-datos` | T-1, T-2, T-3, T-4 | `./scripts/verify.sh db` | spec Aprobada | sí. Nivel 3 con aprobación previa de otra persona (`supabase/migrations/**`, `supabase/tests/**`). RLS, Storage, auditoría y concurrencia |
| 2 | `erp-95-propuesta-modelo` | T-5, T-6 | `cd front && npm test -- propuesta estado`, `./scripts/verify.sh front` | spec Aprobada | no. Nivel 2 (`front/src/lib/cotizar/**`). Toca tests existentes de `estado.test.ts` |
| 3 | `erp-95-propuesta-pdf` | T-7, T-8 | `cd front && npm test -- propuesta-pdf`, `./scripts/verify.sh front`, `cd front && npm audit --audit-level=high` | 2 | sí. Nivel 3 según impacto (`front/package.json`, `front/package-lock.json`). El PDF lleva datos personales |
| 4 | `erp-95-propuesta-generar` | T-9, T-10, T-11 | `cd front && npm test -- propuestas`, `./scripts/verify.sh front`, `./scripts/verify.sh db` | 1, 2 y 3 | sí. Nivel 3 según impacto. Escribe datos persistentes y personales, Storage y concurrencia. Las rutas son de nivel 2 |
| 5 | `erp-95-propuesta-pantalla` | T-12, T-13, T-14, T-15, T-16 | `./scripts/verify.sh front`, `cd front && npm run e2e -- cotizar-propuesta.spec.ts` | 4 | no por ruta, nivel 2 (`front/src/app/**`, `front/src/components/cotizar/**`, `front/e2e/**`). Flujo crítico porque escribe datos de clientes. E2E obligatorio y tu revisión antes del merge |

Archivos por rebanada:
- 1: `supabase/migrations/20261218120000_auditoria_propuesta.sql`, `20261218120100_propuesta.sql`, `20261218120200_propuesta_storage.sql`, `20261218120300_registrar_propuesta.sql`, `supabase/tests/propuesta_rls.sql`.
- 2: `front/src/lib/cotizar/propuesta.ts`, `propuesta.test.ts`, `estado.ts`, `estado.test.ts`.
- 3: `front/package.json`, `front/package-lock.json`, `front/src/lib/cotizar/propuesta-pdf.tsx`, `propuesta-pdf.test.tsx`.
- 4: `front/src/lib/cotizar/propuestas.ts`, `propuestas.supabase.ts`, `propuestas.supabase.test.ts`, `propuestas.acciones.ts`, `propuestas.acciones.test.ts`, `front/src/app/(app)/propuestas/[id]/pdf/route.ts`, `route.test.ts`.
- 5: `front/src/components/cotizar/resumen-propuesta.tsx`, `resumen-propuesta.test.tsx`, `propuesta-generada.tsx`, `propuesta-generada.test.tsx`, `front/src/app/(app)/cotizar/propuesta/page.tsx`, `page.test.tsx`, `front/src/app/(app)/cotizar/propuesta/generada/page.tsx`, `page.test.tsx`, borra `front/src/components/cotizar/propuesta-provisoria.tsx` y `propuesta-provisoria.test.tsx`, `front/e2e/cotizar-propuesta.spec.ts`.

Tamaños estimados (inferido): 1 ~450 líneas, de las que ~250 son tests SQL. 2 ~300. 3 ~250 sin contar `package-lock.json`. 4 ~400. 5 ~600, con ~100 borradas. La 5 pasa las ~400 líneas. Si se prefiere, se separa B1 (T-14) en su propio PR después del resumen.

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
  - **Qué:** tipo `estado_propuesta`, tablas `propuesta` y `propuesta_opcion` con las columnas, FK, CHECK e índices de la spec 4.3, incluido el único parcial `(id_productor, cotizacion_id) WHERE estado = 'generada'`. RLS `ENABLE` y `FORCE`, políticas de lectura propia, `REVOKE ALL FROM anon, authenticated` y `GRANT SELECT TO authenticated`.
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
  - **Qué:** la función de la spec 4.3, pasos 1 a 8, `SECURITY DEFINER`, `SET search_path = ''`, `REVOKE ALL FROM PUBLIC, anon` y `GRANT EXECUTE TO authenticated`. Excepciones con prefijo `propuesta:` y los motivos `caducada`, `invalida`, `sin_archivo` y `sin_permiso`.
  - **Archivos:** `supabase/migrations/20261218120300_registrar_propuesta.sql` (nuevo), `supabase/tests/propuesta_rls.sql`.
  - **Depende de:** T-3.
  - **Cubre:** RN-4, RN-7, RN-8, RN-9, RN-10, RN-12, RN-13, CA-4, CA-9, CA-10, CA-11, CA-12, CA-14, CA-15.
  - **Verificación:** bloque nuevo del test, como `authenticated`.
    - Registra una propuesta con su objeto y deja una fila `generada`, sus opciones y una fila de `auditoria` con `referencia`.
    - Una segunda con la misma cotización deja la primera `reemplazada` con fecha.
    - Rechaza con su motivo: sin objeto, `p_cotizada_en` de hace 31 minutos o del futuro, dos destacadas, destacada que no es la más barata, comentario de 501, `p_id_asegurado` de otro PAS, rol distinto de PAS y `anon`.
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

### Fase 3. Documento PDF

- [ ] **T-7. Dependencia `@react-pdf/renderer`**
  - **Qué:** `npm install @react-pdf/renderer@4.9.2` en `front/`. Antes de instalar, revisar de nuevo con `npm view` versión, fecha y licencia, y anotarlo en el PR.
  - **Archivos:** `front/package.json`, `front/package-lock.json`.
  - **Depende de:** ninguna.
  - **Cubre:** decisión «Librería» de la spec, sección 4, «Decisiones técnicas».
  - **Verificación:** `npm ci` limpio, `npm audit --audit-level=high` sin hallazgos nuevos, `npm run build` sin cambiar `next.config.ts`.

- [ ] **T-8. Plantilla A4 de la propuesta**
  - **Qué:** `propuesta-pdf.tsx` con `import "server-only"`. Recibe `ResumenPropuesta`, el nombre del PAS y la fecha de generación, y devuelve el `Uint8Array` con `renderToBuffer`. Separa el armado de textos y filas, una función pura `modeloDelPdf`, del dibujo. Fechas con `es-AR` y `America/Argentina/Buenos_Aires` (SUP-3). Helvetica (SUP-8). Encabezado con el logo de HOM. Lee `front/public/hom-logo.png` con `readFile(join(process.cwd(), "public", "hom-logo.png"))` en la primera generación, lo guarda en memoria del proceso y lo pasa a `<Image>` como `{ data, format: "png" }` (spec 4, «Logo del PDF»). Si la lectura falla, lanza y la acción responde `error`.
  - **Archivos:** `front/src/lib/cotizar/propuesta-pdf.tsx` (nuevo), `propuesta-pdf.test.tsx` (nuevo).
  - **Depende de:** T-5, T-7.
  - **Figma:** ver 2.1, fila T-8.
  - **Cubre:** RN-6, RN-9, RN-14, RN-17, CA-5, CA-20.
  - **Verificación:** tests de `modeloDelPdf` con y sin comentario, con una y tres opciones, rótulos, fecha a las 23:30 UTC que en Buenos Aires es otro día, leyenda exacta y ausencia de comisión y descuento. Prueba de humo: el buffer empieza con `%PDF-`, tiene un `/MediaBox` de 595,28 × 841,89 y un objeto `/Subtype /Image`, el logo. El `/MediaBox` se compara con una expresión regular, porque react-pdf 4.9.2 escribe `[0 0 595.280029 841.890015]` (medido en el prototipo de la spec). Si el texto de la página queda comprimido y no se puede leer en el test, el contenido se cubre con `modeloDelPdf` y se adjunta al PR una captura de C1 y C2 generados.

### Fase 4. Generar y abrir

- [ ] **T-9. Repositorio de propuestas**
  - **Qué:** interfaz `PropuestasRepo` y `PropuestasRepoSupabase`, con `import "server-only"`, como `clientes.supabase.ts`. `guardar` sube con `upsert: false`, llama a `rpc("registrar_propuesta")`, borra el archivo si el RPC falla y registra `propuesta.pdf_huerfano` si el borrado falla. `urlDelPdf` lee `pdf_path` por RLS y firma 60 segundos (SUP-2).
  - **Archivos:** `front/src/lib/cotizar/propuestas.ts` (nuevo), `propuestas.supabase.ts` (nuevo), `propuestas.supabase.test.ts` (nuevo).
  - **Depende de:** T-4, T-5.
  - **Cubre:** CA-4, CA-6, CA-17.
  - **Verificación:** tests con un cliente de Supabase simulado. Orden subida y luego RPC. Borrado tras un RPC fallido. Log sin datos del cliente cuando el borrado también falla. `null` para una propuesta que no se lee. URL pedida con 60 segundos. `rg "@supabase" front/src/lib/cotizar` solo encuentra los archivos `*.supabase.ts`.

- [ ] **T-10. Server Action `generarPropuestaAccion`**
  - **Qué:** el contrato de la spec 4.4. Valida sesión y rol, lee la entrada con `leerEntradaPropuesta`, valida el vehículo con `vehiculoDesdeEntrada`, comprueba la vigencia con `vigente`, relee el cliente existente con `ClientesRepoSupabase.obtenerCliente`, lee el nombre del PAS con `UsuarioRepoSupabase.porId`, crea `id` y, si falta, `cotizacionId`. Arma el PDF y llama a `guardar`. Traduce `propuesta: caducada` a `{ tipo: "caducada" }` y cualquier otro error a `{ tipo: "error" }`, con un log sin datos personales. Valida forma y vigencia, sin firma de precios (spec PA-3).
  - **Archivos:** `front/src/lib/cotizar/propuestas.acciones.ts` (nuevo), `propuestas.acciones.test.ts` (nuevo).
  - **Depende de:** T-6, T-8, T-9.
  - **Cubre:** RN-1, RN-3, RN-5, RN-7, RN-10, RN-12, CA-4, CA-9, CA-10, CA-16, CA-20.
  - **Verificación:** tests con repos dobles, como `cotizador.acciones.test.ts`. Sin sesión o con rol de red, lanza. Entrada inválida, plan estimado o prima 0 responden `error` sin llamar a `guardar`. Precios de 30 minutos responden `caducada` sin llamar a `guardar`. Un cliente existente usa los datos leídos de la base y no los del navegador. Un cliente que no se lee responde `error`. Un fallo al armar el PDF, como el logo ilegible, responde `error` sin llamar a `guardar`. Sin `cotizacionId` crea uno y con él lo reusa. Ningún test llama al hub. Para SUP-15, `npm run build` y búsqueda de `public/hom-logo.png` en los `.nft.json` de `.next/server` de la ruta `/cotizar/propuesta`. Si no aparece, se para y se consulta, porque la salida toca `next.config.ts`.

- [ ] **T-11. Ruta «Ver PDF»**
  - **Qué:** Route Handler `GET` en `/propuestas/[id]/pdf`. `verifySession`, rol PAS, `id` con forma de uuid, `urlDelPdf` y `redirect` 302. 404 en cualquier otro caso.
  - **Archivos:** `front/src/app/(app)/propuestas/[id]/pdf/route.ts` (nuevo), `route.test.ts` (nuevo).
  - **Depende de:** T-9.
  - **Cubre:** CA-8, CA-17.
  - **Verificación:** tests con repo doble. Propia redirige a la URL firmada. Ajena, inexistente o con id inválido responde 404. Rol de red responde 404. `./scripts/verify.sh db` sigue cubriendo la lectura ajena por RLS (T-2 y T-3).

### Fase 5. Pantallas

- [ ] **T-12. Vista pura del resumen**
  - **Qué:** `VistaResumenPropuesta` con los bloques y textos de la spec 4.2. Estados A1 a A6 por props: comentario, error de largo, generando, error al generar y precios caducados. La vista previa muestra el logo de HOM con `next/image` y `/hom-logo.png`, como `top-bar.tsx`. Encabezado con `Encabezado` y «‹ Volver a elegir».
  - **Archivos:** `front/src/components/cotizar/resumen-propuesta.tsx` (nuevo), `resumen-propuesta.test.tsx` (nuevo).
  - **Depende de:** T-5.
  - **Figma:** ver 2.1, fila T-12.
  - **Cubre:** CA-1, CA-7, CA-10, CA-11, CA-19, RN-17.
  - **Verificación:** tests con `renderToStaticMarkup`, como `tarjeta-compania.test.tsx`. Un caso por estado: A1 con `0/500` y el logo de HOM en la vista previa; A2 con el contador; A3 con el mensaje y el botón deshabilitado; A4 con «Generando PDF…» y los enlaces y el campo deshabilitados; A5 con el aviso y «Reintentar»; A6 con el aviso, «Ir a Comparar primas» y el botón deshabilitado. Destacada primero. El comentario se escapa como texto.

- [ ] **T-13. Contenedor y ruta del resumen**
  - **Qué:** `ResumenPropuesta` lee el estado, arma el resumen, redirige sin selección y decide A6 con `vigente`. El comentario despacha `escribirComentario`. «Generar PDF» guarda la promesa en curso para no llamar dos veces, llama a `generarPropuestaAccion`, despacha `propuestaGenerada` y navega a `/cotizar/propuesta/generada`. `caducada` pasa a A6 y `error` o un rechazo de la promesa pasan a A5. `page.tsx` verifica sesión y rol, lee el nombre del PAS con `UsuarioRepoSupabase.porId` y monta el contenedor. «Corregir datos» del cliente enlaza a `/cotizar/asegurado` sin cambiar el reductor (spec PA-5).
  - **Archivos:** `front/src/components/cotizar/resumen-propuesta.tsx`, `resumen-propuesta.test.tsx`, `front/src/app/(app)/cotizar/propuesta/page.tsx`, `page.test.tsx`.
  - **Depende de:** T-6, T-10, T-12.
  - **Figma:** ver 2.1, fila T-13.
  - **Cubre:** CA-2, CA-3, CA-4, CA-6, CA-7, CA-10, RN-15.
  - **Verificación:** tests con `CotizacionProvider inicial` y `renderToStaticMarkup`. Sin selección no se ve nada. Con selección vigente se ve A1. Con `consultadaEn` vencida se ve A6. La función de generar, probada aparte del componente, llama una sola vez a la acción con dos toques seguidos y traduce cada respuesta a su estado. El repo no tiene jsdom (ERP-104 T-7), así que la navegación se cubre en T-16.

- [ ] **T-14. Propuesta generada**
  - **Qué:** ruta `/cotizar/propuesta/generada` con `verifySession` y rol PAS. Vista pura `VistaPropuestaGenerada` con los textos de B1 y contenedor que lee `estado.propuesta`. Sin propuesta en el estado vuelve a `/cotizar/propuesta`. «Ver PDF» es un enlace a `/propuestas/<id>/pdf` con `target="_blank"` y `rel="noopener"`. «Enviar a <cliente>» se muestra deshabilitado (spec PA-4). «Volver al inicio» enlaza a `inicioDelRol("pas")`.
  - **Archivos:** `front/src/components/cotizar/propuesta-generada.tsx` (nuevo), `propuesta-generada.test.tsx` (nuevo), `front/src/app/(app)/cotizar/propuesta/generada/page.tsx` (nuevo), `page.test.tsx` (nuevo).
  - **Depende de:** T-6, T-11.
  - **Figma:** ver 2.1, fila T-14.
  - **Cubre:** CA-8, CA-19.
  - **Verificación:** tests de la vista con el nombre del cliente en el subtítulo y en el botón, el enlace de «Ver PDF» con el id, «Volver al inicio» a `/pendientes`, y «Enviar a <cliente>» deshabilitado. Test de la página por rol, como `front/src/app/(app)/cotizar/propuesta/page.test.tsx`.

- [ ] **T-15. Retirar la propuesta provisoria**
  - **Qué:** borrar `propuesta-provisoria.tsx` y su test. Pedir a Yaco que borre los frames «Próximo paso (provisoria)».
  - **Archivos:** `front/src/components/cotizar/propuesta-provisoria.tsx`, `propuesta-provisoria.test.tsx` (se borran).
  - **Depende de:** T-13.
  - **Cubre:** CA-19.
  - **Verificación:** `rg "propuesta-provisoria|PropuestaProvisoria" front/src` sin resultados. `./scripts/verify.sh front` pasa. El PR lista los tests borrados.

- [ ] **T-16. E2E del resumen**
  - **Qué:** `cotizar-propuesta.spec.ts` contra Supabase local, en escritorio y mobile. Sin hub falso, cubre la entrada a `/cotizar/propuesta` sin selección, que vuelve a `/cotizar/resultado`, y el recorrido hasta «Ninguna cotiza», donde «Armar propuesta» queda deshabilitado. Con el hub falso de ERP-330 T-12, suma selección, resumen, comentario, «Generar PDF», B1, «Ver PDF» y precios caducados con `page.clock`. El recorrido real contra apidev se agrega a `cotizar-hub.spec.ts` detrás de `E2E_MERCANTIL_REAL=1` y solo corre con tu autorización, porque registra cotizaciones reales.
  - **Archivos:** `front/e2e/cotizar-propuesta.spec.ts` (nuevo). `front/e2e/cotizar-hub.spec.ts` solo si autorizás el recorrido real.
  - **Depende de:** T-13, T-14.
  - **Cubre:** CA-2, CA-3, CA-4, CA-8, CA-10, CA-19.
  - **Verificación:** `cd front && npm run e2e -- cotizar-propuesta.spec.ts` pasa en los dos proyectos. Video y trace como en los PR de ERP-104. Lo que quede sin hub falso va a «Qué NO se verificó».

## 5. Trazabilidad con la spec

| Criterio de la spec | Tareas |
|---|---|
| CA-1 | T-5, T-12 |
| CA-2 | T-13, T-16 |
| CA-3 | T-6, T-13, T-16 |
| CA-4 | T-4, T-9, T-10, T-13, T-16 |
| CA-5 | T-8 |
| CA-6 | T-9, T-13 |
| CA-7 | T-12, T-13 |
| CA-8 | T-11, T-14, T-16 |
| CA-9 | T-4, T-10 |
| CA-10 | T-4, T-10, T-12, T-13, T-16 |
| CA-11 | T-4, T-5, T-12 |
| CA-12 | T-4 |
| CA-13 | T-6 |
| CA-14 | T-1, T-4 |
| CA-15 | T-2, T-3, T-4 |
| CA-16 | T-5, T-10 |
| CA-17 | T-3, T-9, T-11 |
| CA-19 | T-12, T-14, T-15, T-16 |
| CA-20 | T-8, T-10 |

CA-18 se retiró de la spec el 2026-12-18 (PA-1, logo fijo de HOM).

## 6. Riesgos y puntos de atención

| Riesgo | Mitigación / cómo detectarlo |
|---|---|
| Un error de RLS expone propuestas o PDFs con datos personales a otro PAS | Tests de T-2, T-3 y T-4 con dos PAS y `anon`. Revisión previa de otra persona en la rebanada 1. CodeQL en el PR |
| `registrar_propuesta` es `SECURITY DEFINER` y salta la RLS | `search_path` vacío, filtro por `auth.uid()` en cada sentencia, validación de todos los argumentos y tests de rechazo de T-4 |
| Un PDF queda subido sin fila | Borrado en `guardar` y log `propuesta.pdf_huerfano`. La limpieza automática es una Tarea aparte (SUP-11) |
| El valor nuevo del enum de auditoría no se puede revertir | Migración propia (T-1) con la reversión documentada. Se aplica en local y CI. En producción la aplica una persona |
| El PDF difiere de C1 y C2 por la fuente, el ancho de la tabla o el logo | Capturas de C1 y C2 en el PR de la rebanada 3 y comparación con los frames vigentes tras PA-6 |
| Los frames siguen mostrando un logo de broker de ejemplo (spec PA-6) | PA-6 bloquea la aprobación de la spec. Las rebanadas 3 y 5, las que usan los frames, se contrastan con los frames actualizados y aprobados por Yaco, o con su excepción escrita |
| El logo de HOM no llega al servidor desplegado (spec SUP-15) | Búsqueda en los `.nft.json` tras `npm run build` en T-10. Si falta, se consulta antes de tocar `next.config.ts`. Mientras tanto, un logo ilegible lleva a A5 sin guardar nada (CA-20) |
| Un PAS registra precios inventados con forma válida (spec PA-3) | Límite aceptado por Yaco. La acción y la función rechazan forma inválida, estimados, errores y precios vencidos. Se declara en el PR |
| `@react-pdf/renderer` suma peso al servidor o una vulnerabilidad | `npm audit` en T-7. Next ya la deja fuera del bundle. Se revisa el tiempo de `npm run build` antes y después |
| El reloj del navegador y el del servidor difieren | La acción y la función deciden con su reloj. La pantalla pasa a A6 con la respuesta `caducada` |
| No hay hub falso y el E2E no llega al resumen | Contenido y estados en tests de vista (T-12, T-14), lógica en tests de la acción (T-10) y de la base (T-4). Se declara en el PR |
| La rebanada 5 pasa las ~400 líneas | Se separa T-14 en otro PR |

## 7. Validación final

- [ ] Verificaciones aplicables de `docs/politica-evidencia.md` ejecutadas y resultados comprobados. Por rebanada, los comandos de la tabla 3. En la 1 y la 4, `./scripts/verify.sh db`. En la 3, `npm audit --audit-level=high`. En la 5, `npm run e2e -- cotizar-propuesta.spec.ts`
- [ ] Todos los criterios de aceptación de la spec recorridos y marcados, con su prueba o la nota de por qué no
- [ ] Spec actualizada si el diseño cambió durante la implementación
- [ ] Cada PR declara su nivel de riesgo y su motivo, el mapa criterio a prueba y «Qué NO se verificó»
- [ ] PR abierto, revisado por otra persona en las rebanadas de nivel 3 y por Yaco en la 5
- [ ] Aviso a Yaco para borrar los frames «Próximo paso (provisoria)» tras la rebanada 5
- [ ] Tras el merge de cada rebanada: limpieza ofrecida (solo borrar con confirmación)

## 8. Bitácora de ejecución

| Fecha | Tarea | Nota |
|---|---|---|
| 2026-12-18 | Plan | Versión inicial (borrador) junto con la spec |
| 2026-12-18 | Plan | Decisiones de Yaco sobre PA-1 a PA-5. Sin contingencia de logo por broker. T-8 incrusta el logo fijo de HOM y corrige la comparación del `/MediaBox`. T-10 comprueba SUP-15. T-12 pasa a A1 a A6. CA-18 sale y entra CA-20. PA-6 bloquea la aprobación de la spec |
| 2026-12-18 | T-1 a T-4 | Rebanada 1 implementada en la rama `erp-95-propuesta-datos`. `./scripts/verify.sh db` pasa (exit 0). El test usa `storage.allow_delete_query` para simular la API de Storage, porque el trigger `storage.protect_delete` bloquea el DELETE por SQL. Sin commit ni PR todavía |
| 2026-12-20 | T-5, T-6 | Rebanada 2 implementada en la rama `erp-95-propuesta-modelo`. Se agregó `opcionesDePlanes` y `MAX_OPCIONES` a `propuesta.ts`. `destacada` de `comparacion.ts` compara primas redondeadas, igual que `registrar_propuesta`, y `rotulos` usa la misma regla (`posicionDestacada`). `resumenDePropuesta` devuelve un resultado con motivo: `incompleta` o `comentario_largo`. `leerEntradaPropuesta` deja el vehículo como `unknown`: lo valida la acción con `vehiculoDesdeEntrada` |
