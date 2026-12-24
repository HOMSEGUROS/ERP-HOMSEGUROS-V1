# Spec: Armar la propuesta y generar el PDF (ERP-95)

| | |
|---|---|
| **US** | ERP-95 · https://garridomateosys.atlassian.net/browse/ERP-95 |
| **Épica** | Multicotizador (ERP-238, feature `F-multicotizador-auto`, ver `docs/specs/INDEX.md`) |
| **CU origen** | CU-13 `docs/casos-de-uso/PAS/multicotizador/CU-13-Multicotizador_Armar_Propuesta_y_Generar_PDF.md` |
| **Tipo** | Pantalla/UI · Datos/backend |
| **Estado** | Aprobada (Yaco, 2026-12-18). Enmienda del 2026-12-22 aprobada por Yaco el 2026-12-22 (sección 11) |
| **Autor** | Yaco con IA |
| **Revisor** | Pendiente |
| **Fecha** | 2026-12-18 |
| **Figma** | Archivo `dqM3vmFc3i8F3FyKIqiXvD`. Frames de «Resumen de propuesta», «Propuesta generada» y «PDF» aprobados por Yaco el 2026-12-18. IDs en 4.2. Logo de HOM dibujado el 2026-12-20, con conformidad pendiente (PA-6). Con la suma estimada y el aviso de A6, aprobados por Yaco el 2026-12-22. |

## TL;DR

