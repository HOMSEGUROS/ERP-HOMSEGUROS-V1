# Spec: Buscador de vehículo conectado al catálogo de Mercantil (ERP-333)

| | |
|---|---|
| **US** | ERP-333 (Tarea) · https://garridomateosys.atlassian.net/browse/ERP-333 |
| **Épica** | Multicotizador (ERP-238, feature `F-multicotizador-auto`). Relacionada con ERP-330 (formulario conectado al hub) |
| **CU origen** | CU-17 `docs/casos-de-uso/PAS/multicotizador/masivo/automotor/CU-17-AUT-Multicotizador_Cargar_Riesgo.md` |
| **Tipo** | Pantalla/UI e Integración |
| **Estado** | Borrador |
| **Autor** | Yaco con IA |
| **Revisor** | Pendiente |
| **Fecha** | 2026-12-12 |
| **Figma** | Archivo `dqM3vmFc3i8F3FyKIqiXvD`. Frames vecinos: «Cargá el vehículo», AF mobile `174:1683` y AF escritorio `175:2028`. **Los frames del buscador todavía no existen** (ver 4.2): se dibujan después de esta spec y Yaco los aprueba |

## TL;DR

- El PAS deja de escribir marca y modelo. Elige año, escribe unas letras y selecciona la **versión exacta** de una lista del catálogo de Mercantil (InfoAuto). Si el texto no la encuentra, baja por marca, modelo y versión.
- Decisiones de Yaco (2026-12-12, comentario en ERP-333): función de Supabase aparte `vehiculos`; contrato neutro con código `infoauto` para todas las aseguradoras; texto con año y cascada de respaldo; suma asegurada de solo lectura con el valor de `/valores`; spec y plan en un mismo PR.
- El front no llama a Mercantil: Server Action, luego la función `vehiculos`. La función valida al PAS igual que `cotizar` (ERP-300).
- El hub ya acepta `vehiculo.infoauto` y salta su propia búsqueda de texto. No cambia su ruta. Sí hay que mover a `_shared/` el login de Mercantil y el autenticador.
- **Cambia el CU-17** (pasos 3 y 4, RN_7) y los CA-3, CA-4, CA-7 y CA-10 de ERP-101: la suma asegurada ya no la escribe el PAS y el formulario ahora llama a una función al cargar el riesgo (PA-3).
- Riesgo: nivel 3 en `supabase/functions/**` (con aprobación de otra persona), nivel 2 en el front.
- Abiertas: marca y modelo obligatorios en el hub (PA-1), qué pasa con «0 km» (PA-2), cambios en CU-17 y ERP-101 (PA-3), licencia de InfoAuto para otras aseguradoras (PA-5). La spec no puede pasar a Aprobada con estas sin resolver.

## 1. Contexto y objetivo

