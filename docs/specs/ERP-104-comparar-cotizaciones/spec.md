# Spec: Comparar cotizaciones de las compañías (ERP-104)

| | |
|---|---|
| **US** | ERP-104 · https://garridomateosys.atlassian.net/browse/ERP-104 |
| **Épica** | Multicotizador (ERP-238, feature `F-multicotizador-auto`, ver `docs/specs/INDEX.md`) |
| **CU origen** | CU-18 `docs/casos-de-uso/PAS/multicotizador/masivo/automotor/CU-18-AUT-Multicotizador_Comparar_Cotizaciones.md` |
| **Tipo** | Pantalla/UI |
| **Estado** | Aprobada por Yaco el 2026-12-12 (PR #80). Implementada en las rebanadas 1 a 7 (#84, #87, #89 a #93). |
| **Autor** | Yaco con IA |
| **Revisor** | Pendiente |
| **Fecha** | 2026-12-10 (reescrita sobre el código de ERP-330; versión inicial del 2026-12-06) |
| **Figma** | Archivo `dqM3vmFc3i8F3FyKIqiXvD`. Frames de «Comparar primas» aprobados por Yaco el 2026-12-09. IDs en 4.2. Algunos estados ya no coinciden con el diseño de un solo pedido (4.2 y PA-6). |

## TL;DR

- «Comparar primas» reemplaza a la pantalla provisoria de ERP-330 en la misma ruta `/cotizar/resultado`. Se retiran `resultado-cotizacion.tsx`, sus tests y los frames de la página «Temporales».
- Un solo pedido al hub con `cotizadorVehiculo.cotizar(vehiculo)` y la respuesta completa. No hay consulta por compañía. El filtro por compañía queda como mejora futura.
- La respuesta plana se agrupa por `proveedorId` en una tarjeta por compañía. «Cargando» es de toda la pantalla. «Reintentar» es global y crea otra cotización real en cada compañía.
- El estado reusa `resultado` y suma `seleccion` y `consultadaEn`. Cambiar ramo, cliente o vehículo los borra.
- Solo front, nivel 2. No toca `supabase/functions/**` ni agrega dependencias.
- Riesgo principal. Los frames «Parcial» y «Reintentando» y el «Reintentar» por tarjeta no coinciden con un pedido único (PA-6). CA-3 se aparta del criterio de Jira y del CU (PA-7).
- Respondidos el 2026-12-10: SUP-11 a SUP-17 y PA-6 a PA-9. Hecho el 2026-12-13: el criterio de ERP-104 en Jira se actualizó (PA-7) y el CU-18 se corrige en el PR #94 (PA-5, PA-7).

## 1. Contexto y objetivo

ERP-330 dejó el cliente real del hub y una pantalla provisoria que lista los planes sin dejar elegir. Falta el paso del CU-18 donde el PAS compara las compañías, marca las cotizaciones que le sirven y avanza a armar la propuesta. La spec referencia el CU-18 y no lo repite.

**Objetivo:** que el PAS, con cliente y vehículo cargados, vea una tarjeta por compañía con su resultado, marque una o más cotizaciones listas, vea cuál queda destacada y avance a armar la propuesta.

## 2. Alcance

**Dentro:**
- Pantalla «Comparar primas» en `/cotizar/resultado`, mobile y escritorio, con los estados de CU-18 RN_4.
- Función pura que agrupa `PlanCotizado[]` por compañía y traduce cada grupo a un estado de tarjeta. También traduce las fallas de la consulta entera.
- Selección de planes, «Opción destacada» y «Alternativa».
- «Reintentar» global.
- Estado de sesión: `seleccion` y `consultadaEn`, que se descartan junto con `resultado`.
- Vigencia de las cotizaciones al volver desde la propuesta.
- Pantalla provisoria de propuesta en `/cotizar/propuesta`, que muestra la selección hasta que exista ERP-95.
- «Volver» abre «Cargá el vehículo» con los datos cargados (CU-18 RN_12, CU-17 `4b`), confirmado en PA-8.
- Retirar la pantalla provisoria de ERP-330. Se borran `components/cotizar/resultado-cotizacion.tsx`, su test y lo que solo ella usa en `lib/cotizar/resultado.ts`: `vistaDeResultado`, `formatearFecha` y `formatearVigencia`, con sus tests. Los frames de «Comparar primas» no muestran vigencia por plan (medido en `212:3256` y `212:3391` con `get_metadata`).
- Pedir a Yaco que borre los frames de la página `204:2266` «Temporales (reemplaza ERP-104)», salvo «Calculando…» del formulario (ERP-330 plan D-7). El agente no los borra.

**Fuera de alcance:**
- Consulta o filtro por compañía en el hub. Es una mejora futura. Hoy cada consulta registra una cotización real en Mercantil (`APIS/MercantilAndina/WIRE-REAL.md:104`), así que consultar por compañía multiplicaría esas cotizaciones. No se toca `supabase/functions/**`.
- Código de estado en el canónico para distinguir «No cotiza» sin depender del texto (PA-2). Va en una Tarea aparte.
- Tabla de equivalencias de coberturas (PA-3). Va en una Tarea aparte.
- ACL de otras compañías (Zurich ERP-308, Sancor, Allianz).
- Armar propuesta y PDF (CU-13, ERP-95), comisión y descuento (CU-19, CU-20), habilitación por broker (CU-49).
- Guardar y retomar «En curso» (CU-12, ERP-93). El caso `R` del CU queda sin implementar.
- Persistir cotizaciones y registrar cada consulta a nivel técnico (CU-18 SUP_10).
- Hogar, Consorcio y Comercio (CU-17b, ERP-102). Bloqueo por póliza vigente (ERP-306).
- Auditoría. Consultar y marcar no se audita (CU-18 RN_13).
- Corregir el CU-18 (dos `RN_12`, caso `4a.3` repetido). Va en un PR aparte de solo documentos (PA-5).

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Ruta | `front/src/app/(app)/cotizar/resultado/page.tsx` | modificada: monta `CompararPrimas` en lugar de `ResultadoCotizacion` |
| Pantalla | `front/src/components/cotizar/comparar-primas.tsx` | nueva: vista pura y contenedor con la consulta |
| Tarjeta | `front/src/components/cotizar/tarjeta-compania.tsx` | nueva: vista pura de una compañía |
| Comparación | `front/src/lib/cotizar/comparacion.ts` | nueva: tarjetas, traducción, claves de plan, destacada, vigencia, qué hacer al entrar |
| Estado | `front/src/lib/cotizar/estado.ts` | modificado: `seleccion`, `consultadaEn`, `alternarPlan`, `en` en `guardarResultado` |
| Propuesta provisoria | `front/src/app/(app)/cotizar/propuesta/page.tsx`, `front/src/components/cotizar/propuesta-provisoria.tsx` | nuevas |
| Carga del vehículo | `front/src/components/cotizar/cargar-vehiculo.tsx` | modificado: con un vehículo en el estado arranca en el formulario con esos datos (PA-8) |
| Provisoria de ERP-330 | `front/src/components/cotizar/resultado-cotizacion.tsx` y su test, partes de `front/src/lib/cotizar/resultado.ts` y `resultado.test.ts` | se borran |
| E2E | `front/e2e/cotizar-vehiculo.spec.ts` | modificado: título de la pantalla y destino de «Volver» |

Se conservan sin cambios `hub.ts`, `hub.http.ts`, `cotizador.ts`, `cotizador.remoto.ts`, `cotizador.acciones.ts`, `consulta.ts`, `solicitud-hub.ts` e `index.ts`. De `resultado.ts` quedan `COMPANIAS_CONSULTADAS`, `nombreCompania` y `formatearPrima`. `formulario-vehiculo.tsx` ya navega a `/cotizar/resultado` (línea 187) y no cambia. El SDK de Supabase no se importa en ningún archivo nuevo.

## 4. Diseño

### Lo que ya existe y se reusa (medido)

- `CotizadorVehiculo.cotizar(vehiculo): Promise<ResultadoHub>` en `lib/cotizar/cotizador.ts:7-10`. Su comentario lo nombra punto de reemplazo para ERP-104. Se expone como `cotizadorVehiculo` en `lib/cotizar/index.ts:18` y sale por una Server Action (`cotizador.acciones.ts`). El token del PAS y la URL del hub no pasan por el navegador.
- `ResultadoHub` en `hub.ts:37-42`: `ok` con `planes`, `timeout`, `sin_conexion` o `error_hub` con `status`. `PlanCotizado` en `hub.ts:23-33` no tiene `id`.
- Un pedido consulta a todas las compañías registradas. El hub registra hoy solo Mercantil Andina (`aclsAutomotorPorDefecto`, `supabase/functions/cotizar/handler.ts:139-141`). El front lo refleja en `COMPANIAS_CONSULTADAS` (`resultado.ts:36`).
- Tiempos. El hub corta cada compañía a los 25 s (`TIEMPO_ESPERA_MERCANTIL_MS`, `handler.ts:21`, pasado al orquestador en `handler.ts:144`) y devuelve ese plan con `error` «sin respuesta del proveedor» (`orquestador.ts:32`). El cliente del front corta el pedido entero a los 30 s (`TIEMPO_ESPERA_HUB_MS`, `hub.http.ts:5`) y devuelve `timeout`. Reemplazan al SUP-3 anterior.
- `consultarCotizacion` (`consulta.ts:13-24`) impide dos consultas a la vez para el mismo objeto vehículo, aunque el componente se monte dos veces.
- `EstadoCotizacion.resultado?` y las acciones `guardarResultado` y `quitarResultado` (`estado.ts:32`, `42-43`). `guardarResultado` ignora la respuesta si el vehículo cambió (`para`, `estado.ts:68-69`). Cambiar ramo, cliente o vehículo descarta el resultado (`estado.ts:56-67`).

### Modelo de la comparación

`lib/cotizar/comparacion.ts` es puro. La pantalla no decide estados. Los lee de acá.

```ts
type EstadoTarjeta = "listo" | "no_disponible" | "sin_respuesta" | "no_cotiza";

interface PlanComparable {
  clave: string;        // SUP-12
  cobertura: string;    // texto del plan tal cual (PA-3)
  prima: number;
  moneda: "ARS" | "USD";
}

interface TarjetaCompania {
  proveedorId: string;
  nombre: string;       // nombreCompania(proveedorId)
  estado: EstadoTarjeta;
  planes: PlanComparable[]; // vacío salvo en "listo"
  motivo?: string;          // solo en "no_cotiza"
}

type VistaComparacion =
  | { tipo: "cargando"; companias: string[] }  // COMPANIAS_CONSULTADAS
  | { tipo: "comparacion"; tarjetas: TarjetaCompania[]; ningunaCotiza: boolean };
```

- `vistaDeComparacion(resultado?: ResultadoHub): VistaComparacion`. Sin resultado es `cargando`. Con resultado arma las tarjetas según las dos tablas de abajo. `ningunaCotiza` es verdadero cuando ninguna tarjeta quedó «Listo».
- `planesElegidos(resultado, seleccion)` devuelve los planes marcados con su compañía, en el orden de la respuesta.
- `destacada(resultado, seleccion)` devuelve la clave del plan de menor `prima` entre los marcados. Con empate gana el primero en el orden de la respuesta.
- `vigente(consultadaEn, ahora)` es verdadero mientras `ahora - consultadaEn < VIGENCIA_COTIZACION_MS` (30 minutos, SUP-2).
- `alEntrar(estado, ahora)` devuelve `"consultar"`, `"mostrar"` o `"caducado"`. Así el efecto del contenedor queda trivial y la decisión se prueba sin navegador.

### Traducción de los planes de una compañía

Se aplica a cada grupo de planes con el mismo `proveedorId`, cuando el hub respondió `ok`.

| Planes del grupo | Estado de la tarjeta |
|---|---|
| Al menos uno con `error` ausente, `estimado: false` y `prima > 0` | `listo`, un plan por cada elemento que cumple |
| Ninguno cumple y alguno trae `error` «sin respuesta del proveedor» | `sin_respuesta` |
| Ninguno cumple y alguno trae `error` «ramo no soportado por el proveedor», «vehículo no encontrado», «falta el código postal», «falta la localidad» o «localidad no encontrada» | `no_cotiza`, con ese texto como motivo (SUP-5, PA-9) |
| Ninguno cumple y alguno trae `error` «proveedor no disponible», «No disponible» o «aborted» | `no_disponible` |
| Cualquier otro `error`, `estimado: true` sin error (stub) o `prima` 0 sin error | `no_disponible` (SUP-6) |

Los textos son los que devuelven hoy el orquestador (`orquestador.ts:32-33`), el ACL de Mercantil (`prov_mercantil_andina.ts:16-24`) y los stubs (`prov_zurich.ts:31`, `45`). Los tres últimos errores de la fila de `no_cotiza` los devuelve Mercantil y el PAS los corrige con «Volver», no reintentando (PA-9).

### Traducción de la consulta entera

| `ResultadoHub` | Tarjetas |
|---|---|
| `ok` con planes | una por cada `proveedorId` de la respuesta, en el orden en que aparece por primera vez (SUP-7) |
| `ok` con lista vacía | una por cada compañía de `COMPANIAS_CONSULTADAS`, en `no_disponible` |
| `timeout` | una por cada compañía de `COMPANIAS_CONSULTADAS`, en `sin_respuesta` (SUP-13) |
| `sin_conexion` o `error_hub` | una por cada compañía de `COMPANIAS_CONSULTADAS`, en `no_disponible` (PA-4) |

En los cuatro casos de falla ninguna tarjeta queda «Listo», así que la pantalla muestra «Ninguna cotiza».

### 4.1 Flujo

1. «Calcular cotización» valida, guarda el vehículo y navega a `/cotizar/resultado`. Ya funciona así (`formulario-vehiculo.tsx:186-187`).
2. La pantalla verifica cliente y vehículo. Sin cliente vuelve a «Datos del asegurado» y sin vehículo a «Cargá el vehículo», como hoy (`resultado-cotizacion.tsx:268-272`).
3. `alEntrar` decide. Sin resultado se consulta. Con una falla de la consulta entera (`timeout`, `sin_conexion`, `error_hub`) también se consulta, sin importar la hora (SUP-18). Con resultado vigente se muestra tal cual, con la selección. Con resultado vencido se quita, se muestra el aviso de precios caducados y se consulta.
4. Una consulta es un solo `consultarCotizacion(vehiculo, cotizadorVehiculo)`. Mientras dura, todas las tarjetas de `COMPANIAS_CONSULTADAS` están en «Cargando» y la pantalla responde a «Volver». La respuesta se guarda con `guardarResultado`, con `para: vehiculo` y `en: Date.now()`.
5. El PAS marca planes de tarjetas «Listo» (RN-5).
6. Entre los marcados, el de menor precio queda como «Opción destacada» y los demás como «Alternativa» (RN-8).
7. «Armar propuesta» conserva la selección en el estado y navega a `/cotizar/propuesta`.
8. «Volver» abre `/cotizar/vehiculo` con el formulario completo con el vehículo del estado (PA-8). El resultado y la selección quedan en el estado hasta que el PAS toque «Calcular cotización», que los descarta y consulta de nuevo (SUP-15).

Alternativas:
- **Reintentar.** Lo ofrecen las tarjetas «No disponible» y «Sin respuesta». Despacha `quitarResultado`, que borra resultado, selección y `consultadaEn`. Todas las tarjetas vuelven a «Cargando» y sale una sola consulta nueva a todas las compañías. Esa consulta registra otra cotización real en cada compañía (RN-15). Las tarjetas «Listo» de otras compañías también se pierden. Cómo se presenta en los frames es PA-6.
- **No cotiza.** La tarjeta muestra el motivo y no ofrece reintentar (CU-18 `3c`).
- **Ninguna cotiza.** Ninguna tarjeta quedó «Listo». La pantalla muestra el aviso y deshabilita «Armar propuesta». El PAS reintenta, corrige con «Volver» o sale (CU-18 `4a`).
- **Corregir el riesgo.** Cambiar cliente o vehículo descarta resultado, selección y `consultadaEn`. «Calcular cotización» vuelve a consultar (CU-18 `6a`, RN-10).
- **Vuelta desde la propuesta.** La propuesta provisoria tiene «Volver» a `/cotizar/resultado`. Con cotizaciones vigentes se muestran con la selección anterior y sin consultar. Vencidas, se avisa y se consulta (CU-18 caso `E`).

### 4.2 Pantallas y estados

| Pantalla / componente | Estados | Mobile | Escritorio |
|---|---|---|---|
| Comparar primas | cargando · con selección · fallas («No disponible», «Sin respuesta» y «No cotiza», con o sin tarjetas «Listo») · ninguna cotiza · precios caducados | tarjetas apiladas, «Armar propuesta» fijo abajo | tarjetas en grilla de dos columnas, «Armar propuesta» al pie |
| Tarjeta de compañía | Cargando · Listo · No disponible · Sin respuesta · No cotiza | | |
| Propuesta provisoria | con selección | resumen de los planes elegidos | igual |

- Navegación de entrada: desde `/cotizar/vehiculo` («Calcular cotización») y desde `/cotizar/propuesta` («Volver»). De salida: `/cotizar/propuesta` («Armar propuesta») y `/cotizar/vehiculo` («Volver»).
- No hay formulario. «Armar propuesta» queda deshabilitado sin un plan marcado.
- Textos del CU: título «Comparar primas», estados «Cargando», «Listo», «No disponible», «Sin respuesta», «No cotiza», rótulos «Opción destacada» y «Alternativa», botones «Armar propuesta», «Reintentar» y «Volver».
- Referencia de diseño, aprobada por Yaco el 2026-12-09. Archivo `dqM3vmFc3i8F3FyKIqiXvD`, se abre con `?node-id=<id>`. Orden: wireframe mobile, wireframe escritorio, alta fidelidad mobile, alta fidelidad escritorio. Se implementa la alta fidelidad.

  | Pantalla | IDs | ¿Coincide con un pedido único? |
  |---|---|---|
  | Cargando | `210-3`, `212-3`, `212-2854`, `212-3860` | sí |
  | Parcial | `210-95`, `212-108`, `212-2974`, `212-3984` | no. Muestra tarjetas «Listo» junto a tarjetas «Cargando» (medido en `212:2974`). Con un pedido todas resuelven juntas (PA-6) |
  | Con selección | `210-202`, `212-228`, `212-3106`, `212-4120` | sí |
  | Fallas (No disponible, Sin respuesta, No cotiza) | `210-330`, `212-369`, `212-3256`, `212-4274` | en parte. Los estados sí. El «Reintentar» de cada tarjeta ahora consulta a todas y borra las tarjetas «Listo» (medido en `212:3256`, PA-6) |
  | Reintentando | `210-440`, `212-492`, `212-3391`, `212-4413` | no. Una tarjeta vuelve a «Cargando» y las demás conservan su resultado y la destacada (medido en `212:3391`). Con «Reintentar» global se ve igual que «Cargando» (PA-6) |
  | Ninguna cotiza | `210-549`, `212-614`, `212-3525`, `212-4551` | en parte. El texto «Reintentá desde cada tarjeta» supone reintento por tarjeta (PA-6) |
  | Precios caducados | `210-646`, `212-724`, `212-3650`, `212-4680` | sí. Todas las tarjetas en «Cargando» bajo el aviso (medido en `212:3650`) |
  | Próximo paso (provisoria) · Con selección | `210-740`, `212-831`, `212-3772`, `212-4806` | sí. Se usa para `/cotizar/propuesta` |

  Secciones: `210:2`, `212:2` (wireframes, página `17:2`), `212:2853`, `212:3859` (alta fidelidad, página `1:5`). Los frames muestran cinco compañías como ejemplo. Hoy la respuesta trae solo Mercantil Andina (SUP-7).
- Textos fijados por el frame (SUP-9):
  - Subtítulo «Marcá una o más cotizaciones. La de menor precio queda destacada y el resto, como alternativa.» y nota «Precio por mes: prima comercial + recargos + impuestos.»
  - Ninguna cotiza: «Ninguna compañía devolvió una cotización.» y «Reintentá desde cada tarjeta o corregí el vehículo con «Volver».» (PA-6).
  - Precios caducados: «Los precios caducaron. Estamos consultando de nuevo a las compañías.»
  - No cotiza, motivo por defecto: «El vehículo no se puede cotizar en esta compañía.»
  - Por estado: Cargando «Consultando a la compañía…», No disponible «La compañía devolvió un error.», Sin respuesta «No respondió a tiempo.»
  - Rótulos de estado: Cargando azul, Listo verde, No disponible rojo, Sin respuesta ámbar, No cotiza gris.
- Decisiones de diseño de los frames. Cada plan es una fila con casilla (SUP-4). En escritorio, grilla de dos columnas. En mobile, «Armar propuesta» en un pie fijo sobre la barra inferior. «‹ Volver» en el encabezado. La provisoria muestra solo las cotizaciones elegidas.
- Sin frame propio, la falla de la consulta entera (`timeout`, `sin_conexion`, `error_hub`). Se usa el frame «Ninguna cotiza» con las tarjetas de la tabla «Traducción de la consulta entera» (PA-4).
- Los frames de la página `204:2266` «Temporales (reemplaza ERP-104)» dejan de usarse, salvo «Cargá el vehículo, Calculando…» (`201:3`, `202:3`, `199:1948`, `200:2210`), que sigue vigente. Su borrado lo hace Yaco.

### 4.3 Estado de la cotización en curso

`EstadoCotizacion` suma dos campos opcionales. Son opcionales por la misma razón que `resultado`: ausente quiere decir que no hay. Así no cambian los objetos de estado de los tests existentes.

```ts
seleccion?: string[];   // claves de los planes marcados (SUP-12). Ausente = ninguno
consultadaEn?: number;  // ms desde epoch en que se guardó el resultado. Solo existe junto con resultado
```

| Acción | Efecto |
|---|---|
| `guardarResultado` | suma el campo `en: number`. Si `para` es el vehículo actual, guarda `resultado`, `consultadaEn = en` y borra `seleccion` |
| `quitarResultado` | borra `resultado`, `seleccion` y `consultadaEn` («Reintentar» y precios caducados) |
| `alternarPlan` (nueva, `{ clave }`) | agrega o quita la clave. Ignora una clave que no es de un plan «Listo» del resultado actual |
| `elegirRamo`, `elegirCliente`, `quitarCliente`, `cargarVehiculo`, `quitarVehiculo`, `descartar` | borran `resultado`, `seleccion` y `consultadaEn` (RN-10). Se logra ampliando `sinResultado` (`estado.ts:49-51`) |

El momento se toma al guardar la respuesta, no al enviar el pedido. La diferencia es como mucho de 30 s (`hub.http.ts:5`). El reductor sigue puro. La hora la pasa el componente. No hace falta otro identificador de consulta. Una respuesta tardía ya se ignora por `para`. El estado no se escribe en base ni en almacenamiento persistente, como en ERP-87 a ERP-330.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | Se consulta a todas las compañías registradas en el hub para Automotor, con un solo pedido. La pantalla muestra las compañías de la respuesta (SUP-7). | CU-18 RN_1, decisión de Yaco (2026-12-10) |
| RN-2 | La consulta no bloquea la pantalla. El hub consulta a las compañías en paralelo (`orquestador.ts:1-3`). La respuesta llega entera, así que una compañía lenta demora a todas hasta el corte del hub, 25 s hoy. | CU-18 RN_2, adaptada al pedido único |
| RN-3 | Una comparación parcial es válida. El PAS avanza con las compañías que cotizaron. | CU-18 RN_3 |
| RN-4 | Cada tarjeta muestra uno de cinco estados: «Cargando», «Listo», «No disponible», «Sin respuesta» o «No cotiza». «Cargando» es de todas las tarjetas a la vez. | CU-18 RN_4 |
| RN-5 | Solo se marca un plan de una tarjeta «Listo», con precio. | CU-18 RN_5 |
| RN-6 | El precio es mensual e incluye prima comercial, recargos e impuestos (SUP-11). | CU-18 RN_6 |
| RN-7 | Hay que marcar al menos un plan para armar la propuesta. Se pueden marcar varios. | CU-18 RN_7 |
| RN-8 | Entre los marcados, el de menor precio es «Opción destacada». Los demás son «Alternativa». | CU-18 RN_8 |
| RN-9 | Una cotización es una oferta ajena que caduca. No es una póliza ni obliga a emitirla. | CU-18 RN_9 |
| RN-10 | Cambiar el cliente o los datos del vehículo invalida las cotizaciones y la selección. | CU-18 RN_10 |
| RN-11 | «Volver» desde la comparación abre el formulario del vehículo con los datos cargados (PA-8). | CU-18 RN_12 |
| RN-12 | Las coberturas se muestran con un nombre común. Hasta tener la tabla, se muestra el texto del plan (PA-3). | CU-18 RN_15 |
| RN-13 | Consultar y marcar no se audita. | CU-18 RN_13 |
| RN-14 | Un plan con `estimado: true` nunca es marcable. | ADR-012 |
| RN-15 | «Reintentar» repite la consulta entera. Cada consulta registra otra cotización real en cada compañía que la soporta. | Decisión de Yaco (2026-12-10), `APIS/MercantilAndina/WIRE-REAL.md:104` |
| RN-16 | No hay dos consultas a la vez para el mismo vehículo, aunque la pantalla se monte dos veces o el PAS toque dos veces. | ERP-330 D-2, `consulta.ts:9-12` |

El CU numeraba dos reglas como `RN_12`; la segunda pasó a `RN_15` y la spec la llama RN-12. CU-18 `3a.4`, `3b.4` y `4a.3` decían «vuelve a consultar solo a esa compañía»; ya dicen que consulta a todas, como RN-15 (PA-7). Corregido en el PR de documentos de PA-5.

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Sin cliente o sin vehículo al entrar | Vuelve a «Datos del asegurado» o a «Cargá el vehículo». No consulta. |
| La consulta entera falla (`timeout`, `sin_conexion`, `error_hub`) | Tarjetas de `COMPANIAS_CONSULTADAS` según la tabla de 4, «Ninguna cotiza», «Armar propuesta» deshabilitado, «Reintentar» disponible. |
| El hub responde una lista vacía | Igual que una falla. Tarjetas en «No disponible» y «Ninguna cotiza». |
| Una compañía responde varios planes | Una tarjeta, una fila marcable por plan (SUP-4). |
| Una compañía responde planes válidos y planes con `error` | «Listo» con los válidos. Los que traen `error` no se muestran. |
| Una respuesta llega después de que el PAS cambió el vehículo o el cliente | Se ignora por `para` (`estado.ts:68-69`). |
| Doble montaje o doble toque en «Reintentar» | Una sola consulta (RN-16). Mientras carga no hay botón «Reintentar». |
| «Reintentar» con planes marcados en otras compañías | La selección y las tarjetas «Listo» se borran (RN-15, PA-6). Hoy no ocurre, porque la respuesta trae una sola compañía. |
| El PAS desmarca todo | «Armar propuesta» se deshabilita. |
| Precio 0 o ausente sin `error` | «No disponible», no marcable (RN-5). |
| Planes en monedas distintas | La destacada compara `prima` sin convertir. Hoy no ocurre, porque Mercantil fija `ARS` en `prov_mercantil_andina.ts:395` (SUP-16). |
| Recarga de la página | El estado se pierde y la pantalla vuelve a `/cotizar` (`estado.ts:79-83`). |
| Usuario sin sesión o sin rol PAS | Lo resuelve `page.tsx` con `verifySession`, como hoy (`resultado/page.tsx:10-13`). La Server Action también lo valida (`cotizador.acciones.ts:26-27`). |
| Vencen los precios con la pantalla abierta | No se reconsulta solo. El aviso aparece al volver a entrar (CU-18 `E.2.1`). |
| El PAS toca «Armar propuesta» con precios vencidos | Navega igual. La vigencia se controla al volver (CU-18 caso `E`). |
| `/cotizar/propuesta` sin selección | Vuelve a `/cotizar/resultado`. |

## 7. Criterios de aceptación verificables

CA-1 a CA-8 salen de los criterios de Jira en el mismo orden, adaptados al pedido único. CA-3 se aparta del texto de Jira (PA-7). CA-9 a CA-14 salen del CU y de ERP-330.

- [x] CA-1: Con cliente y vehículo cargados y sin resultado vigente, al entrar a «Comparar primas» sale una sola llamada a `cotizadorVehiculo.cotizar`. Mientras dura, las tarjetas de `COMPANIAS_CONSULTADAS` están en «Cargando» y «Volver» responde.
- [x] CA-2: Hay una tarjeta por cada `proveedorId` de la respuesta. Cada una muestra «Listo» con cobertura y precio mensual, «No disponible», «Sin respuesta» o «No cotiza», según la tabla de 4.
- [x] CA-3: Si una compañía falla o no responde, la comparación queda parcial y el PAS puede marcar las demás. «Reintentar» hace una sola consulta nueva a todas las compañías, vuelve todas las tarjetas a «Cargando» y borra la selección.
- [x] CA-4: Una compañía que rechaza el riesgo muestra «No cotiza» con el motivo, o el motivo por defecto, y no ofrece «Reintentar».
- [x] CA-5: Solo se pueden marcar planes de tarjetas «Listo» y nunca uno con `estimado: true`. Sin planes marcados, «Armar propuesta» está deshabilitado.
- [x] CA-6: Entre los marcados, el de menor precio muestra «Opción destacada» y los demás «Alternativa». Con empate gana el primero de la respuesta.
- [x] CA-7: Si ninguna compañía cotiza, incluidas las fallas de la consulta entera y la lista vacía, la pantalla muestra el aviso de «Ninguna cotiza» y «Armar propuesta» está deshabilitado.
- [x] CA-8: «Armar propuesta» conserva la selección y navega a `/cotizar/propuesta`, que muestra los planes elegidos. (por tests unitarios: el botón llama a la navegación y la propuesta muestra los elegidos; sin E2E de la navegación real)
- [x] CA-9: Cambiar ramo, cliente o vehículo borra resultado, selección y `consultadaEn`. «Calcular cotización» vuelve a consultar.
- [x] CA-10: Al volver desde la propuesta antes de 30 minutos, la pantalla muestra las cotizaciones y la selección sin llamar a `cotizar`. Si lo guardado es una falla de la consulta entera, consulta de nuevo aunque no hayan pasado 30 minutos (SUP-18). Después de 30 minutos avisa que los precios caducaron y consulta de nuevo. (por tests unitarios de `alEntrar` y del contenedor; sin E2E)
- [x] CA-11: «Volver» abre «Cargá el vehículo» en el formulario, con los datos del vehículo cargado (confirmado en PA-8).
- [x] CA-12: Una respuesta para un vehículo que ya no es el actual no cambia el resultado ni la selección.
- [ ] CA-13: Consultar y marcar no escribe nada en base, almacenamiento del navegador ni auditoría. (sin prueba explícita: ningún código de esta historia escribe en base ni almacenamiento, pero falta un test o una revisión de QA que lo demuestre)
- [x] CA-14: Montar la pantalla dos veces o tocar «Reintentar» dos veces produce una sola llamada a `cotizar`.

> «Retomar una cotización En curso vuelve a consultar», último criterio de vigencia en Jira, depende de CU-12 y queda fuera hasta ERP-93 (SUP-8).

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Una consulta por compañía con `ComparadorCotizaciones.consultar(compania)` y filtro en el hub | Toca `supabase/functions/**` (nivel 3, contrato público) y multiplica las cotizaciones reales en Mercantil. Decisión de Yaco del 2026-12-10. Queda como mejora futura. |
| Ruta nueva `/cotizar/comparar` | `formulario-vehiculo.tsx:187`, la página con `verifySession` y el E2E ya usan `/cotizar/resultado`. Reusarla evita tocar el formulario y sus tests. La URL no es un texto que el PAS lea. |
| Estado `cotizaciones: Record<string, TarjetaCompania>` con `iniciarConsulta`, `resultadoCompania` y `reintentarCompania` | Duplica lo que ya guarda `resultado`. Las tarjetas se derivan de la respuesta con una función pura. |
| Identificador de consulta propio | `guardarResultado` ya descarta respuestas tardías por `para`. |
| Timeout de 6 s por compañía en el front (SUP-3 anterior) | El hub corta cada compañía a los 25 s y el cliente corta el pedido a los 30 s. Un tercer tope cortaría a Mercantil, que tarda 11 a 15 s (`hub.http.ts:3-4`). |
| Agrupar `resultado`, `seleccion` y `consultadaEn` en un solo objeto | Hace imposible una selección sin resultado, pero cambia el tipo de `resultado` y los tests de ERP-330. Yaco pidió reusar `resultado`. `sinResultado` mantiene el invariante. |
| Streaming (SSE o NDJSON) desde `POST /cotizar` | Cambia el contrato público del hub y el runtime. |
| Persistir las cotizaciones en base | Es CU-12 (diferido) y obliga a una migración. |
| Una tarjeta marcable por compañía con un solo plan | Oculta los planes que Mercantil devuelve (ADR-015). |
| Conservar la pantalla de ERP-330 junto a la nueva | Dos pantallas para la misma respuesta. ERP-330 D-7 ya la declara descartable. |

## 9. Supuestos

- [x] SUP-1: El front no reintenta solo. Solo reintenta el PAS, con «Reintentar» y sin tope. Cada reintento es una consulta entera. (CU-18 SUP_2, SUP_3) → *confirmado por: Yaco, 2026-12-09. Adaptado al pedido único el 2026-12-10.*
- [x] SUP-2: Las cotizaciones vencen a los 30 minutos de la consulta, igual para todas las compañías, con la constante `VIGENCIA_COTIZACION_MS` del front. `vigenciaHasta` del hub es la vigencia del plan, no la de la oferta. (CU-18 SUP_6) → *confirmado por: Yaco, 2026-12-09*
- SUP-3: Eliminado el 2026-12-10. El timeout lo manejan el hub (25 s por compañía) y el cliente del hub (30 s el pedido). Ver 4, «Lo que ya existe».
- [x] SUP-4: El PAS elige planes, no solo compañías. Cada plan es una fila marcable dentro de la tarjeta. La «Opción destacada» es el plan de menor precio entre los marcados. (CU-18 SUP_4, ADR-015) → *confirmado por: Yaco, 2026-12-09*
- [x] SUP-5: «No cotiza» se muestra cuando el `error` es «ramo no soportado por el proveedor» o «vehículo no encontrado», con ese texto como motivo, y no ofrece reintentar. (CU-18 SUP_5) → *confirmado por: Yaco, 2026-12-09*
- [x] SUP-6: Un plan con `estimado: true` sin `error` se muestra como «No disponible» y no es marcable. (CU-18 SUP_1, ADR-012) → *confirmado por: Yaco, 2026-12-09*
- [x] SUP-7: La pantalla muestra las compañías que vienen en la respuesta del hub. Hoy es solo Mercantil Andina. Mientras carga, y cuando falla la consulta entera, muestra las de `COMPANIAS_CONSULTADAS`, que hoy es la misma lista. (CU-18 SUP_12) → *confirmado por: Yaco, 2026-12-09. Reformulado el 2026-12-10 porque ya no existe `companias()`.*
- [x] SUP-8: Retomar una cotización «En curso» queda fuera hasta CU-12. Hoy una cotización no sobrevive a recargar la página. → *confirmado por: Yaco, 2026-12-09*
- [x] SUP-9: Los textos nuevos de la pantalla los fija el frame de Figma y están copiados en 4.2. → *confirmado por: Yaco, 2026-12-09*
- [x] SUP-10: La comisión y el descuento no se muestran en esta pantalla. (CU-18 SUP_9) → *confirmado por: Yaco, 2026-12-09*
- [x] SUP-11: La `prima` del hub es el precio mensual con impuestos que pide RN-6. Inferido. El ACL pide `periodo: 1` y `cuotas: 1` (`prov_mercantil_andina.ts:380-381`), usa `desglose.total.premio`, que es el total del plan con IVA y sellados y coincide con `costo` (`APIS/MercantilAndina/WIRE-REAL.md:94`, `100`), y arma `vigenciaHasta` a un mes (`prov_mercantil_andina.ts:403-411`). Que `periodo: 1` sea un mes no está documentado. → *confirmado por: Yaco, 2026-12-10*
- [x] SUP-12: Un plan se identifica con la clave `<proveedorId>:<posición en resultado.planes>`. `PlanCotizado` no tiene `id` (`hub.ts:23-33`) y dos planes pueden tener el mismo texto de cobertura. La clave es estable porque la selección se borra cada vez que cambia el resultado. Alternativa descartada: `proveedorId` más cobertura, que choca con textos repetidos o vacíos (`prov_mercantil_andina.ts:396`). → *confirmado por: Yaco, 2026-12-10*
- [x] SUP-13: Un `timeout` de la consulta entera pone las tarjetas en «Sin respuesta». `sin_conexion` y `error_hub` las ponen en «No disponible», como dice PA-4 para la falla de red. → *confirmado por: Yaco, 2026-12-10*
- [x] SUP-14: «Armar propuesta» navega a una pantalla provisoria nueva en `/cotizar/propuesta`, que usa los frames «Próximo paso (provisoria) · Con selección» y tiene «Volver» a la comparación. ERP-330 borró `/cotizar/proximo-paso`. El nombre de la ruta es para que ERP-95 la reemplace sin cambiar el enlace. Alternativa: sin pantalla provisoria y «Armar propuesta» deshabilitado hasta ERP-95, pero así no se puede probar CA-8 ni CA-10. → *confirmado por: Yaco, 2026-12-10*
- [x] SUP-15: Volver al formulario y tocar «Calcular cotización» sin cambiar nada consulta de nuevo y crea otra cotización real. `cargarVehiculo` descarta el resultado aunque el vehículo sea igual, y un test existente lo exige (`estado.test.ts:170`). Alternativa: comparar el vehículo campo por campo y conservar el resultado, que cambia ese test. → *confirmado por: Yaco, 2026-12-10*
- [x] SUP-16: Todas las primas son en pesos. La destacada compara números sin convertir moneda. Si un ACL futuro devuelve USD, se revisa. → *confirmado por: Yaco, 2026-12-10*
- [x] SUP-17: Mientras carga, la pantalla no muestra el aviso «Puede tardar hasta 30 segundos» de la provisoria de ERP-330, porque los frames de «Comparar primas» no lo tienen. Solo cada tarjeta dice «Consultando a la compañía…». → *confirmado por: Yaco, 2026-12-10*
- [x] SUP-18: Una falla de la consulta entera (`timeout`, `sin_conexion`, `error_hub`) no se guarda como cotización vigente: `alEntrar` devuelve `consultar` aunque no hayan pasado 30 minutos. Una respuesta `ok` en la que ninguna compañía cotiza sí cuenta como respuesta del hub y se muestra, con «Reintentar» a mano, para no encadenar consultas que crean cotizaciones reales (RN-15). Corrige la rebanada 1 de ERP-104 (PR #84), que mostraba la falla durante 30 minutos. → *confirmado por: Yaco, 2026-12-12*

## 10. Preguntas abiertas

- [x] PA-1: ¿Cómo se conecta al hub? → *Yaco, 2026-12-09: lo resuelve ERP-330. Cerrada el 2026-12-10: la spec usa `cotizadorVehiculo`, ya mergeado (PR #77 y #78).*
- [x] PA-2: ¿Se agrega un código de estado al canónico para distinguir «No cotiza» sin depender del texto (ADR-008, ERP-241 PA-6)? → *Sí, en una Tarea aparte, no en esta US (Yaco, 2026-12-09).*
- [x] PA-3: ¿Qué cuenta como «cobertura con nombre común»? Mercantil devuelve planes como «M BASICA» o «A». → *Se muestra el texto del plan y la tabla de equivalencias queda como Tarea (Yaco, 2026-12-09).*
- [x] PA-4: ¿Se dibuja un estado de error de red total? → *No se dibuja. Es «No disponible» (Yaco, 2026-12-09). Con el pedido único se aplica a todas las tarjetas de `COMPANIAS_CONSULTADAS` y la pantalla muestra «Ninguna cotiza». El `timeout` va por SUP-13.*
- [x] PA-5: El CU-18 numera dos reglas como `RN_12` y repite el caso `4a.3`. ¿Se corrige en un PR aparte? → *Sí, PR aparte de solo documentos (Yaco, 2026-12-09).*
- [x] PA-6: ¿Cómo se ajustan los frames al pedido único? Dejan de coincidir «Parcial» (`210-95`, `212-108`, `212-2974`, `212-3984`), que mezcla tarjetas listas con tarjetas cargando, y «Reintentando» (`210-440`, `212-492`, `212-3391`, `212-4413`), que reintenta una sola tarjeta. El «Reintentar» por tarjeta de «Fallas» y «Ninguna cotiza» ahora consulta a todas y borra las tarjetas «Listo». El texto «Reintentá desde cada tarjeta» supone lo contrario. Propuesta: conservar el botón en cada tarjeta y que dispare la consulta global, sin redibujar nada. «Parcial» y «Reintentando» quedan fuera de la referencia de implementación y se marcan en Figma como no vigentes. Hoy la diferencia no se ve, porque la respuesta trae una sola compañía. Alternativas: un solo botón «Reintentar» a nivel pantalla, con frames y texto nuevos; o mostrar «Reintentar» solo en «Ninguna cotiza», para no borrar tarjetas «Listo». → *Yaco, 2026-12-10: se acepta la propuesta.*
- [x] PA-7: CA-3 y RN-15 cambian el criterio de Jira y CU-18 `3a.4`, `3b.4` y `4a.3`: «Reintentar» consulta a todas las compañías, no solo a esa. ¿Se confirma el cambio de alcance? Propuesta: sí. Actualizar el criterio de ERP-104 en Jira con tu confirmación, y sumar la corrección del CU al PR de PA-5. → *Yaco, 2026-12-10: se acepta la propuesta.*
- [x] PA-8: ¿A dónde lleva «Volver»? En la provisoria, Yaco decidió llevar a «Datos del asegurado», conservar el cliente y descartar vehículo y resultado (ERP-330 bitácora, `resultado-cotizacion.tsx:257-258`, `289-293`). CU-18 RN_12 y CU-17 `4b` piden abrir el formulario del vehículo con los datos cargados. Propuesta: seguir el CU. `cargar-vehiculo.tsx` arranca en la etapa del formulario cuando hay vehículo en el estado (hoy siempre arranca en la patente vacía, líneas 65-71). El E2E `cotizar-vehiculo.spec.ts:273-289` cambia. Alternativa: mantener el destino de ERP-330 y retirar CA-11 y RN-11. → *Yaco, 2026-12-10: se acepta la propuesta.*
- [x] PA-9: Mercantil también devuelve «falta el código postal», «falta la localidad» y «localidad no encontrada» (`prov_mercantil_andina.ts:18-21`). Con la tabla de SUP-5 caen en «No disponible» y ofrecen «Reintentar», que da el mismo error y vuelve a consultar. Propuesta: tratarlos como «No cotiza» con su texto como motivo, porque el PAS los corrige con «Volver» y no reintentando. Alternativa: dejarlos en «No disponible», como dice hoy la tabla. → *Yaco, 2026-12-10: se acepta la propuesta.*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-06 | Versión inicial (borrador) | | |
| 2026-12-10 | Reescrita sobre `cotizadorVehiculo` de ERP-330: pedido único, «Reintentar» global, reemplazo de `/cotizar/resultado`, estado con `seleccion` y `consultadaEn`. Se elimina SUP-3. Se cierra PA-1. Nuevos SUP-11 a SUP-17 y PA-6 a PA-9. | ERP-330 conectó el hub y Yaco decidió no consultar por compañía | |
| 2026-12-12 | `alEntrar` consulta de nuevo ante una falla de la consulta entera. Se suma SUP-18 y se ajustan 4.1 paso 3 y CA-10. | Revisión del PR #84: la falla quedaba como resultado vigente 30 minutos. Se cambió un test existente (`comparacion.test.ts`, «con resultado de una falla vigente, también lo muestra»). | Corrección de #84 |
| 2026-12-12 | Aprobada por Yaco | Revisión de la spec | #80 |
| 2026-12-13 | Estado Aprobada e Implementada, criterios verificados marcados, referencias al CU-18 corregido (PR #94) | Cierre tras las rebanadas 1 a 7 | #95 |