- «Resumen de propuesta» reemplaza a la propuesta provisoria de ERP-104 en `/cotizar/propuesta`. «Propuesta generada» va en `/cotizar/propuesta/generada`. Solo ramo masivo, hoy Automotor.
- Cada «Generar PDF» crea una propuesta inmutable. La anterior «Generada» de la misma cotización pasa a «Reemplazada». Una «Enviada» no se toca.
- Datos. Tablas nuevas `propuesta` y `propuesta_opcion` con copia congelada de cliente, riesgo y opciones, porque la cotización no se persiste (CU-12) y el cliente nuevo tampoco (CU-14). El PAS solo lee lo suyo. Escribe únicamente por la función `registrar_propuesta`, que guarda la propuesta, reemplaza la anterior y audita en una sola transacción.
- PDF. Lo arma una Server Action con `@react-pdf/renderer` (dependencia nueva), con el logo fijo de HOM de `front/public/hom-logo.png`. Se guarda en un bucket privado de Supabase Storage y se abre con una URL firmada de vida corta.
- Precios. Solo planes reales. Sin ventana de 30 minutos. Al tocar «Generar PDF» la acción consulta de nuevo al hub y compara con lo que vio el PAS. Si algo cambió, no genera, avisa y actualiza la pantalla con los precios nuevos. La función valida la forma y guarda una firma opcional por opción, sin verificarla, para cuando el hub firme (PA-3, PA-7).
- Cada opción muestra precio y suma estimada, que es el valor de referencia del vehículo. El PDF no lleva apartado de condiciones (RN-18, RN-19, decisiones de Mateo del 2026-12-20).
- Riesgo nivel 3. Migraciones, RLS, Storage, `package.json` y datos personales en el PDF.
- Yaco resolvió PA-1 a PA-5, SUP-1 y SUP-5 el 2026-12-18. Logo fijo de HOM, sin logo por broker.
- Ya en `main`: tablas, bucket y `registrar_propuesta` (PR #123) y modelo puro y estado (PR #124). La base mergeada todavía tiene la ventana de 30 minutos y no tiene `firma` ni `suma_estimada`. Lo corrige una migración nueva (plan T-17).
- Queda abierto SUP-15 (lectura del logo en el servidor desplegado). Se mide en T-10.

## 1. Contexto y objetivo

ERP-104 dejó «Comparar primas» con la selección de planes y una pantalla provisoria en `/cotizar/propuesta` que solo lista lo elegido (`front/src/components/cotizar/propuesta-provisoria.tsx`). Falta el paso del CU-13 en el que el PAS revisa el resumen, agrega un comentario, genera el PDF para el cliente y la propuesta queda guardada como «Generada». La spec referencia el CU-13 y no lo repite.

**Objetivo:** que el PAS, con planes elegidos y precios confirmados por el hub, vea el resumen de la propuesta, genere un PDF A4 que queda guardado como propuesta «Generada» de su cartera, y lo pueda abrir.

## 2. Alcance

**Dentro:**
- Pantalla «Resumen de propuesta» en `/cotizar/propuesta`, mobile y escritorio, con los estados A1 a A6. A6 pasa de «precios caducados» a «precios cambiaron» (PA-7).
- Pantalla «Propuesta generada» en `/cotizar/propuesta/generada` (B1), con «Ver PDF» y «Enviar a <cliente>» deshabilitado (PA-4).
- Comentario opcional del PAS que aparece en el PDF (CU-13 SUP_3).
- Documento PDF A4 de plantilla fija con el logo de HOM (C1 y C2, RN-17).
- Tablas `propuesta` y `propuesta_opcion`, estado «Generada» y «Reemplazada», RLS por PAS, bucket privado `propuestas` y su RLS.
- Función `registrar_propuesta` que reemplaza, inserta y audita en una transacción.
- Acción de auditoría `propuesta-generada` (CU-13 RN_4).
- Ruta `/propuestas/<id>/pdf` que redirige a una URL firmada del PDF.
- Estado en memoria. `propuesta` y `comentario` en `EstadoCotizacion`.
- Retirar `propuesta-provisoria.tsx` y su test. Los frames «Próximo paso (provisoria)» `210:740`, `212:831`, `212:3772`, `212:4806` dejan de usarse.

**Fuera de alcance:**
- Ramo no masivo y CU-21 (CU-13 SUP_2, decisión de Yaco del 2026-12-17). La regla de Mateo, el PAS carga el precio antes de generar, queda en CU-13 RN_10 para cuando ese ramo entre.
- Vigencia por opción. La pidió Mateo el 2026-12-20 y Yaco la dejó para más adelante el 2026-12-22 (PA-8).
- Suma asegurada informada por cada compañía. Mercantil devuelve `suma_asegurada` y Sancor `vehicleInsuredSum`, pero el hub no las expone. Sumarlas cambia el contrato del hub y va en su propio issue (SUP-16).
- Enviar la propuesta (CU-14). ERP-95 solo muestra el botón «Enviar a <cliente>» deshabilitado (PA-4).
- Vencimiento a los 30 días del envío y conservación del PDF por 90 días desde el envío (CU-13 SUP_4, Mateo, 2026-12-21). Los dos corren desde «Enviada» y van con CU-14 y CU-15. Se guardan la fecha de generación y la hora de la cotización, nada más.
- Estados «Enviada», «Aceptada», «Rechazada» y «Vencida» (CU-14, CU-15). Se agregan al tipo en sus propias migraciones (SUP-10).
- Comisión (CU-19) y descuento (CU-20).
- Persistir la cotización «En curso» (CU-12, ERP-93).
- Persistir el cliente nuevo. Lo hace CU-14 (CU-10 RN_5, ERP-239 CA-25).
- Logo por broker y su carga. El PDF lleva siempre el logo de HOM (PA-1).
- Listar propuestas en la ficha del cliente (ERP-239 CA-43).
- Retención y borrado de las propuestas que nunca se enviaron. Va en ERP-369.
- Limpieza automática de PDFs huérfanos (SUP-11).
- Hub falso para el E2E con precios (ERP-330 T-12, sigue sin existir).

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Migración de auditoría | `supabase/migrations/20261218120000_auditoria_propuesta.sql` | nueva: valor `propuesta-generada` y columna `referencia` |
| Migración de propuesta | `supabase/migrations/20261218120100_propuesta.sql` | nueva: tipo, tablas, índices, RLS y permisos |
| Migración de Storage | `supabase/migrations/20261218120200_propuesta_storage.sql` | nueva: bucket `propuestas` y políticas sobre `storage.objects` |
| Migración de la función | `supabase/migrations/20261218120300_registrar_propuesta.sql` | nueva: `registrar_propuesta` |
| Migración de ajuste | `supabase/migrations/20261222120000_propuesta_ajuste.sql` | nueva: `firma` y `suma_estimada` en `propuesta_opcion`, y `registrar_propuesta` sin ventana de 30 minutos. Las cuatro anteriores ya están en `main` y no se editan |
| Nombre de Sancor | `front/src/lib/cotizar/resultado.ts` | `nombreCompania` suma `prov_sancor_seguros`, que hoy saldría como código en el PDF |
| Tests de base | `supabase/tests/propuesta_rls.sql` | nuevo. `scripts/verify-db.sh` ya corre todo `supabase/tests/*.sql` |
| Dependencia | `front/package.json`, `front/package-lock.json` | `@react-pdf/renderer` |
| Modelo puro | `front/src/lib/cotizar/propuesta.ts` | nuevo: tipos, resumen, comentario, rótulos, lectura de la entrada |
| Documento PDF | `front/src/lib/cotizar/propuesta-pdf.tsx` | nuevo, `server-only`. Lee `front/public/hom-logo.png`, que no cambia |
| Repositorio | `front/src/lib/cotizar/propuestas.ts`, `propuestas.supabase.ts` | nuevos. Solo `propuestas.supabase.ts` usa el SDK |
| Server Action | `front/src/lib/cotizar/propuestas.acciones.ts` | nueva: `generarPropuestaAccion` |
| Estado | `front/src/lib/cotizar/estado.ts` | modificado: `propuesta`, `comentario` y dos acciones |
| Resumen | `front/src/app/(app)/cotizar/propuesta/page.tsx`, `front/src/components/cotizar/resumen-propuesta.tsx` | página modificada, componente nuevo |
| Generada | `front/src/app/(app)/cotizar/propuesta/generada/page.tsx`, `front/src/components/cotizar/propuesta-generada.tsx` | nuevos |
| Ver PDF | `front/src/app/(app)/propuestas/[id]/pdf/route.ts` | nuevo Route Handler |
| Provisoria | `front/src/components/cotizar/propuesta-provisoria.tsx` y su test | se borran |
| Una sola generación | `front/src/lib/cotizar/generacion.ts` | nuevo: un segundo toque igual recibe la respuesta del primero (RN-15) y todos los intentos llevan el mismo `cotizacionId` (RN-8) |
| Enlaces del flujo | `front/src/components/cotizar/enlace-cotizar.tsx`, `encabezado.tsx` | nuevo y modificado: un enlace que se puede deshabilitar (A4) |
| E2E | `front/e2e/cotizar-propuesta.spec.ts`, `front/e2e/support/servidor-falso.mjs`, `front/e2e/support/datos.ts`, `front/playwright.config.ts` | nuevo el recorrido. El servidor falso responde precios y catálogo de prueba y reenvía el resto a Supabase local. Es el modo por defecto. Con `E2E_MERCANTIL_REAL=1` se usan las Edge Functions reales |

`comparacion.ts` solo exporta `esComparable`, que ya existía, para que la comparación de precios use la misma regla que la pantalla. No cambian `comparar-primas.tsx`, `hub.ts`, `cotizador.acciones.ts`, `front/src/lib/audit/**`, `front/src/lib/supabase/**` ni `front/src/lib/auth/**`. El nombre del PAS se lee con `UsuarioRepoSupabase.porId`, como en `front/src/app/(app)/perfil/page.tsx:16`. `usuario.organizacion` no se lee. No se toca `supabase/functions/**` ni `next.config.ts`. `sql/schema/schema.sql` no se actualiza, porque ya no refleja las migraciones (no tiene `asegurado.activa`, medido con `grep`).

## 4. Diseño

### Lo que ya existe y se reusa (medido)

- La cotización vive solo en memoria. `EstadoCotizacion` en `front/src/lib/cotizar/estado.ts:26-38` guarda ramo, cliente, vehículo, `resultado`, `seleccion` y `consultadaEn`. `CotizacionProvider` la mantiene mientras dura `/cotizar` (`front/src/app/(app)/cotizar/layout.tsx:16`). Sin ramo, toda ruta `/cotizar/...` vuelve a `/cotizar` (`estado.ts:95-99`).
- Un cliente existente trae `id`. Uno nuevo no existe en base (`estado.ts:14-24`). `asegurado` solo tiene `SELECT` para `authenticated` (`supabase/migrations/20261201120000_asegurado_cotizar.sql`, paso 5).
- `planesElegidos`, `destacada`, `vigente`, `alEntrar` y `VIGENCIA_COTIZACION_MS` (30 minutos) están en `front/src/lib/cotizar/comparacion.ts:38`, `128-157`. `planesElegidos` ya descarta planes con `error`, `estimado: true` o `prima` 0 (`comparacion.ts:53-56`).
- `formatearPrima` redondea a dos decimales (`front/src/lib/cotizar/resultado.ts:20-24`). `nombreCompania` traduce el `proveedorId`.
- `PlanCotizado` no trae hora propia (`front/src/lib/cotizar/hub.ts:28-38`). La hora de cotización es `consultadaEn`, la misma para todos los planes de una respuesta.
- `auditoria` tiene `usuario_id`, `rol`, `accion` y `ocurrido_en`, sin referencia a la entidad (`supabase/migrations/20261113023300_reconciliar_usuario_con_auth.sql:326-336`). El enum `accion_auditoria` tiene cuatro valores (línea 324). La política `auditoria_insertar_propio` permite insertar la fila propia (`20261113023400_auditoria_insert_propio.sql`).
- Storage está habilitado en `supabase/config.toml:117-120`, sin buckets.
- `@react-pdf/renderer` está en la lista de paquetes que Next ya deja fuera del bundle del servidor (`front/node_modules/next/dist/docs/app/api-reference/config/next-config-js/serverExternalPackages.md:36`). No hace falta tocar `next.config.ts`.
- El logo de HOM es `front/public/hom-logo.png`, PNG de 216 × 73 px con transparencia. Ya lo usan `top-bar.tsx`, `app-shell.tsx` y `auth-shell.tsx`. `@react-pdf/renderer` 4.9.2 lo incrusta si recibe los bytes del archivo como `{ data, format: "png" }` en `<Image>`. Medido el 2026-12-18 con un prototipo fuera del repo, que devolvió un PDF con `%PDF-` y un objeto `/Subtype /Image`. Next muestra la misma lectura con `readFile(join(process.cwd(), ...))` en Node (`front/node_modules/next/dist/docs/app/api-reference/file-conventions/metadata/opengraph-image.md:425-435`).
- Una Server Action recibe hasta 1 MB por defecto (`front/node_modules/next/dist/docs/app/guides/server-actions.md:84`). El resumen pesa unos pocos kB.

### 4.1 Flujo

1. «Armar propuesta» de «Comparar primas» navega a `/cotizar/propuesta` con la selección en memoria (ERP-104).
2. La página verifica sesión y rol PAS. Lee el nombre del PAS con `UsuarioRepoSupabase.porId` para la vista previa, que muestra el logo de HOM. Sin planes elegidos vuelve a `/cotizar/resultado`.
3. La pantalla no comprueba la hora de la cotización. Los precios se confirman al generar (paso 6, RN-7).
4. El PAS revisa el resumen y escribe un comentario opcional. El comentario se guarda en el estado con `escribirComentario` (SUP-7).
5. «Generar PDF» llama a `generarPropuestaAccion` una sola vez (RN-15). Mientras dura, la pantalla está en A4.
6. La acción valida sesión y rol, lee la entrada (4.4), relee el cliente existente con `ClientesRepoSupabase.obtenerCliente`, consulta de nuevo al hub con el mismo cliente y vehículo, compara los planes elegidos con los nuevos (RN-7), arma el PDF con el logo de HOM y llama a `PropuestasRepo.guardar`. Si la comparación encuentra un cambio, no arma ni guarda nada y responde `cambiaron` con los planes nuevos.
7. `guardar` sube el PDF a `propuestas/<id_productor>/<id>.pdf` y llama a `registrar_propuesta`. La función reemplaza la «Generada» anterior de la misma cotización, inserta la propuesta y sus opciones y escribe la auditoría, todo en una transacción. Si la función falla, `guardar` borra el archivo subido.
8. Con éxito, el contenedor despacha `propuestaGenerada` y navega a `/cotizar/propuesta/generada` (B1).
9. «Ver PDF» abre `/propuestas/<id>/pdf` en una pestaña nueva. El Route Handler verifica la sesión, comprueba que la propuesta sea del PAS por RLS y redirige a una URL firmada de 60 segundos (SUP-2).

Alternativos:
- **Volver a elegir** (CU-13 `3a`). Enlace a `/cotizar/resultado`. ERP-104 muestra la selección si los precios siguen vigentes (`alEntrar`).
- **Corregir datos del vehículo** (CU-13 `3b`). Enlace a `/cotizar/vehiculo`, que abre el formulario con los datos (ERP-104 PA-8). Cambiar el vehículo invalida los precios (CU-18 RN_10), así que la vuelta al resumen pasa por «Comparar primas». La cotización sigue siendo la misma.
- **Corregir datos del cliente** (CU-13 `3b`). Enlace a `/cotizar/asegurado`, con el comportamiento actual (PA-5). Elegir otro cliente borra el vehículo (`estado.ts:66`) y empieza otra cotización (SUP-6).
- **Error al generar** (CU-13 `4a`). A5. No queda propuesta ni archivo referenciado. El comentario se conserva. «Reintentar» repite el paso 5.
- **Precios cambiaron.** A6. La acción respondió `cambiaron`. El contenedor reemplaza `resultado` y `seleccion` del estado con los precios nuevos, la pantalla muestra el aviso con lo que cambió y el PAS revisa y vuelve a tocar «Generar PDF». No se genera nada hasta entonces. Si la compañía ya no ofrece el plan, ese plan sale de la selección. Sin planes, vuelve a `/cotizar/resultado`.
- **Volver al inicio** (B1). Enlace a `/pendientes` (`inicioDelRol`, `front/src/lib/auth/validation.ts:155-157`). Salir de `/cotizar` desmonta el proveedor y termina la cotización en memoria (PA-2).

### 4.2 Pantallas y estados

| Pantalla / componente | Estados | Mobile | Escritorio |
|---|---|---|---|
| Resumen de propuesta | A1 comentario vacío · A2 con comentario · A3 comentario largo · A4 generando · A5 error · A6 precios cambiaron | bloques apilados, «Generar PDF» al pie | dos columnas: datos y opciones a la izquierda, vista previa y comentario a la derecha (medido en `295:3800`) |
| Propuesta generada | B1 generada | bloque de datos y acciones apiladas | bloque de 560 px y acciones en fila (medido en `295:4995`) |
| PDF | C1 completo · C2 sin comentario | no aplica | no aplica |

- Navegación de entrada: `/cotizar/resultado` con «Armar propuesta». Desde B1, con el botón atrás del navegador.
- Navegación de salida: «‹ Volver a elegir» a `/cotizar/resultado`. «Corregir datos» a `/cotizar/vehiculo` o `/cotizar/asegurado`. «Generar PDF» a `/cotizar/propuesta/generada`. «Volver al inicio» a `/pendientes`.
- Sin planes elegidos, `/cotizar/propuesta` vuelve a `/cotizar/resultado`. Sin `propuesta` en el estado, `/cotizar/propuesta/generada` vuelve a `/cotizar/propuesta`. Una recarga pierde el estado y lleva a `/cotizar` (CA-19 de ERP-87-89).
- Validación del formulario:

  | Campo | Regla | Mensaje |
  |---|---|---|
  | Comentario para el cliente (opcional) | hasta 500 caracteres (SUP-1). Vacío o solo espacios cuenta como sin comentario | «Superaste el máximo de 500 caracteres. Acortá el comentario para generar el PDF.» y «Generar PDF» deshabilitado |

- Textos fijados por los frames:
  - Resumen: título «Resumen de propuesta», subtítulo «Revisá los datos antes de generar el PDF para el cliente.», «‹ Volver a elegir», bloques «Cliente» y «Vehículo» con «Corregir datos», «Opciones para el cliente» con rótulos «Opción destacada» y «Alternativa», hora de cotización, suma estimada y precio por mes, nota «Precio por mes: prima comercial + recargos + impuestos.», bloque «Vista previa del PDF», campo «Comentario para el cliente (opcional)» con contador `n/500` y ayuda «Aparece en el PDF, debajo de las opciones.», botón «Generar PDF».
  - A4: botón «Generando PDF…» deshabilitado. «Volver a elegir», «Corregir datos» y el comentario quedan deshabilitados.
  - A5: aviso rojo «No pudimos generar el PDF. No se guardó ninguna propuesta.» y «Reintentar» en lugar de «Generar PDF».
  - A6 (PA-7): aviso ámbar «Los precios cambiaron. Revisalos y volvé a generar el PDF.» con una línea por plan que cambió, «antes $X, ahora $Y», y «Generar PDF» habilitado con los precios nuevos. Un plan que la compañía ya no ofrece dice «<Compañía> · <cobertura>: ya no está disponible» y sale de la selección. La opción destacada se recalcula.
  - Sin suma de referencia, la fila dice «No informada». Nunca se inventa un valor (RN-18).
  - Vista previa del PDF: logo de HOM (RN-17, PA-6).
  - B1: rótulo «Generada», título «Propuesta generada», subtítulo «La propuesta para <cliente> quedó guardada. Todavía no se envió.», datos Cliente, Vehículo, Opciones y Generada, fila del archivo con «Ver PDF», botón primario «Enviar a <cliente>» deshabilitado (PA-4) y «Volver al inicio». El nombre del archivo sigue el frame `295:5115` (SUP-13).
  - PDF: logo de HOM en el encabezado (RN-17), «Propuesta de seguro automotor», «Generada el <fecha> a las <hora>», «Productor asesor: <PAS>», bloques CLIENTE y VEHÍCULO, tabla con compañía y cobertura, rótulo, hora de cotización, suma estimada y precio por mes (columnas según PA-9), nota «Precio por mes: prima comercial + recargos + impuestos.», caja «Comentario de <PAS>» solo con comentario, y al pie «HOM intermedia. La póliza la emite la compañía. Los precios están sujetos a su confirmación.».
  - La nota de la vista previa del PDF sigue el frame `295:3955`.
- Referencia de diseño, aprobada por Yaco el 2026-12-18. Archivo `dqM3vmFc3i8F3FyKIqiXvD`, se abre con `?node-id=<id>`. Orden: wireframe mobile, wireframe escritorio, alta fidelidad mobile, alta fidelidad escritorio. Se implementa la alta fidelidad. El logo de HOM, la suma estimada y el aviso de A6 se dibujaron el 2026-12-20 y el 2026-12-22, con la conformidad de Yaco del 2026-12-22 (PA-6, PA-9).

  | Estado | IDs | Logo | Vigencia |
  |---|---|---|---|
  | A1 Resumen, comentario vacío | `290:3`, `293:4980`, `293:6374`, `295:3800` | logo de HOM | vigente |
  | A2 Comentario escrito | `290:164`, `293:5158`, `293:6537`, `295:3970` | logo de HOM | vigente |
  | A3 Comentario con error de largo | `290:325`, `293:5336`, `293:6700`, `295:4140` | logo de HOM | vigente |
  | A4 Generando | `290:486`, `293:5514`, `293:6863`, `295:4310` | logo de HOM | vigente |
  | A5 Error al generar | `290:647`, `293:5692`, `293:7026`, `295:4480` | logo de HOM | vigente |
  | A6 Precios cambiaron | `290:810`, `293:5872`, `293:7191`, `295:4652` | logo de HOM | vigente |
  | A7 Broker sin logo | `290:975`, `293:6054`, `293:7358`, `295:4826` | nombre del broker | no vigente. Con el logo fijo de HOM el estado no ocurre (PA-1) |
  | B1 Propuesta generada | `290:1137`, `293:6233`, `293:7520`, `295:4995` | sin vista previa | vigente |
  | C1 PDF completo (wireframe, alta fidelidad) | `297:3`, `297:3950` | logo de HOM | vigente |
  | C2 PDF sin comentario (wireframe, alta fidelidad) | `297:59`, `297:4008` | logo de HOM | vigente, variante sin comentario |

  Secciones. Página `17:2` (wireframes): `290:2` mobile, `293:4979` escritorio, `297:2` PDF. Página `1:5` (alta fidelidad): `293:6373` mobile, `295:3799` escritorio, `297:3949` PDF. Los frames muestran tres compañías de ejemplo. Hoy la respuesta trae solo Mercantil Andina (ERP-104 SUP-7).
- Estados sin frame:
  - «Reemplazada». No tiene pantalla. ERP-95 no lista propuestas (SUP-9).
  - Cargando. No hay carga. El resumen se arma desde el estado en memoria.
  - Vacío. Sin selección la pantalla redirige a `/cotizar/resultado`.
  - Plan que ya no se ofrece en A6. Está en la nota del frame, sin dibujo propio.
- Los frames «Próximo paso (provisoria) · Con selección» `210:740`, `212:831`, `212:3772`, `212:4806` quedan reemplazados por esta pantalla. Su borrado lo hace Yaco.

### 4.3 Modelo de datos

**Estado en memoria.** `EstadoCotizacion` suma dos campos opcionales.

```ts
comentario?: string;  // lo que escribió el PAS, sin recortar. Ausente = vacío
propuesta?: PropuestaGenerada;  // la última generada en esta cotización
```

| Acción | Efecto |
|---|---|
| `escribirComentario` (nueva, `{ texto }`) | guarda el texto tal cual |
| `propuestaGenerada` (nueva, `{ para, propuesta }`) | guarda la propuesta devuelta por la acción. `para` es el cliente con el que se generó. Si mientras tanto se eligió otro, es otra cotización y se ignora |
| `cargarVehiculo`, `quitarVehiculo`, `guardarResultado`, `quitarResultado`, `alternarPlan` | conservan `comentario` y `propuesta`. Cambiar el riesgo sigue en la misma cotización (CU-13 RN_3, SUP-6). `guardarResultado` acepta `seleccion` opcional, para dejar marcados los mismos planes en A6 |
| `elegirRamo`, `elegirCliente`, `quitarCliente`, `descartar` | borran `comentario` y `propuesta`. Empieza otra cotización |

`sinResultado` (`estado.ts:56-58`) pasa a conservar `comentario` y `propuesta`. `elegirCliente` y `quitarCliente` los quitan de forma explícita.

**Modelo puro** (`front/src/lib/cotizar/propuesta.ts`).

```ts
type Rotulo = "destacada" | "alternativa";

interface OpcionPropuesta {
  proveedorId: string;
  compania: string;          // nombreCompania(proveedorId)
  cobertura: string;         // texto del plan tal cual (ERP-104 PA-3)
  prima: number;             // precio por mes, redondeado a 2 decimales (SUP-4)
  moneda: "ARS" | "USD";
  rotulo: Rotulo;
  sumaEstimada: number | null;  // valor de referencia del vehículo. null = «No informada» (SUP-16)
}

interface ResumenPropuesta {
  ramo: "automotor";
  cliente: { nombre: string; tipoDocumento: string; numeroDocumento: string; email?: string; telefono?: string; id?: string };
  vehiculo: VehiculoCotizacion;
  opciones: OpcionPropuesta[];   // destacada primero, el resto en el orden de la respuesta
  cotizadaEn: number;            // consultadaEn
  comentario: string | null;     // recortado. Vacío pasa a null
}

interface PropuestaGenerada {
  id: string;
  cotizacionId: string;
  generadaEn: string;            // ISO
  nombreArchivo: string;         // SUP-13
  // Lo que quedó en el PDF. B1 lo muestra de acá y no de la selección en curso, que el PAS
  // puede cambiar si vuelve atrás después de generar.
  cliente: string;
  vehiculo: string;
  cantidadOpciones: number;
  companiaDestacada: string;
}
```

- `resumenDePropuesta(estado)` arma el resumen con `planesElegidos` y `destacada`. Falla con `incompleta` sin cliente, vehículo, hora de consulta o planes elegidos, y con `comentario_largo` si el comentario pasa el tope.
- `validarComentario(texto)` devuelve `{ ok: true, comentario }` o `{ ok: false }` si supera 500 caracteres. Cuenta `texto.length`, como el contador.
- `leerEntradaPropuesta(entrada: unknown)` es el límite de confianza de la acción. Devuelve la entrada tipada o `null`. Rechaza `estimado: true`, `error` presente, `prima <= 0`, moneda distinta de `ARS` y `USD`, más de 50 opciones, comentario largo y `consultadaEn` no numérico.
- `rotulos(opciones)` marca «destacada» la de menor prima. Con empate gana la primera. Es la misma regla que `destacada` (ERP-104 RN-8).

**Base.** Dinero en `NUMERIC(15, 2)`, como dice el encabezado de `20261113023206_schema_actual.sql:52`.

| Entidad | Campos (tipo) | Relaciones | Notas |
|---|---|---|---|
| `estado_propuesta` | enum `generada`, `reemplazada` | | Los estados de CU-14 y CU-15 se agregan con `ALTER TYPE ... ADD VALUE` en sus migraciones (SUP-10) |
| `propuesta` | `id` uuid PK · `id_productor` uuid NOT NULL · `cotizacion_id` uuid NOT NULL · `id_asegurado` integer NULL · `ramo` char(2) NOT NULL CHECK IN (`AU`, `HO`, `CO`, `CC`), los códigos de `poliza.tipo`. Hoy solo llega `AU` · `estado` estado_propuesta NOT NULL DEFAULT `generada` · `cliente_nombre`, `cliente_tipo_documento`, `cliente_numero_documento` NOT NULL · `cliente_email`, `cliente_telefono` NULL · `riesgo` jsonb NOT NULL · `comentario` text NULL CHECK `char_length(comentario) BETWEEN 1 AND 500` · `pas_nombre` text NOT NULL · `pdf_path` text NOT NULL UNIQUE · `cotizada_en` timestamptz NOT NULL · `generada_en` timestamptz NOT NULL DEFAULT now() · `reemplazada_en` timestamptz NULL | `id_productor` → `productor(id)` ON DELETE RESTRICT. `id_asegurado` → `asegurado(id)` ON DELETE RESTRICT. `cliente_tipo_documento` → `tipos_documento(sigla)` | Inmutable salvo `estado` y `reemplazada_en`. CHECK `(estado = 'reemplazada') = (reemplazada_en IS NOT NULL)` |
| `propuesta_opcion` | `id_propuesta` uuid · `orden` smallint · `proveedor_id` text · `compania` text · `cobertura` text · `prima` numeric(15,2) CHECK `> 0` · `moneda` char(3) CHECK IN (`ARS`, `USD`) · `rotulo` text CHECK IN (`destacada`, `alternativa`) · `firma` text NULL · `suma_estimada` numeric(15,2) NULL CHECK `> 0` | PK (`id_propuesta`, `orden`). `id_propuesta` → `propuesta(id)` ON DELETE CASCADE | Una fila por combinación (CU-13 RN_2) |

- Índices: `(id_productor, generada_en DESC)` para la ficha futura (ERP-239 CA-43), `(id_asegurado)`, y único parcial `(id_productor, cotizacion_id) WHERE estado = 'generada'`. Este último garantiza una sola «Generada» por cotización aunque dos pedidos corran a la vez.
- `firma` y `suma_estimada` llegan con la migración de ajuste (T-17). Son NULL porque ya puede haber propuestas guardadas sin esos datos.
- `riesgo` guarda el vehículo tal como se cotizó. Es jsonb porque Hogar, Consorcio y Comercio tienen otro riesgo (CU-17b). No guarda datos del cliente.
- `id_asegurado` es NULL para un cliente nuevo. CU-14 lo completa al persistir el cliente (CU-14 RN_7).
- RLS: `ENABLE` y `FORCE`. `propuesta_select_propio` FOR SELECT TO authenticated USING `id_productor = (SELECT auth.uid())`. `propuesta_opcion_select_propio` con `EXISTS` sobre la propuesta. `REVOKE ALL ... FROM anon, authenticated` y `GRANT SELECT ... TO authenticated`. Sin `INSERT`, `UPDATE` ni `DELETE` directos.
- `auditoria`: `ALTER TYPE accion_auditoria ADD VALUE 'propuesta-generada'` y columna `referencia uuid NULL`. Va en su propia migración, porque un valor nuevo de enum no se puede usar en la misma transacción que lo crea.
- Storage: bucket `propuestas`, privado, `file_size_limit` 5 MB y `allowed_mime_types` `application/pdf`, creado por migración con `INSERT INTO storage.buckets`. Políticas sobre `storage.objects` para `authenticated`, todas con `bucket_id = 'propuestas'` y `(storage.foldername(name))[1] = (SELECT auth.uid())::text`:
  - `INSERT`.
  - `SELECT`.
  - `DELETE` solo si ninguna `propuesta` tiene ese `pdf_path`. Permite limpiar un archivo subido sin fila y nunca borrar un PDF guardado.
  - Sin `UPDATE`.
- Datos mock y datos reales. Los tests usan PAS, clientes y vehículos sintéticos. Ningún dato real en la spec, los tests ni los fixtures.

**Función `registrar_propuesta`.** `SECURITY DEFINER`, `SET search_path = ''`, `EXECUTE` solo para `authenticated`. Es la única forma de escribir una propuesta. Cualquier PAS puede llamarla por PostgREST sin pasar por la Server Action, así que trata todos sus argumentos como no confiables.

```
registrar_propuesta(
  p_id uuid, p_cotizacion_id uuid, p_id_asegurado integer,
  p_cliente jsonb, p_riesgo jsonb, p_opciones jsonb,
  p_comentario text, p_cotizada_en timestamptz
) RETURNS propuesta
```

En una transacción:
1. Toma `auth.uid()`. Exige que sea un `usuario` activo con rol `pas` y fila en `productor`.
2. Lee `pas_nombre` de `usuario` (`nombre || ' ' || apellido`). No lo recibe como argumento.
3. Valida la forma (PA-3). `p_cotizada_en` no puede ser NULL y no tiene ventana de vigencia (RN-7). Opciones de 1 a 50, `prima > 0`, moneda válida, exactamente una «destacada» y que sea la de menor prima, la primera en caso de empate (RN-9). Cada opción puede traer `firma`, texto o NULL, que se guarda en `propuesta_opcion.firma` sin verificarla (PA-7). `sumaEstimada` es un número mayor que 0 o NULL. Comentario de hasta 500 caracteres. Si viene `p_id_asegurado`, debe ser de `auth.uid()`.
4. Exige que exista `storage.objects` con `bucket_id = 'propuestas'` y `name = auth.uid() || '/' || p_id || '.pdf'`. Así ninguna fila apunta a un archivo inexistente.
5. `pg_advisory_xact_lock` sobre `auth.uid()` y `p_cotizacion_id`. Serializa dos generaciones de la misma cotización.
6. `UPDATE propuesta SET estado = 'reemplazada', reemplazada_en = now() WHERE id_productor = auth.uid() AND cotizacion_id = p_cotizacion_id AND estado = 'generada'` (RN-8).
7. Inserta la propuesta y sus opciones.
8. Inserta `auditoria` con `usuario_id = auth.uid()`, `rol = 'pas'`, `accion = 'propuesta-generada'` y `referencia = p_id` (RN-4).

Un error en cualquier paso deshace todo. La función lanza excepciones con prefijo `propuesta:` y un motivo (`invalida`, `sin_archivo`, `sin_permiso`). La acción traduce todos a A5. A6 sale de la comparación de la acción, no de la función.

### 4.4 Contratos

```
Server Action generarPropuestaAccion(entrada: unknown)
Entrada: {
  cotizacionId?: string            // el de estado.propuesta, o uno que el navegador fija en el primer intento
  cliente: ClienteCotizacion        // con id si es existente
  vehiculo: VehiculoCotizacion
  planes: PlanCotizado[]            // los elegidos, en el orden de la respuesta
  consultadaEn: number
  comentario?: string
  dniConductor?: string            // solo para repetir la consulta; no entra al resumen, al PDF ni a la persistencia
}
Respuesta:
  | { tipo: "ok"; propuesta: PropuestaGenerada }
  | { tipo: "cambiaron"; planes: PlanCotizado[]; cambios: CambioDePrecio[] }
  | { tipo: "error" }
Errores: sin sesión o rol distinto de PAS lanza "Sin permiso", como cotizador.acciones.ts:27.
```

- El navegador fija el `cotizacionId` en el primer intento. Si la respuesta se pierde con la propuesta ya guardada, el reintento la reemplaza y no quedan dos «Generada». Con `cotizacionId` ausente la acción crea uno con `crypto.randomUUID()`. Pasa solo en una página sin HTTPS que no es localhost. Uno ajeno no afecta a nadie. La RLS y el filtro por `auth.uid()` de `registrar_propuesta` acotan el reemplazo a las propuestas del PAS.
- Con `cliente.id`, la acción relee el cliente con `ClientesRepoSupabase.obtenerCliente` y usa esos datos en el PDF y en la fila. Si no lo encuentra, responde `error`. Así un PAS no pone su nombre a un cliente ajeno.
- `vehiculo` se valida con `vehiculoDesdeEntrada` (`front/src/lib/cotizar/vehiculo-entrada.ts`), como hace `cotizarVehiculoAccion`.
- La acción consulta de nuevo al hub, una sola vez por «Generar PDF», con el cliente, el vehículo y el DNI del conductor que manda el navegador. El DNI solo sirve para repetir la misma consulta (ERP-342 CA-7): no entra al resumen, al PDF ni a la persistencia. Reusa el mismo camino que `cotizarVehiculoAccion`, con sus resultados parciales y su tiempo de espera, hoy 25 s en el hub para Automotor (`handler.ts:25`) y 30 s en el front (`hub.http.ts:5`).
- Compara cada plan elegido, por `proveedorId` y `cobertura`, con el plan nuevo. Hay cambio si la prima o la moneda son distintas, si el plan ya no viene, o si viene con `error` o `estimado: true`. `CambioDePrecio` lleva `proveedorId`, `cobertura`, `antes` y `ahora`, con `ahora` ausente si el plan ya no está.
- Sin cambios, `consultadaEn` pasa a ser la hora de esta consulta nueva, que es la que va a la propuesta y al PDF.
- Si el hub no responde en conjunto, la acción responde `error` y no genera. No se asume que los precios siguen iguales.
- El hub se consulta, no se emite nada. Ninguna póliza se emite ni se contacta a la compañía fuera de la cotización.
- La consulta nueva protege el recorrido normal de la pantalla contra precios viejos. No impide que un PAS llame a `registrar_propuesta` por PostgREST con precios inventados, porque la función no puede verificarlos. Eso lo cubrirá la firma (PA-7).

```
interface PropuestasRepo {
  guardar(datos: DatosPropuesta, pdf: Uint8Array): Promise<PropuestaGenerada>;
  urlDelPdf(id: string): Promise<string | null>;   // null si no existe o no es del PAS
}
```

- `PropuestasRepoSupabase.guardar` sube con `upsert: false`. Llama a `rpc("registrar_propuesta")`. Si la subida falla, intenta borrar el archivo, que pudo quedar guardado. Si el RPC falla, busca la propuesta por su id. Si existe, se perdió la respuesta y devuelve éxito. Si no, borra el archivo y relanza. Si el borrado también falla, registra `console.error` con `evento: "propuesta.pdf_huerfano"`, el id y el motivo de `motivoSeguro` (`front/src/lib/errores.ts`), sin datos del cliente (SUP-11).
- `urlDelPdf` lee `pdf_path` por RLS y llama a `createSignedUrl(path, 60)`. Sin la opción `download`, que obliga al navegador a descargar y contradice SUP-12 y CA-8. El costo es que, si el PAS lo descarga desde el visor, el archivo se llama como el id de la propuesta.
- Una falla de la base o de Storage al abrir el PDF responde 500 y no 404, para no confundirla con una propuesta que no existe.

```
GET /propuestas/<id>/pdf
302 → URL firmada (60 s)
404 si el id no es un uuid, no existe o es de otro PAS
Sin sesión → redirección al inicio de sesión de verifySession
Rol distinto de PAS → 404
```

- Autenticación y permisos: solo PAS. La sesión se valida en la página, en la acción y en el Route Handler, porque Next no extiende la verificación de una página a sus acciones (`front/node_modules/next/dist/docs/app/guides/data-security.md:339`).
- Formato del archivo: PDF A4 de `@react-pdf/renderer` 4.9.2, con la fuente Helvetica estándar (SUP-8) y el logo de HOM incrustado desde `front/public/hom-logo.png` (RN-17, SUP-15). Fechas y horas en `es-AR` con zona `America/Argentina/Buenos_Aires` (SUP-3), porque el servidor puede correr en UTC.

### Decisiones técnicas

**Dónde se genera el PDF.** Recomendada, Server Action de Next en Node. Tiene la sesión, sigue el patrón de `cotizador.acciones.ts` y deja el acceso a datos en `front/src/lib/`. Alternativas:
- Edge Function en Deno. Gana aislamiento del front. Pierde la lectura de cliente y usuario ya escrita en `lib/`, suma un contrato HTTP nuevo y toca `supabase/functions/**`. ADR-004 reserva las Edge Functions para el hub de aseguradoras.
- Generarlo en el navegador. No necesita servidor. El servidor no controla lo que se sube, y el navegador del PAS tendría que subir datos personales armados del lado del cliente.

**Librería.** Recomendada, `@react-pdf/renderer`. Medido con `npm view` el 2026-12-18: versión 4.9.2, modificada el 2026-11-26, licencia MIT, acepta React 19 como peer. Next ya la deja fuera del bundle. Describe el PDF con componentes, igual que las pantallas, y la tabla de opciones se arma con flexbox. Alternativas:
- `pdfkit` 0.21.0 (2026-11-20, MIT). Es la base de react-pdf. Más liviana, pero cada coordenada se calcula a mano.
- `pdf-lib` 1.17.1. Sin publicaciones desde 2022-05-12. Descartada por falta de mantenimiento.
- `jspdf` 4.2.1. Pensada para el navegador.
- Chromium sin cabeza. Fidelidad HTML completa, pero suma un binario de cientos de MB al despliegue.

**Dónde se guarda.** Recomendada, bucket privado de Supabase Storage con RLS por carpeta del PAS y URL firmada de 60 segundos. Alternativas:
- `bytea` en la tabla. Una sola transacción, pero agranda la base y cada lectura trae el archivo.
- Regenerar el PDF al abrirlo. Sin archivo guardado, pero el documento podría cambiar con la plantilla, y CU-14 RN_6 y CU-15 postcondición 4 piden que no cambie.
- Bucket público. Expone datos personales a cualquiera con el enlace.

**Atomicidad entre archivo y fila.** Recomendada, subir primero, registrar después y borrar si falla. La fila nunca apunta a un archivo inexistente (paso 4 de la función). Un fallo deja a lo sumo un archivo sin fila, que el PAS no ve. Alternativa, fila en un estado «generando» antes del archivo. Suma un estado intermedio visible y una reconciliación de filas.

**Escritura por función.** Recomendada, `registrar_propuesta` `SECURITY DEFINER` sin permisos de escritura directos. Garantiza que toda propuesta tenga su auditoría y su reemplazo, aun si alguien llama a PostgREST sin la Server Action. Alternativa, `GRANT INSERT, UPDATE` con RLS y auditoría con `registrarAuditoriaSinFallar` de `front/src/lib/audit/index.ts`. Usa lo existente, pero la propuesta puede quedar sin auditoría y un PAS puede insertar filas por PostgREST sin pasar por las validaciones. Por eso la auditoría de ERP-95 no pasa por `lib/audit`.

**Auditoría dentro de la función.** Aprobado por Yaco el 2026-12-18 como desvío de `front/src/lib/audit`. `registrar_propuesta` escribe la fila de `auditoria` con el valor nuevo `propuesta-generada` del enum `accion_auditoria` y la columna nueva `referencia`. `front/src/lib/audit/**` no cambia y ERP-95 no lo llama.

**Logo del PDF.** Decidido por Yaco el 2026-12-18 (PA-1). Logo fijo de HOM, el mismo archivo `front/public/hom-logo.png` de la barra superior. `propuesta-pdf.tsx` lee los bytes con `readFile(join(process.cwd(), "public", "hom-logo.png"))` en la primera generación, los guarda en memoria del proceso y los pasa a `<Image>` como `{ data, format: "png" }`. La vista previa del resumen usa `/hom-logo.png` con `next/image`, como `top-bar.tsx`. Sin tabla, bucket ni columna de marca. Alternativas descartadas:
- Logo por organización con tabla y bucket. Necesita un CU de administración que no existe (CU-49).
- Diferir el logo y mostrar el nombre del broker. Ya no hace falta con un logo fijo.
- Pedir el logo por HTTP a la propia app. Depende de la URL pública y suma una llamada de red por PDF.

**Integridad del precio.** Decidido por Yaco el 2026-12-18 (PA-3) y ajustado el 2026-12-19 (PA-7). Se quita la ventana de 30 minutos. La acción consulta de nuevo al hub y compara antes de generar. La función valida la forma. Cada opción tiene una columna `firma` opcional que se guarda sin verificar, para que el hub firme los precios más adelante. La verificación (qué se firma, con qué secreto, dónde se comprueba) no está definida y se decide en su propio trabajo. Límite aceptado hasta entonces. Un PAS puede armar un PDF falso fuera del sistema, y dentro del sistema puede registrar una propuesta con precios que el hub no devolvió si llama a la acción o a la función con datos inventados de forma válida.

**Copia congelada en la propuesta.** Recomendada, columnas del cliente, `riesgo` jsonb y `propuesta_opcion`. Cumple «generar no modifica cliente ni riesgo» (CU-13 RN_3) y «editar el cliente no cambia las propuestas» (ERP-239 CA-37), y no persiste al cliente nuevo (ERP-239 CA-25). Confirmada por Yaco el 2026-12-18 (PA-2).

**Dónde vive «Propuesta generada».** Recomendada, `/cotizar/propuesta/generada` con los datos en memoria. Dentro de `/cotizar` el PAS puede volver atrás y generar otra, que reemplaza a la anterior. Alternativa, `/propuestas/<id>` leída de la base. Sobrevive a una recarga, pero sale del proveedor de `/cotizar` y la cotización en memoria se pierde, así que «Reemplazada» no ocurriría nunca. Queda para cuando exista la ficha o CU-14.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | Solo se arma la propuesta de un ramo masivo con al menos una combinación compañía-cobertura elegida. | CU-13 RN_1, SUP_2 (Yaco, 2026-12-17) |
| RN-2 | La propuesta puede incluir varias combinaciones, una fila por cada una. | CU-13 RN_2 |
| RN-3 | Generar la propuesta no modifica el cliente ni el riesgo de la cotización. | CU-13 RN_3 |
| RN-4 | Generar se audita con la propuesta, su cotización, el PAS y la fecha. | CU-13 RN_4 |
| RN-5 | Generar no envía la propuesta. | CU-13 RN_5 |
| RN-6 | El PDF no muestra comisión ni descuento. | CU-13 RN_6, CU-19 y CU-20 fuera de alcance |
| RN-7 | Antes de generar, la acción consulta de nuevo al hub y compara con lo que vio el PAS. Si algún plan cambió de prima o moneda, ya no viene o viene estimado o con error, no se genera: se avisa y se actualiza la pantalla con los precios nuevos. No hay ventana de 30 minutos. | Decisión de Yaco (2026-12-19), reemplaza a ERP-104 SUP-2 para esta pantalla |
| RN-8 | Cada «Generar PDF» crea una propuesta nueva cuyo PDF no cambia. La «Generada» anterior de la misma cotización pasa a «Reemplazada», que no se envía ni tiene resultado. Una «Enviada» no se toca ni se regenera. | CU-13 RN_7 y SUP_5, decisión de Yaco (2026-12-17), confirmada por Mateo (2026-12-21) |
| RN-9 | Entre las combinaciones, la de menor precio es «Opción destacada» y las demás «Alternativa». Con empate gana la primera. | CU-18 RN_8, ERP-104 RN-8 |
| RN-10 | Solo entran combinaciones con precio real. Ninguna con `estimado: true`, con `error` o con prima 0. | ADR-012, ERP-104 RN-5 y RN-14 |
| RN-11 | El asegurado es el tomador. El resumen y el PDF tienen un solo bloque de cliente. | CU-13 SUP_6, ERP-87-89 SUP-5 |
| RN-12 | Generar no persiste al cliente nuevo. | CU-10 RN_5, CU-14 RN_7, ERP-239 CA-25 |
| RN-13 | Cada PAS ve, abre y reemplaza solo sus propuestas. | CU-10 RN_2, `AGENTS.md` |
| RN-14 | El PDF lleva al pie «HOM intermedia. La póliza la emite la compañía. Los precios están sujetos a su confirmación.». | Decisión de Yaco (2026-12-18), CU-18 RN_9 |
| RN-15 | Un toque, un doble toque o un doble montaje generan una sola propuesta. | CU-13 flujo, ERP-104 RN-16 |
| RN-16 | El PAS puede agregar un comentario opcional de hasta 500 caracteres que aparece en el PDF debajo de las opciones. | CU-13 SUP_3 (Yaco, 2026-12-17), SUP-1 (Yaco, 2026-12-18) |
| RN-17 | El PDF y su vista previa llevan siempre el logo de HOM. No hay logo por broker. | CU-13 RN_9 y SUP_1, PA-1 (Yaco, 2026-12-18) |
| RN-18 | Cada opción muestra su suma estimada en el resumen y en el PDF. Es el valor de referencia del vehículo, igual en todas las filas, y se rotula «Suma estimada» porque no la informó la compañía. Sin valor dice «No informada». | CU-13 RN_11, decisiones de Mateo (2026-12-20) y Yaco (2026-12-22) |
| RN-19 | Por el momento el PDF no lleva apartado de condiciones. | CU-13 RN_9, decisión de Mateo (2026-12-20) |

Resolución de los supuestos del CU-13:

| CU-13 | Resolución |
|---|---|
| SUP_1 | Resuelto el 2026-12-17. Plantilla fija A4 con lo listado en 4.2. El logo es el de HOM, fijo (RN-17, PA-1 resuelta el 2026-12-18). |
| SUP_2 | Fuera de la iteración 1. Solo ramo masivo (Yaco, 2026-12-17). La regla del precio cargado por el PAS (Mateo, 2026-12-20) queda en CU-13 RN_10. |
| SUP_3 | Resuelto el 2026-12-17. Comentario opcional del PAS (RN-16). El tope de 500 se confirmó el 2026-12-18 (SUP-1). |
| SUP_4 | Resuelto por Mateo el 2026-12-21. «Enviada» vence a los 30 días y el PDF se conserva 90, los dos desde el envío. Se implementa con CU-14 y CU-15. |
| SUP_5 | Resuelto el 2026-12-17. Cada generación es una propuesta nueva y la anterior pasa a «Reemplazada» (RN-8). |
| SUP_6 | Resuelto el 2026-11-26. Asegurado igual a tomador (RN-11). |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Sin planes elegidos al entrar | Vuelve a `/cotizar/resultado`. |
| Sin ramo o tras recargar | Vuelve a `/cotizar` (`estado.ts:95-99`). |
| Un precio cambió desde que lo vio el PAS | La acción responde `cambiaron`. A6 con el antes y el ahora, y la selección queda con los precios nuevos. No queda archivo ni fila. |
| Un plan elegido ya no viene en la consulta nueva, o viene con error o estimado | Cuenta como cambio. A6 lo muestra sin precio nuevo y lo saca de la selección. |
| El hub no responde en la consulta nueva | La acción responde `error`. A5. No se genera con precios sin confirmar. |
| Dos «Generar PDF» seguidos en que el segundo ve otro precio | Cada uno compara por su cuenta. El segundo responde `cambiaron` si el precio se movió entre los dos. |
| Comentario de más de 500 caracteres | A3. «Generar PDF» deshabilitado. La acción y la función también lo rechazan. |
| Comentario solo con espacios | Se guarda como sin comentario. El PDF no muestra la caja (C2). |
| Falla la subida a Storage | A5. No se llamó a la función. Nada queda guardado. |
| Falla la función después de subir | A5. `guardar` borra el archivo. Si el borrado falla, queda un archivo sin fila y un log `propuesta.pdf_huerfano` (SUP-11). |
| Falla la auditoría | La función deshace la propuesta y el reemplazo. A5. |
| Se corta la conexión durante la acción | La promesa de la Server Action falla y la pantalla pasa a A5. Si el servidor terminó, la propuesta existe y la siguiente generación la reemplaza. |
| Doble toque en «Generar PDF» | Una sola llamada. El botón queda deshabilitado en A4 y la llamada en curso se reusa (RN-15). |
| Vuelve con «atrás» mientras genera, cambia algo y toca de nuevo | Es otro pedido. Sale cuando termina el primero y reemplaza a su propuesta (RN-8). Los precios de un vehículo nunca se guardan como de otro. |
| Dos planes de la misma compañía con el mismo texto de cobertura | Se empareja primero el de igual precio y después el de precio más cercano. Nada más los distingue. |
| Comentario con muchos renglones | Sigue en la página siguiente del PDF. |
| Dos pestañas generan la misma cotización a la vez | La función las serializa. La segunda reemplaza a la primera. Nunca quedan dos «Generada» de la misma cotización (índice único parcial). |
| Un plan con `estimado: true`, `error` o prima 0 en la entrada | La acción responde `error` y no sube nada (RN-10). |
| `cliente.id` que no es del PAS | `obtenerCliente` no lo encuentra por RLS y la acción responde `error`. La función también rechaza `p_id_asegurado` ajeno. |
| Llamada directa a `registrar_propuesta` por PostgREST | Rige la misma validación. Sin archivo en la carpeta del PAS, rechaza. |
| Insert, update o delete directo sobre `propuesta` | Denegado por permisos. |
| Otro PAS abre `/propuestas/<id>/pdf` | 404. |
| URL firmada vencida | Storage la rechaza. El PAS vuelve a tocar «Ver PDF». |
| El servidor no puede leer `hom-logo.png` | La acción no arma el PDF, responde `error` y la pantalla pasa a A5. No sube nada. El log no lleva datos del cliente. |
| Un PAS llama a `registrar_propuesta` por PostgREST con precios inventados de forma válida | Se registra la propuesta. Es el límite aceptado hasta que exista la firma (PA-3, PA-7). La acción, en cambio, compara con el hub y lo detecta. |
| Cambiar cliente o ramo después de generar | Empieza otra cotización. La propuesta anterior queda «Generada» (SUP-6). |
| Cambiar el vehículo después de generar | Misma cotización. La próxima generación reemplaza a la anterior. |
| Usuario sin sesión o sin rol PAS | `verifySession` en página, acción y Route Handler, como `cotizador.acciones.ts:26-27`. |

## 7. Criterios de aceptación verificables

CA-1 a CA-9 salen del flujo del CU-13. CA-10 a CA-20 salen de las decisiones del 2026-12-18 y de este diseño. CA-18 se retiró el 2026-12-18 con el logo fijo de HOM (PA-1). Su número no se reusa.

- [x] CA-1: Con planes elegidos, `/cotizar/propuesta` muestra el resumen A1. Bloques «Cliente» con nombre y documento, «Vehículo», una fila por combinación con compañía, cobertura, hora de cotización, suma estimada, precio por mes y rótulo, la nota de precio, la vista previa del PDF con el logo de HOM y el comentario vacío con `0/500`. (CU-13 paso 2, RN-17)
- [x] CA-2: Sin planes elegidos, `/cotizar/propuesta` vuelve a `/cotizar/resultado`.
- [x] CA-3: «‹ Volver a elegir» abre `/cotizar/resultado` con la selección. «Corregir datos» del vehículo abre `/cotizar/vehiculo` con sus datos y el del cliente abre `/cotizar/asegurado`. Volver al resumen conserva el comentario si no cambió el cliente. (CU-13 `3a`, `3b`)
- [x] CA-4: «Generar PDF» con precios sin cambios deja una fila en `propuesta` con estado `generada`, sus filas en `propuesta_opcion`, un archivo en `propuestas/<id_productor>/<id>.pdf` y navega a B1. (CU-13 pasos 4 a 6)
- [x] CA-5: El PDF es A4 y tiene título, fecha y hora de generación, nombre del PAS, cliente, vehículo, una fila por combinación con rótulo, hora de cotización, suma estimada y precio por mes, la nota de precio, el comentario si existe, el logo de HOM en el encabezado y la leyenda de RN-14. No tiene comisión, descuento ni apartado de condiciones. (SUP_1, RN-6, RN-17, RN-18, RN-19)
- [x] CA-6: Si falla la subida, la función o la auditoría, la pantalla muestra A5, no queda ninguna fila en `propuesta` ni auditoría nueva, y el archivo subido se borra. El comentario se conserva y «Reintentar» vuelve a generar. (CU-13 `4a`)
- [x] CA-7: Mientras genera, el botón dice «Generando PDF…» y está deshabilitado, igual que «Volver a elegir», «Corregir datos» y el comentario. Dos toques producen una sola llamada a `generarPropuestaAccion`. (RN-15)
- [x] CA-8: B1 muestra «Generada», «Propuesta generada», el subtítulo con el nombre del cliente, los datos, «Ver PDF» y «Enviar a <cliente>» deshabilitado (PA-4). «Ver PDF» abre el PDF de esa propuesta. «Volver al inicio» lleva a `/pendientes`. (CU-13 paso 6)
- [x] CA-9: Generar no persiste al cliente nuevo y no cambia `asegurado`. Con cliente nuevo, `id_asegurado` queda NULL. Con cliente existente, queda su id y los datos del cliente salen de la base. (CU-13 postcondición 5, RN-12). La consulta de comparación al hub es de solo lectura.
- [x] CA-10: Al tocar «Generar PDF», la acción consulta de nuevo al hub. Si la prima o la moneda de un plan elegido cambió, o el plan ya no viene, responde `cambiaron`, no sube archivo ni registra propuesta, y la pantalla muestra A6 con el antes y el ahora y la selección actualizada. Sin cambios genera y `consultadaEn` es la hora de la consulta nueva. Si el hub no responde, A5. La función no rechaza por la hora de cotización. (RN-7)
- [x] CA-21: `registrar_propuesta` acepta `firma` opcional en cada opción, texto o NULL, la guarda en `propuesta_opcion.firma` sin verificarla y rechaza una firma que no sea texto. Sin firma, queda NULL. (PA-7)
- [x] CA-22: Cada opción del resumen y del PDF muestra su suma estimada, que queda en `propuesta_opcion.suma_estimada`. Sin valor de referencia dice «No informada» y queda NULL. `registrar_propuesta` rechaza una suma que no sea un número mayor que 0. (RN-18)
- [x] CA-11: Un comentario de 501 caracteres muestra A3 y deshabilita «Generar PDF». La acción y la función rechazan más de 500. Un comentario solo con espacios se guarda como NULL. (RN-16, SUP-1)
- [x] CA-12: Generar otra vez en la misma cotización deja la anterior en `reemplazada` con `reemplazada_en` y la nueva en `generada`. Dos llamadas concurrentes a `registrar_propuesta` con la misma cotización dejan una sola `generada`. (RN-8)
- [x] CA-13: Generar después de elegir otro cliente crea otra cotización y la propuesta anterior sigue `generada`. (SUP-6)
- [x] CA-14: Cada propuesta generada deja exactamente una fila de `auditoria` con `accion = 'propuesta-generada'`, el usuario, el rol, la fecha y `referencia` igual al id. Si la auditoría falla, no queda la propuesta. (RN-4)
- [x] CA-15: Un PAS no lee propuestas, opciones ni archivos de otro PAS. `authenticated` no puede insertar, actualizar ni borrar `propuesta` o `propuesta_opcion` directamente. `anon` no lee nada. Un PAS no puede borrar un PDF referenciado por una propuesta ni subir a la carpeta de otro. (RN-13)
- [x] CA-16: La acción rechaza planes con `estimado: true`, con `error`, con prima 0, con moneda inválida o un `cliente.id` que el PAS no puede leer, sin subir nada. (RN-10)
- [x] CA-17: `/propuestas/<id>/pdf` redirige a una URL firmada de 60 segundos para una propuesta propia, responde 404 para una ajena o inexistente y pide sesión sin ella.
- [x] CA-19: Las pantallas coinciden con la alta fidelidad de A1 a A5 y B1, y A6 con el frame nuevo de PA-7, en mobile y escritorio, con las actualizaciones de PA-6 y PA-9. `propuesta-provisoria.tsx` y su test ya no existen.
- [x] CA-20: Si el servidor no puede leer `hom-logo.png`, la acción responde `error`, no sube archivo ni registra propuesta, y la pantalla muestra A5. (RN-17)

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Edge Function en Deno para generar el PDF | Contrato HTTP nuevo y `supabase/functions/**` para algo que no es una aseguradora (ADR-004). Ver «Decisiones técnicas» en 4. |
| `pdf-lib` | Sin publicaciones desde 2022-05-12 (medido con `npm view`). |
| Chromium sin cabeza | Binario de cientos de MB en el despliegue para una plantilla fija. |
| PDF en una columna `bytea` | Agranda la base y cada lectura trae el archivo. |
| Regenerar el PDF al abrirlo | El documento podría cambiar con la plantilla. CU-14 RN_6 y CU-15 postcondición 4 piden que no cambie. |
| Bucket público | Expone datos personales con solo tener el enlace. |
| Auditoría con `registrarAuditoriaSinFallar` fuera de la transacción | La propuesta podría quedar sin auditoría. Ver «Decisiones técnicas» en 4. |
| `GRANT INSERT, UPDATE` sobre `propuesta` con RLS | Un PAS podría escribir por PostgREST sin validaciones, reemplazo ni auditoría. |
| Persistir al cliente nuevo al generar | Contradice CU-14 RN_7 y ERP-239 CA-25. |
| Tabla de cotizaciones persistidas | Es CU-12, diferido en la iteración 1 (PA-2). |
| Opciones en jsonb dentro de `propuesta` | Pierde `NUMERIC(15, 2)` y los CHECK de importe y moneda. La ficha (ERP-239 CA-43) necesita la compañía de cada propuesta. |
| Reservar ya `enviada`, `aceptada`, `rechazada` y `vencida` en el enum | Valores sin reglas ni código. Agregarlos después no rompe nada (SUP-10). |
| «Propuesta generada» en `/propuestas/<id>` leída de la base | Sale de `/cotizar` y pierde la cotización en memoria, y «Reemplazada» no ocurriría. Ver «Decisiones técnicas» en 4. |
| Un `window.open` tras una Server Action para «Ver PDF» | Los navegadores bloquean ventanas abiertas después de un `await`. Un enlace a un Route Handler abre la pestaña en el mismo toque. |
| Logo por organización, con tabla `organizacion`, bucket `marcas` y pantalla de carga | Necesita un CU de administración que no existe (CU-49). Yaco eligió el logo fijo de HOM (PA-1, 2026-12-18). |
| Diferir el logo y mostrar el nombre del broker (A7, C2) | Yaco eligió el logo fijo de HOM (PA-1, 2026-12-18). Con él, `propuesta.marca_nombre` y la lectura de `usuario.organizacion` no tienen uso. |
| Verificar ya la firma de los precios | Falta definir qué se firma, con qué secreto y dónde se comprueba, y la función de base no puede verificar un HMAC sin un secreto. Esta rebanada solo deja la columna `firma` (PA-7, 2026-12-19). |
| Ventana de vigencia de 30 minutos en la acción y la función | Reemplazada por la consulta nueva al hub con comparación (PA-7, 2026-12-19). La ventana de ERP-104 sigue en «Comparar primas» y no se toca. |
| Guardar cada respuesta del hub en el servidor | Es CU-18 SUP_10 y CU-12, diferidos (PA-3). |
| Ocultar «Enviar a <cliente>» hasta CU-14 | Se aparta del frame. Yaco eligió mostrarlo deshabilitado (PA-4, 2026-12-18). |
| Conservar el vehículo al cambiar de cliente | Cambia el reductor y tests de ERP-101. Yaco mantuvo el comportamiento actual (PA-5, 2026-12-18). |

## 9. Supuestos

- [x] SUP-1: El comentario admite hasta 500 caracteres. → *confirmado por: Yaco, 2026-12-18*
- [x] SUP-2: La URL firmada del PDF vence a los 60 segundos. Alcanza para abrirlo y limita la exposición si se reenvía el enlace. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-3: Fecha y hora del PDF en formato `es-AR` y zona `America/Argentina/Buenos_Aires`. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-4: La prima se guarda en `NUMERIC(15, 2)` redondeada a dos decimales, igual que la muestra `formatearPrima`. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-5: Sin objeto. El PDF y la vista previa no muestran el nombre del broker, porque llevan el logo fijo de HOM (PA-1). `usuario.organizacion` no se lee. → *confirmado por: Yaco, 2026-12-18 (PA-1, logo fijo de HOM)*
- [x] SUP-6: Elegir otro ramo o cliente empieza otra cotización, y su propuesta anterior sigue «Generada». Cambiar el vehículo mantiene la cotización, y la próxima generación reemplaza a la anterior. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-7: El comentario se guarda en el estado en memoria. Sobrevive a «Volver a elegir», a «Corregir datos» del vehículo y a un error. Se borra al cambiar de cliente o ramo. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-8: El PDF usa Helvetica, una fuente estándar de PDF que no hay que incrustar, y no la tipografía de los frames. Cubre los acentos, la eñe y las comillas angulares. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-9: Una propuesta «Reemplazada» no se muestra en ninguna pantalla de ERP-95. La ficha del cliente la mostrará en ERP-239. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-10: El enum `estado_propuesta` nace con `generada` y `reemplazada`. CU-14 y CU-15 agregan sus estados en sus migraciones. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-11: Un PDF subido sin fila que no se pudo borrar queda en Storage hasta una limpieza manual. Se registra con el log `propuesta.pdf_huerfano`. La limpieza automática va en una Tarea aparte. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-12: «Ver PDF» abre `/propuestas/<id>/pdf` en una pestaña nueva y el navegador muestra o descarga el PDF según su configuración. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-13: El nombre visible del archivo sigue el frame `295:5115` y no incluye el documento del cliente. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-14: Todas las filas del PDF muestran la misma hora de cotización, `consultadaEn`, porque el hub no trae hora por plan (`hub.ts:28-38`). → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [x] SUP-15: El servidor desplegado puede leer `front/public/hom-logo.png` con `readFile(join(process.cwd(), "public", "hom-logo.png"))`. Que `@react-pdf/renderer` 4.9.2 incrusta esos bytes está medido (4). Que el trazado de archivos de Next copie el logo junto a la función del servidor no está medido. T-10 lo comprueba con `npm run build`, buscando `public/hom-logo.png` en los `.nft.json` de la ruta que importa la acción. Si no lo copia, la salida es `outputFileTracingIncludes` en `next.config.ts`, un archivo que esta spec no toca, y se vuelve a consultar. → *confirmado por: ___* → *medido el 2026-12-22: `hom-logo.png` está en el `.nft.json` de `/cotizar/propuesta` sin tocar `next.config.ts`, y con `next build` y `next start` el PDF se genera. Falta verlo en el hosting real*
- [x] SUP-16: La suma estimada es `vehiculo.sumaAsegurada`, el valor de referencia que el formulario ya trae, y es la misma en todas las filas. Sancor cotiza con ese valor. Mercantil usa el suyo y descarta el que se le manda (ERP-333 RN-4). Cuando el hub exponga la suma de cada compañía, la fila pasa a mostrar esa. → *confirmado por: Yaco, 2026-12-22 (aprobación de la spec)*
- [ ] SUP-17: El PDF muestra solo los caracteres que tiene Helvetica (SUP-8). Un emoji se quita. Una letra de otro idioma pasa a la más parecida, «Łukasz» a «Lukasz». Un signo que cambia el sentido se escribe con otros, «−» como «-», «≤» como «<=», «✓» como «(sí)» y «✗» como «(no)». Lo que no tiene equivalente, como el cirílico, sale como «?». Sin esto react-pdf los cambia en silencio por otro signo (medido el 2026-12-22). Un comentario solo con emojis queda sin caja en el PDF. La propuesta guardada conserva el texto original. → *a confirmar por Yaco*

## 10. Preguntas abiertas

- [x] PA-1: ¿Dónde se carga y de dónde se lee el logo del broker? → *Resuelta. Logo fijo de HOM, `front/public/hom-logo.png`, en el PDF y en la vista previa. Sin carga de logo, sin logo por broker y sin tabla ni bucket de marcas. Se quitan `propuesta.marca_nombre`, la lectura de `usuario.organizacion`, el estado A7 y CA-18 (RN-17). Confirmado por: Yaco, 2026-12-18.*
- [x] PA-2: ¿Qué es «la cotización» a la que se asocia la propuesta, y cómo «deja de estar En curso» si la cotización no se persiste (CU-12 RN_1)? → *Resuelta. La cotización sigue siendo de sesión. La propuesta guarda una copia congelada (cliente, riesgo, opciones y hora) y un `cotizacion_id` que vive en el estado en memoria. No hay registro «En curso» que actualizar. Sin tabla `cotizacion`. Confirmado por: Yaco, 2026-12-18.*
- [x] PA-3: ¿Alcanza con validar en el servidor los precios que manda el navegador? → *Resuelta y ajustada por PA-7. La acción y la función validan forma, `estimado`, `error` y prima. Sin firma HMAC ni respuestas del hub guardadas. Límite aceptado. Un PAS puede falsear un PDF fuera del sistema, y puede registrar precios inventados con forma válida (4, «Integridad del precio»). Confirmado por: Yaco, 2026-12-18.*
- [x] PA-4: ¿Qué hace «Enviar a <cliente>» en B1 hasta que exista CU-14? → *Resuelta. Se muestra deshabilitado, como en el frame. La US de CU-14 lo habilita. Confirmado por: Yaco, 2026-12-18.*
- [x] PA-5: ¿«Corregir datos» del cliente lleva a «Datos del asegurado» con el comportamiento actual? → *Resuelta. Sí. Elegir otro cliente sigue borrando el vehículo (`estado.ts:66`, ERP-101), y el PAS vuelve a cargar el vehículo y a consultar. Confirmado por: Yaco, 2026-12-18.*
- [x] PA-6: Logo de HOM en los frames. Hecho en A1 a A6, C1 y C2, y A7 quedó marcado como obsoleto. → *Confirmado por: Yaco, 2026-12-22.*
- [x] PA-7: Sin ventana de 30 minutos, con consulta de comparación y firma preparada. → *Decidido por Yaco el 2026-12-19.* Detalle aprobado con la spec el 2026-12-22:
  - Qué cuenta como cambio. Prima o moneda distinta, plan que ya no viene, o plan con error o estimado. Un plan nuevo que antes no estaba no cambia nada.
  - Qué hace la pantalla. No genera, avisa con el antes y el ahora, actualiza la selección y deja que el PAS vuelva a tocar «Generar PDF».
  - Hora de cotización. Con precios sin cambios, `consultadaEn` pasa a la hora de la consulta nueva.
  - Hub sin respuesta. `error`, no se genera.
  - Frame de A6. Redibujado y aprobado el 2026-12-22 (PA-9).
  - Firma. Esta rebanada deja `propuesta_opcion.firma` y la acepta sin verificar. Qué se firma, con qué secreto y dónde se verifica queda para otro trabajo.
  → *Confirmado por: Yaco, 2026-12-22.*
- [x] PA-8: ¿Qué es la «vigencia» de cada opción? El hub trae el período de la póliza, que calcula el adaptador, un mes en Mercantil y un año en Sancor. No es hasta cuándo vale el precio. → *Diferida. No entra en esta entrega y no se guarda. Mateo define después cuál de las dos es (CU-13 SUP_7). Confirmado por: Yaco, 2026-12-22.*
- [x] PA-9: Frames con suma estimada en A1 a A6, C1 y C2, A6 con «Precios cambiaron» y notas de C1 y C2 corregidas. Se quitó «Vigentes hasta las 15:02» de A1 a A5 (RN-7) y se borraron cuatro frames repetidos de una propuesta anterior de A6. → *Confirmado por: Yaco, 2026-12-22.*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-18 | Versión inicial (borrador) | Decisiones de Yaco del 2026-12-17, frames aprobados el 2026-12-18 | |
| 2026-12-18 | Se corrigen en este mismo PR los casos de uso CU-10 (SUP_4), CU-12 (RN_6), CU-13, CU-14 (precondición) y CU-15 (RN_1). CU-13 resuelve SUP_1 a SUP_6 y suma RN_7 a RN_9. La vuelta de «Corregir datos» pasa por la comparación (CU-18 RN_10). «En curso» queda como estado de sesión (CU-12 RN_1). El cliente nuevo no se persiste al generar (CU-14 RN_7) | Pedido de Yaco, 2026-12-18 | |
| 2026-12-18 | PA-1 a PA-5, SUP-1 y SUP-5 resueltos. Logo fijo de HOM (RN-17). Se quitan `propuesta.marca_nombre`, la lectura de `usuario.organizacion`, el estado A7 y CA-18. C2 queda como variante sin comentario. «Enviar a <cliente>» deshabilitado. Validación de forma y vigencia con su límite. Auditoría dentro de `registrar_propuesta` aprobada como desvío de `lib/audit`. Nuevos RN-17, CA-20, SUP-15 y PA-6 (frames sin el logo de HOM) | Decisiones de Yaco, 2026-12-18 | |
| 2026-12-19 | Se quita la ventana de 30 minutos de la acción y la función. La acción consulta de nuevo al hub y compara antes de generar (RN-7, CA-10, A6 «Precios cambiaron»). `propuesta_opcion.firma` opcional y sin verificar. Se quita el motivo `caducada`. Nuevos CA-21 y PA-7. CU-13 RN_8 y postcondición 5 ajustados | Pedido de Yaco, 2026-12-19 | |
| 2026-12-22 | Se restaura esta spec, que el merge `f72f917` había reemplazado por un borrador paralelo, y se incorpora el ajuste del 2026-12-19, que no había llegado a `main`. Se suman las decisiones de Mateo: suma estimada por opción (RN-18), sin apartado de condiciones (RN-19), vencimiento y conservación (CU-13 SUP_4), alcance de «Reemplazada» y «Enviada» (RN-8) y precio en ramo no masivo (CU-13 RN_10). No se toman del borrador: el ramo no masivo dentro del alcance, el tomador distinto del asegurado (RN-11) y las preguntas sobre bucket, ruta y tabla, que el PR #123 ya resolvió. La vigencia por opción queda diferida (PA-8). Nuevos CA-22, SUP-16, PA-8 y PA-9 | Pedido y aprobación de Yaco, 2026-12-22 | |
| 2026-12-22 | Implementación de la rebanada B. `PropuestaGenerada` lleva los datos que muestra B1. `propuestaGenerada` se asocia a su cliente. La URL firmada no fuerza la descarga (SUP-12). Servidor falso para el E2E, aprobado por Yaco. SUP-15 medido. Nuevo SUP-17 | Hallazgos al implementar | |
| 2026-12-22 | `cotizacionId` fijado por el navegador, segundo pedido distinto en espera, propuesta guardada con respuesta perdida, comentario en varias páginas y SUP-17 ampliado | Hallazgos de `interrogate` sobre el diff de la rebanada B | |