Hoy el PAS escribe marca y modelo a mano y el hub los junta en un texto libre para buscar en Mercantil. Medido contra apidev el 2026-12-10 y 11 (análisis `docs/integraciones/mercantil-andina-automotor-byclaude.md`, PR #81 todavía sin mergear): solo el 35 % de 192 búsquedas devolvió algún vehículo; apidev rechaza con 400 los textos de más de 30 caracteres; las tildes y los guiones dan 0 resultados; con más de un modelo posible el hub toma siempre la primera versión, y las versiones valen distinto (Ranger Raptor 2.0 contra 3.0, 17 % menos). La spec referencia CU-17 y no lo repite.

**Objetivo:** que el PAS elija en el formulario la versión exacta de un vehículo desde el catálogo de Mercantil, y que la cotización viaje con su código `infoauto` en lugar de texto libre.

## 2. Alcance

**Dentro:**
- Buscador de texto con año obligatorio y cascada marca, modelo y versión como respaldo.
- Función de Supabase `vehiculos` con la búsqueda, la cascada y el valor del vehículo, autenticada como `cotizar`.
- Contrato neutro en el front (`CatalogoVehiculos`) con el código `infoauto`.
- Mover a `supabase/functions/_shared/` el cliente de Mercantil (login, token en memoria, GET) y el autenticador del PAS.
- Suma asegurada de solo lectura con el valor del catálogo, informativa.
- Actualizar ADR-005, CU-17 y la spec de ERP-101 donde cambian (PA-3).

**Fuera de alcance:**
- Localidad por código postal (`/generales/v1/localidades/cp/{cp}`): el análisis la recomienda, pero es otra Tarea.
- Decodificación real de patente y corrección de año, modelo y vehículo contra la patente (ERP-328). *(ERP-334: la decodificación se retiró.)*
- Uso comercial, IVA, comisión y bonificación del productor.
- Que otra aseguradora acepte el código (Sancor, Zurich). La spec deja el contrato listo; cada ACL lo traduce en su propia Tarea (ver ERP-316).
- Motos y camiones (`tipo=MOTO` existe, no se prueba).
- Persistir lo elegido (CA-17 de ERP-101 sigue valiendo).

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Función de Supabase | `supabase/functions/vehiculos/` | nueva |
| Cliente de Mercantil compartido | `supabase/functions/_shared/mercantil.ts` | nuevo (se extrae del ACL) |
| Autenticador del PAS | `supabase/functions/_shared/auth.ts` | movido desde `cotizar/auth.ts` |
| ACL de Mercantil | `supabase/functions/cotizar/acl/mappers/prov_mercantil_andina.ts` | usa el cliente compartido, sin cambio de comportamiento |
| Handler del hub | `supabase/functions/cotizar/handler.ts` | `marca` y `modelo` opcionales si viene `infoauto` (PA-1) |
| ADR | `docs/ADRs/ADR-005.md` | agrega `vehiculos/` al layout y su contrato |
| Interfaz del catálogo | `front/src/lib/cotizar/catalogo.ts` (+ `.http.ts`, `.acciones.ts`, `normalizar.ts`) | nuevo |
| Vehículo y validaciones | `front/src/lib/cotizar/vehiculo.ts`, `vehiculo-entrada.ts`, `solicitud-hub.ts`, `hub.ts` | modificado: `infoauto`, suma opcional |
| Buscador | `front/src/components/cotizar/buscador-vehiculo.tsx` y la cascada | nuevo |
| Formulario | `front/src/components/cotizar/formulario-vehiculo.tsx`, `cargar-vehiculo.tsx` | modificado |
| E2E | `front/e2e/` | nuevo test |

## 4. Diseño

```
Navegador ──Server Action──▶ Next (servidor) ──GET + Bearer PAS──▶ vehiculos ──▶ Mercantil /vehiculos/v1
                                                                       │ (JWT, token en memoria, circuit breaker propio)
Navegador ──Server Action──▶ Next (servidor) ──POST + infoauto──▶ cotizar ──▶ ACL (usa infoauto, no busca)
```

### 4.1 Flujo

1. El PAS llega a la etapa 2 de «Cargá el vehículo». Si la patente decodificó, el año viene precargado y el texto del buscador trae «marca modelo» (SUP-3). Si no, ambos están vacíos. *(Reemplazado por ERP-334, 2026-12-18: no hay etapa 2 ni decodificación; el PAS llega al formulario de una sola pantalla y el año y el buscador arrancan vacíos)*
2. El PAS completa el **año** (regla de ERP-101: 4 números entre 1980 y el año siguiente al actual). Sin año válido el buscador no consulta y lo dice.
3. El PAS escribe en el buscador. El texto se normaliza (4.4). Con menos de 2 letras no se consulta. Tras 300 ms sin teclear se consulta `GET /vehiculos/buscar` y se descarta toda respuesta que no sea de la última consulta (CA-5).
4. La lista muestra el nombre de cada versión, hasta 20. El PAS elige una. Se guardan `infoauto` y `nombre`; el campo pasa a mostrar la elección con la opción de cambiarla.
5. Sin resultados, se ofrece «Buscar por marca y modelo»: marca (`/marcas`), modelo (`/modelos`) y versión (`/versiones`), cada paso habilitado por el anterior. Elegir la versión deja el mismo estado que el paso 4.
6. Al elegir la versión se pide el valor (`/valor`) sin bloquear nada. Se muestra de solo lectura en «Suma asegurada»: cargando, el valor, o «No disponible». Es informativo; Mercantil usa su propio valor al cotizar.
7. Cambiar el año con una versión elegida **limpia** la elección y el valor, porque el catálogo es por año (CA-11).
8. «Calcular cotización» exige una versión elegida. El resto sigue como en ERP-101/ERP-330. La solicitud al hub lleva `vehiculo.infoauto`.

### 4.2 Pantallas y estados

| Pantalla / componente | Estados | Mobile | Escritorio |
|---|---|---|---|
| Etapa 2, buscador de vehículo | vacío (sin año); listo para escribir; cargando; con resultados; sin resultados; error de búsqueda con «Reintentar»; versión elegida | columna única, lista a ancho completo | contenido de 560 px, lista bajo el campo |
| Cascada marca, modelo, versión | marca cargando; marca elegida; modelo cargando; sin modelos para ese año; versión cargando; error con «Reintentar» | pasos apilados | pasos apilados |
| Versión elegida | nombre y año de solo lectura; valor cargando; valor; valor no disponible | igual | igual |
| Errores de validación | «Elegí un vehículo de la lista»; año inválido (ya existe) | igual | igual |

- Navegación: no cambia. Entra desde patente y sale a `/cotizar/resultado`.
- Validaciones (campo → regla → mensaje):

| Campo | Regla | Mensaje |
|---|---|---|
| Año | igual que ERP-101 | el de ERP-101 |
| Vehículo | debe haber una versión elegida | «Elegí un vehículo de la lista» (texto a confirmar en Figma) |
| Suma asegurada | ya no se escribe ni se valida | sin mensaje |

- Referencia de diseño: **faltan** los frames del buscador y sus estados (wireframe y alta fidelidad, mobile y escritorio). Se dibujan con el sistema de diseño y los frames vecinos y Yaco los aprueba antes de implementar. Hasta entonces los IDs no se enlazan.

### 4.3 Modelo de datos

No hay tablas ni migraciones. El estado vive en la sesión del formulario (ERP-101 CA-17).

| Entidad | Campos | Notas |
|---|---|---|
| `VersionVehiculo` | `infoauto` (entero), `nombre` | clave neutra para todas las aseguradoras |
| `VehiculoCotizacion` | + `infoauto`; `sumaAsegurada` pasa a opcional | `marca` y `modelo` según PA-1 |

### 4.4 Contratos

Función `vehiculos`. Solo `GET`. Mismo envelope de error que ADR-005 (`{ "error": { "code" } }`, sin detalles internos).

```
GET /vehiculos/buscar?q=&anio=            200 { resultados: [{ infoauto, nombre }], total }
GET /vehiculos/marcas                     200 { marcas: [{ codigo, nombre }] }
GET /vehiculos/modelos?marca=&anio=       200 { modelos: [string] }
GET /vehiculos/versiones?marca=&anio=&modelo=   200 { versiones: [{ infoauto, nombre }] }
GET /vehiculos/valor?infoauto=&anio=      200 { valor: number | null }
Errores:  400 SOLICITUD_INVALIDA · 401 NO_AUTENTICADO · 403 SIN_PERMISO · 405 METODO_NO_PERMITIDO
          502 PROVEEDOR_NO_DISPONIBLE · 503 AUTENTICACION_NO_DISPONIBLE · 504 TIEMPO_AGOTADO
```

- **Normalización del texto** (la función es la autoridad; el front aplica la misma para no mandar de más): pasar a mayúsculas o minúsculas indistinto, quitar tildes y diéresis, cambiar guiones y puntos por espacio, colapsar espacios, recortar bordes, cortar en 30 caracteres. Mínimo 2 letras. Mercantil no distingue mayúsculas (medido).
- **Autenticación:** el mismo `AutenticadorSupabase` de `cotizar` (rol `pas` activo), ahora en `_shared/`. Sin Bearer válido, 401 antes de tocar Mercantil.
- **Mercantil:** `GET /vehiculos/v1/?q=&anio=&limit=20&tipo=AUTO`; catálogo `/marcas`, `/marcas/{marca}/{año}`, `/marcas/{marca}/{año}/{modelo}`; valor por `/vehiculos/v1/infoauto/{infoauto}` (da el `id`) y `/vehiculos/v1/{id}/valores`, filtrado por año. Se filtra el separador `"---------------"` de `/marcas`.
- **Resiliencia:** circuit breaker propio (`getOrCreateCB`, clave distinta de `cotizar`), token JWT en memoria por instancia, un reintento ante 504 del login. Timeouts propuestos: 5 s de búsqueda y catálogo, 15 s de valor (SUP-2). Las marcas se guardan en memoria de la instancia, 1 hora (SUP-5).
- **Límites:** no se conoce el límite de llamadas de la suscripción de Mercantil (en 582 búsquedas no hubo 429).
- **Front:** `CatalogoVehiculos` expone `buscar`, `marcas`, `modelos`, `versiones` y `valor`. No lanza: devuelve `ok`, `timeout`, `sin_conexion` o `error` (igual que `HubCotizaciones`). El punto de entrada es `front/src/lib/cotizar/index.ts`; ningún componente importa el SDK de Supabase. Las Server Actions revalidan año y texto (la entrada del navegador no es confiable) y reenvían el token del PAS.
- **Hub:** la solicitud lleva `vehiculo.infoauto`, y el ACL de Mercantil ya lo usa sin buscar (`prov_mercantil_andina.ts`, línea 213). `marca` y `modelo` siguen siendo texto obligatorio en el handler (línea 88), por eso PA-1.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | Elegir un vehículo exige un año válido: el catálogo y la búsqueda de Mercantil son por año | Análisis API Mercantil, sección 3.3 (medido) |
| RN-2 | El PAS elige la versión exacta. El sistema no toma la primera por su cuenta | ERP-333 |
| RN-3 | El código `infoauto` identifica al vehículo para todas las aseguradoras; cada ACL lo convierte a su formato | Decisión de Yaco, 2026-12-12 |
| RN-4 | La suma asegurada no la escribe el PAS: Mercantil usa su propio valor y descarta el enviado. Se muestra el valor del catálogo como referencia | Análisis API Mercantil, secciones 3.3 y 5 (medido) |
| RN-5 | Al cambiar el año se descarta la versión elegida | Este diseño (el catálogo es por año) |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Año vacío o inválido | El buscador no consulta e indica que falta el año |
| Texto de menos de 2 letras | No consulta |
| Texto de más de 30 caracteres, con tildes, guiones o puntos | Se normaliza y se corta antes de consultar; nunca llega un 400 de Mercantil al PAS |
| Sin resultados | Ofrece la cascada; no es un error |
| Mercantil lento o caído, circuito abierto | Mensaje y «Reintentar»; lo escrito se conserva. Sin versión elegida no se puede cotizar |
| Respuesta de una consulta vieja llega tarde | Se descarta |
| El valor no carga o tarda | «No disponible» o «Cargando»; no bloquea «Calcular cotización» |
| Año cambiado con versión elegida | Se limpia la elección y el valor |
| Doble toque en «Calcular cotización» | Igual que ERP-101 (una sola navegación) |
| PAS sin sesión, sin rol o inactivo | 401 o 403 de la función; el front lo trata como error de la consulta |
| Texto con caracteres raros o muy largo desde fuera de la pantalla | 400 `SOLICITUD_INVALIDA` de la función |

## 7. Criterios de aceptación verificables

- [ ] CA-1: Con año 2007 y el texto «palio 1.4», el buscador lista versiones por nombre; elegir una guarda su `infoauto`.
- [ ] CA-2: «Citroën C3» y «Mercedes-Benz» se normalizan (sin tilde ni guion) y devuelven resultados.
- [ ] CA-3: Un texto de más de 30 caracteres se corta a 30 antes de consultar y no produce un error al PAS.
- [ ] CA-4: Con menos de 2 letras no se consulta.
- [ ] CA-5: Tras 300 ms sin teclear se hace una sola consulta; solo la última consulta muestra resultados.
- [ ] CA-6: Sin año válido no se consulta y se indica que falta el año.
- [ ] CA-7: Sin resultados se ofrece la cascada marca, modelo, versión; elegir la versión deja el mismo estado que elegirla desde la lista.
- [ ] CA-8: Si la función falla, hay tiempo agotado o el circuito está abierto, se muestra el mensaje con «Reintentar» y se conserva lo escrito.
- [ ] CA-9: Elegida la versión, nombre y año se ven de solo lectura y el valor aparece al cargar; si falla muestra «No disponible» y se puede calcular.
- [ ] CA-10: Sin versión elegida, «Calcular cotización» marca el campo, no avanza y no consulta a ninguna compañía.
- [ ] CA-11: Cambiar el año con una versión elegida limpia la elección y el valor.
- [ ] CA-12: La solicitud al hub lleva `vehiculo.infoauto` y el ACL de Mercantil no busca por texto (test Deno con la API de Mercantil simulada).
- [ ] CA-13: La función `vehiculos` responde 401 sin token, 403 sin rol `pas` activo, 400 con `q` de más de 30 o `anio` faltante, y 405 para métodos distintos de `GET`.
- [ ] CA-14: Tras mover el cliente de Mercantil y el autenticador a `_shared/`, todos los tests de `cotizar` pasan sin modificarse.
- [ ] CA-15: Ningún componente ni módulo del front fuera de `front/src/lib/` importa un cliente de Supabase ni llama a Mercantil.
- [ ] CA-16: E2E: escribir «palio 1.4», elegir año y versión y cotizar devuelve planes reales contra el hub local y contra apidev.
- [ ] CA-17: E2E: un vehículo de nombre largo y uno con tilde (Citroën) se encuentran y se cotizan.
- [ ] CA-18: A 390, 768, 1024 y 1440 px la pantalla no scrollea en horizontal.

> Cada criterio se valida al final. Los que dependen de Mercantil real (CA-16, CA-17) necesitan la autorización expresa de Yaco para tocar apidev.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Ruta nueva dentro del hub `cotizar` | Comparte circuit breaker con cotizaciones de 10 a 16 s; el buscador es de un origen y responde en 0,4 a 2 s. Decidido por Yaco |
| Llamar a Mercantil desde el navegador o desde un Route Handler de Next | Expone credenciales y rompe la regla de integraciones aisladas |
| Contrato solo de Mercantil | Obliga a rehacerlo al sumar otra aseguradora. Decidido por Yaco |
| Solo texto, o solo cascada | Solo texto deja sin salida al vehículo que no encuentra; solo cascada son tres pasos por cotización |
| Quitar la suma asegurada del formulario | El PAS perdería la referencia del valor. Decidido por Yaco |
| Arreglar la búsqueda dentro del ACL (normalizar y cortar el texto) | Mejora el 35 %, pero sigue tomando la primera versión sin avisar |

## 9. Supuestos

- [ ] SUP-1: La «ñ» y otros caracteres sin descomposición simple se tratan como su letra base. No se midió cómo responde Mercantil → *confirmado por: ___*
- [ ] SUP-2: Los timeouts de 5 s (búsqueda y catálogo) y 15 s (valor) alcanzan. Medido: catálogo y valores de 0,4 a 3 s con picos de 9,8 y 13 s; `/infoauto/{x}` tardó 7,6 y 13 s → *confirmado por: ___*
- [ ] SUP-3: Con una patente decodificada se precargan año y texto del buscador, y el PAS igual elige la versión. El decodificador actual es de ejemplo y devuelve siempre el mismo vehículo → *confirmado por: ___* *(Reemplazado por ERP-334, 2026-12-18: la decodificación se retiró; la patente no precarga nada)*
- [ ] SUP-4: Pedir el valor aparte, sin bloquear, es aceptable aunque tarde, porque es solo informativo → *confirmado por: ___*
- [ ] SUP-5: Guardar las marcas 1 hora en memoria de la instancia, igual que el token → *confirmado por: ___*
- [ ] SUP-6: Las Server Actions de Next se ejecutan una por vez desde un mismo navegador, así que escribir rápido encola consultas. Inferido, no verificado en esta versión de Next (no hay `node_modules` en el worktree). La mitigación del diseño es descartar respuestas viejas; se verifica en la rebanada del front → *confirmado por: ___*

## 10. Preguntas abiertas

- [ ] PA-1: **`marca` y `modelo` en el hub.** El handler los exige como texto aunque llegue `infoauto`, y el buscador devuelve un solo nombre. Recomiendo volverlos opcionales cuando viene `infoauto` (cambio chico del handler, contrato nivel 3, el ACL ya no los lee). Alternativa: mandar el nombre completo como `marca` y un modelo vacío, que ensucia el contrato → *decide: Yaco*
- [ ] PA-2: **«0 km».** La API de Mercantil no tiene ese campo (el análisis lo marca sin efecto). La decisión del 2026-12-12 habla de suma asegurada y 0 km. Propuesta: el interruptor queda como está (CU-17 lo pide) y no se envía, hasta saber si otra aseguradora lo usa. Alternativa: quitarlo → *decide: Yaco*
- [ ] PA-3: **Cambios en CU-17 y ERP-101.** CU-17 pasos 3 y 4, 6a.1, RN_3, RN_4 y RN_7 (la suma ≥ $100.000 la escribe el PAS) y los CA-3, CA-4, CA-7, CA-9, CA-12 de ERP-101 cambian. El CA-10 de ERP-101 dice que al cargar el riesgo no se llama a ninguna función de Supabase; ahora el buscador sí llama a `vehiculos` (no a las compañías para cotizar). Se actualizan en el PR de implementación y en Jira (criterios de la historia ERP-101) solo con tu confirmación → *decide: Yaco*
- [ ] PA-4: **Server Action o ruta.** Las Server Actions encolan (SUP-6). Si en el E2E real escribir se siente lento, alternativa: un Route Handler del front que solo reenvíe a `vehiculos` con el token. No llama a Mercantil, pero es una segunda forma de salir del front → *decide: Yaco, con la medición de la rebanada del front*
- [ ] PA-5: **Licencia de InfoAuto.** ¿Se puede reutilizar el catálogo de Mercantil para cotizar en otras aseguradoras? Pregunta para Mercantil y para negocio. No bloquea Mercantil, sí la generalización → *respuesta: ___*
- [ ] PA-6: **Sancor.** ¿Acepta el `infoauto` de Mercantil como `vehicleCode`? Necesita token de Sancor → *respuesta: ___*
- [ ] PA-7: **Límite de llamadas** de la suscripción de Mercantil. Hoy se consulta en cada pausa al escribir → *respuesta: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-12 | Versión inicial | Decisiones de Yaco en ERP-333 | |
| 2026-12-18 | ERP-334: se anotan el paso 1 de 4.1, SUP-3 y el alcance. La patente ya no precarga año ni texto del buscador, y los frames con «Cambiar patente» se borraron de Figma | Se retira la decodificación (decisión de Yaco) | |
