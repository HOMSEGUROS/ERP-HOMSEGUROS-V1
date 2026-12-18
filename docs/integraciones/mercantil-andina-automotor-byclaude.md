# API de Mercantil Andina para Automotor: qué ofrece, qué probamos y cómo conectarla bien

| | |
|---|---|
| **Autor** | Claude, a pedido de Yaco |
| **Fecha de las pruebas** | 2026-12-10 y 2026-12-11 |
| **Entorno probado** | Solo desarrollo: `https://apidev.mercantilandina.com.ar`. No se probó producción |
| **Estado** | Análisis. No es una spec ni cambia criterios de ningún ticket |
| **Relacionado** | ERP-330 (conectar el formulario del vehículo con `POST /cotizar`), ERP-241, ERP-327, `docs/integracion-proveedores-api.md` |

## TL;DR

- La conexión funciona de punta a punta. Cotizar un auto devuelve de 7 a 11 planes con prima, y el precio cambia con el vehículo, la localidad, el GNC, el rastreador, la bonificación y el IVA.
- **Lo que más falla hoy es elegir el vehículo.** El hub busca por texto libre y apidev rechaza los textos de más de 30 caracteres. En 192 búsquedas, solo el 35 % devolvió algún vehículo. La API ofrece un catálogo por marca, año y modelo que evita el problema.
- **La suma asegurada del formulario no sirve.** Mercantil usa su propio valor del vehículo (Infoauto) y descarta el que le mandamos. Hay un endpoint que da ese valor.
- **«Comercial» no funciona.** `uso` distinto de 1 devuelve 409 con esta cuenta, aun con una pickup o una utilitaria.
- **La localidad pesa mucho en el precio** (el plan A en CABA cuesta 2,1 veces el de Tandil). Hay que mandar el `id` de la localidad, no solo el código postal.
- **Todos los errores de cotización hoy se muestran como «proveedor no disponible».** La API devuelve códigos y mensajes que permiten distinguir qué pasó y qué decirle al PAS.
- Los tiempos son largos: una cotización tarda de 10 a 16 s (máximo medido 21 s).
- Preguntas abiertas para Mercantil al final.

## 1. Cómo se midió y qué límites tiene

- Se leyó el portal de desarrollador (Azure API Management) con una cuenta de prueba, solo lectura. No hubo suscripciones ni cambios en el portal.
- Se bajaron las especificaciones OpenAPI de las 13 APIs del producto Auto (12 distintas: la de `api-suscribe-auto-v2` no se pudo obtener, el portal mostró la de productores).
- Se llamó a apidev con el usuario de prueba del productor 83645, directo y a través del hub local. Las credenciales salen de un archivo fuera del repo y no se guardan en ningún documento.
- En Mercantil el número de productor son **5 dígitos** (`productor.id`) y el usuario de API es **`M` más esos dígitos** (`MXXXXX`). Ese número **no** se reutiliza en otras compañías: cada una asigna el suyo (en Sancor son 6 dígitos). Ver [`integracion-proveedores-api.md`](../integracion-proveedores-api.md#código-de-productor-por-compañía).
- Volumen: 192 búsquedas de vehículos más unas 400 de recorte, decenas de consultas de solo lectura (localidades, catálogo, valores, productores) y varias decenas de cotizaciones de prueba. No se llevó la cuenta exacta de cuántas hizo cada prueba. La cuenta tiene 82 cotizaciones guardadas en apidev, todas de prueba y algunas de pruebas anteriores. Cada cotización exitosa se registra.
- **Qué NO prueba este documento:** que las tarifas de apidev sean las de producción, qué significan `periodo` y `cuotas` más allá de 1, ni qué códigos de `uso` y `rastreo` existen. Lo medido vale para el productor 83645 y para este momento.

En cada afirmación se indica si es **medido** (se vio en una respuesta), **documentado** (lo dice la especificación) o **inferido** (se deduce, no se confirmó).

## 2. Mapa de la API

El portal agrupa seis productos: Agro, Auto, Cartera, Novedades, Ramas Varias y Siniestros. El producto Auto incluye 13 APIs.

| API | Base | Para qué | ¿La usamos? |
|---|---|---|---|
| api-login v2 | `/credenciales/v2` | Token JWT | Sí |
| api-generales v1 | `/generales/v1` | Localidades, sucursales, actividades | Sí (solo `GET /localidades?q=`) |
| api-vehiculos v1 | `/vehiculos/v1` | Búsqueda, catálogo de marcas y modelos, valores | Sí (solo la búsqueda de texto) |
| api-cotiza-auto v2 | `/cotizaciones/v2` | Cotizar auto, moto y camión; consultar y actualizar | Sí (solo `POST /auto`) |
| api-productores v1 | `/productores/v1` | Productores y esquemas de comisión | No |
| api-suscribe-auto v2 | (sin definición) | Probablemente la emisión | No |
| api-clientes v1 | `/clientes/v1` | Alta y consulta de clientes | No |
| api-solicitudes v1 | `/solicitudes/v1` | Solicitudes y adjuntos | No |
| api-polizas v1 | `/polizas/v1` | Pólizas, cuotas, documentos | No |
| api-cartera, novedades, descargas, siniestros | varias | Operaciones, novedades, documentos, siniestros | No |

Autenticación: toda llamada lleva `Ocp-Apim-Subscription-Key`, y todas menos el login llevan `Authorization: Bearer <JWT>`. La misma clave sirvió para login, generales, vehículos y cotizaciones (**medido**).

## 3. Flujo recomendado para cotizar un auto

```
1. Login                  POST /credenciales/v2/              (una vez por hora)
2. Localidad              GET  /generales/v1/localidades/cp/{cp}   -> el PAS elige una
3. Marca                  GET  /vehiculos/v1/marcas
4. Modelo                 GET  /vehiculos/v1/marcas/{marca}/{año}
5. Versión                GET  /vehiculos/v1/marcas/{marca}/{año}/{modelo}  -> infoauto + codigo
6. Valor (informativo)    GET  /vehiculos/v1/infoauto/{infoauto} -> id,  luego GET /vehiculos/v1/{id}/valores
7. Cotizar                POST /cotizaciones/v2/auto
8. (Después) Consultar    GET  /cotizaciones/v2/{id}
```

### 3.1 Login (medido)

- `POST /credenciales/v2/` con `application/x-www-form-urlencoded`: `client_id`, `username`, `password`, `grant_type=password`.
- Respuesta 200 en unos 2 s: `access_token`, `expires_in: 3600`, `refresh_token`, `refresh_expires_in: 43200`, `token_type: Bearer`.
- Credenciales malas: 400 `{"error":"invalid_grant"}`. Sin `Authorization`: 401 `{"errores":[{"id":"SEG001","texto":"Credenciales no válidas"}]}`. Token inválido: 401 `{"statusCode":401,"message":"No disponible - TokenInvalido"}`. Sin clave de suscripción: 401 `{"statusCode":401,"message":"Access denied due to missing subscription key..."}`.
- El login devolvió 504 en algunas ocasiones. Conviene reintentarlo.

### 3.2 Localidad (medido)

Hay dos formas y devuelven formas distintas:

| Endpoint | Respuesta | Notas |
|---|---|---|
| `GET /generales/v1/localidades?q=tandil` | `{"datos":[{inder, codigoPostal, nombre, nombreProvincia, ...}], "cantidad":2}` | Busca por texto. Con tildes devuelve 0 resultados: `Tandíl`, `Córdoba` y `Ñandú` dan `cantidad: 0`. `San Martín` también. Latencia de 0,5 a 9,8 s |
| `GET /generales/v1/localidades/cp/{cp}` | Lista `[{nombre, id, codigo_postal, provincia}]` (los números vienen como texto) | El CP 7000 devuelve 19 localidades, el 1425 devuelve 10, el 4400 devuelve 21 |

- El `inder` de la primera y el `id` de la segunda son el mismo código (Tandil es 20512 en ambas, y CABA Palermo es 1425 en ambas).
- **El mismo código postal puede abarcar localidades distintas y de precio distinto.** Hay que dejar elegir al PAS entre las del CP y mandar `localidad.id` junto con `codigo_postal`.
- Si se manda solo `codigo_postal`, Mercantil toma la primera localidad del CP. Con 7000 tomó «CANTERA LA FEDERACION» y no Tandil. Aquí el precio coincidió, pero no hay garantía.

### 3.3 Vehículo

**Catálogo (recomendado, medido):**

- `GET /vehiculos/v1/marcas` devuelve 99 elementos `{desc, codigo}`. Los 10 primeros son las marcas más usadas; sigue un elemento separador (`"---------------"`) que hay que filtrar y luego el resto por orden alfabético.
- `GET /vehiculos/v1/marcas/{marca}/{año}` devuelve los modelos como lista de textos (por ejemplo, Ford 2023 devuelve 11, entre ellos `RANGER` y `RANGER RAPTOR`).
- `GET /vehiculos/v1/marcas/{marca}/{año}/{modelo}` devuelve las versiones `{codigo, desc}`. La Raptor 2023 trae dos: `180723 RANGER RAPTOR 2.0 TDI BIT DC 4X4 AT L/19` y `180781 RANGER RAPTOR 3.0 T DC 4X4 AUT L/23`. El Clio Mio 2012 trae tres.
- En esta lista el `codigo` es el **infoauto** del vehículo: la Raptor 3.0 se cotizó con 180781 y Mercantil la reconoció (**medido**). Ese es el código que va en `vehiculo.infoauto` al cotizar.
- Marca inexistente: 400 `{"errores":[{"id":"ERR0066","texto":"El codigo de marca no es válido."}]}`.

**Búsqueda de texto (lo que usa el hub hoy):**

- `GET /vehiculos/v1/?q=<texto>&anio=<año>&tipo=AUTO`. Respuesta `{"datos":[{codigo, nombre, propulsion, infoauto}], "cantidad", "total"}`.
- `q` no distingue mayúsculas, pero **sin tildes**: `CITROËN C3` devuelve 0 y `CITROEN C3` devuelve 7.
- **Límite de 30 caracteres**: con 30 pasa y con 31 devuelve 400 `ERR0014 «demasiados caracteres»`. No hay casos de 31 o más que anden (73 de 73 dan 400). No está documentado.
- La búsqueda exige que coincidan todos los términos: `Chevrolet Onix` devuelve 7 versiones y `Chevrolet Onix 1.2 LT` devuelve 0.
- Paginación: `limit` (por defecto 20) y `offset`. La respuesta trae `total`. Los resultados nunca pasan de 20 si no se pide más.
- `anio` es obligatorio. Sin `anio` la API responde 404 `{"statusCode":404,"message":"Resource not found"}`, que no dice qué falta. Con `anio=2030` devuelve 400 `ERR0065`, y con `anio=1960` devuelve una lista vacía.
- `tipo=MOTO` funciona (`HONDA CG 2015` devuelve 12). Sin `tipo` devuelve autos.
- Éxito medido con texto libre: 35 % de 192 casos (muestra cargada con nombres largos). Con «marca + primera palabra del modelo» sube a unos 83 %. Los nombres con tilde, guion o punto (`Citroën`, `Mercedes-Benz`, `Kia Rio`, `Honda CR-V`, `Toyota RAV4`, `Ford EcoSport`) fallan aun cortos.

**Valor del vehículo (medido):**

- `GET /vehiculos/v1/{id}/valores` devuelve `{descripcion, desde, hasta, datos:[{anio, valor}], cantidad}`. Para el Palio 1.4 FIRE ELX da $7.524.000 en 2007 y $7.467.000 en 2006. Es el mismo valor que Mercantil usa al cotizar.
- El `{id}` **no es el infoauto**. Con el infoauto directo devuelve 400 (`EMI2923 «El vehículo no existe.»` o `EMI2926 «El código de origen del vehículo está en cero.»`).
- Para pasar de infoauto a `id`: `GET /vehiculos/v1/infoauto/{infoauto}` devuelve `[{nombre, propulsion, infoauto, estado, id}]`. Puede devolver **varios registros con el mismo infoauto y distinto `id`** (la Raptor 3.0 devolvió varios). Se probó con el primero y respondió bien. Esa llamada tardó 7,6 s y 13 s en dos mediciones, más lenta que el resto.
- El `codigo` de la búsqueda de texto sí es un `id` válido para `/valores` (**medido** con 356511).

### 3.4 Cotizar (medido)

`POST /cotizaciones/v2/auto` con JSON. Cuerpo mínimo que anduvo:

```json
{
  "localidad": { "id": 20512, "codigo_postal": 7000 },
  "vehiculo": { "infoauto": 170502, "anio": 2007, "uso": 1, "gnc": false, "rastreo": 0 },
  "comision": 10, "bonificacion": 10,
  "periodo": 1, "cuotas": 1,
  "pago": { "tipo_pago": "C" },
  "ajuste_suma": 0, "iva": 5, "desglose": true,
  "productor": { "id": 83645 }
}
```

La respuesta es 201 con `id` (número de cotización), `localidad`, `vehiculo` (con `valor`), `suma_asegurada`, `fecha_cotizacion`, `resultado[]` y otros campos. Cada plan trae `producto`, `codigo_producto`, `texto`, `titulo`, `descripcion`, `cantidad_cuotas`, `error` (si falló) y `desglose.total.premio`.

- Los planes llegan **desordenados**. El front tiene que ordenarlos (por ejemplo, por cobertura o por prima).
- `desglose.total.cuota` viene en `null`. La prima es `desglose.total.premio`. El plan B de la Raptor 3.0 vale 118.915,69.
- `GET /cotizaciones/v2/{id}` devuelve la cotización guardada sin recalcular (3 a 4 s). `GET /cotizaciones/v2/` lista las del usuario (9 s, con `total`, `offset` y `limit`).
- Planes observados: `A` (responsabilidad civil limitada), `B` (RC + incendio, robo y accidente total), `B0` (RC + robo/hurto total), `B1` (RC + incendio total y robo/hurto total), `B3` (RC + incendio total y parcial), `M BASICA`, `M PLUS`, y `D2 0020`, `D2 0030`, `D2 0040`, `D2 0050` (todo riesgo con franquicia del 2, 3, 4 y 5 %). Los D2 aparecieron solo con vehículos caros (Raptor, Hilux); el Clio, el Palio y la Fiorino recibieron 7 planes.
- La respuesta no trae vigencia. El hub hoy calcula «fecha de cotización más un mes». Esas fechas no son de Mercantil.
- Dos formas de error distintas conviven (ver sección 7).

## 4. Qué funciona bien

- **Determinismo.** Tres cotizaciones idénticas dieron exactamente los mismos importes.
- **El precio responde al vehículo.** Medido en Tandil, uso particular, CP 7000:

| Vehículo | Valor que usa Mercantil | Plan A | Plan B | M PLUS |
|---|---|---|---|---|
| Clio Mio 1.2 5p 2012 | $11.628.000 | $34.441 | $54.248 | $68.139 |
| Palio 1.4 FIRE ELX 2007 | $7.524.000 | $34.441 | $49.252 | $59.922 |
| Fiorino Furgón 1.4 2015 | $14.022.000 | $40.519 | $60.508 | $73.481 |
| Hilux 2.4 DX 2020 | $36.822.000 | $40.519 | $80.203 | $104.590 |
| Ranger Raptor 2.0 2023 | $68.400.000 | $40.519 | $98.295 | $134.080 |
| Ranger Raptor 3.0 2023 | $91.200.000 | $40.519 | $118.916 | $166.630 |

El plan A parece depender de la clase del vehículo (auto contra utilitaria o pickup) y no del valor. Es **inferido**.

- **El catálogo y los valores** responden rápido (0,4 a 2 s).
- **Los errores de validación** son claros: indican el campo y el motivo (sección 7).
- **Los esquemas del productor** se pueden consultar: `GET /productores/v1/{productor}/esquemas/auto` devuelve las combinaciones válidas de comisión y bonificación (por ejemplo, UOP 02 con comisión 10 y bonificación 0, 10, 15, 20 o 25).

## 5. Qué influye en el precio (medido, Palio 2007, Tandil)

| Variable | Cambio | Efecto |
|---|---|---|
| Localidad | CABA Palermo (1425) | Plan A $73.629 (2,1 veces Tandil) |
| | Córdoba (5000) | A $55.203 (1,6 veces) |
| | Ushuaia (9410) | A $32.995 (0,96 veces) |
| | Salta (4400) | A $27.814 (0,81 veces) |
| Bonificación | 0 | A $38.268 (más caro) |
| | 20 | A $30.614 (más barato). Cada punto equivale al 1 % de descuento |
| IVA | 1 | A $37.489 (más caro que con 5) |
| | 3 | A $36.658 |
| GNC | `true` | B +10 %, A sin cambios |
| Rastreador | 1 o 2 | B −3,6 %, A sin cambios. El 1 y el 2 dan lo mismo |
| Año | 2006 (mismo infoauto) | B +0,4 % |
| Forma de pago | `D` en lugar de `C` | Sin cambios |

No tienen efecto en el precio, aunque la especificación los describe: `ajuste_suma` (10 vuelve como 0), `vehiculo.valor` (se descarta y Mercantil usa el suyo), y omitir `periodo` y `cuotas` (vuelven como 1 y 1).

## 6. Qué no funciona o engaña

| # | Problema | Evidencia |
|---|---|---|
| 1 | Los textos de búsqueda de más de 30 caracteres dan 400 | Medido, sin excepciones |
| 2 | Las tildes, los guiones y los puntos devuelven 0 resultados | Medido (`Citroën`, `Mercedes-Benz`, `Kia Rio`) |
| 3 | `vehiculo.valor` y `ajuste_suma` se ignoran | Medido |
| 4 | `uso` distinto de 1 devuelve 409 («No se encontró una configuración para los parámetros indicados»), aun con Fiorino e Hilux | Medido con 2, 3, 4, 5 y 9. Solo para el productor 83645 |
| 5 | `periodo` distinto de 1 o `cuotas` distinto de 1 devuelve 400 («El período o cuota no se encuentra habilitado para el productor») | Medido con `periodo=3` y `cuotas=6`. La especificación dice «por defecto 4» en el request y 1 en la respuesta |
| 6 | Comisión y bonificación fuera del esquema devuelven 400 (`MCA008`) | Medido con 7 y 5 |
| 7 | **Un mismo código `MCA204` significa cosas distintas** | Medido: «Error en Productores» (transitorio, pasó 4 veces en un minuto y luego se normalizó), «No se encontró una configuración…» (permanente), «El período o cuota no se encuentra habilitado…» (permanente), «El valor 99 del atributo categoria_iva es inválido» y «Error en llamado Vehiculos» |
| 8 | El año fuera del rango del vehículo devuelve 409 `MCA003 «No existen vehiculos vinculados con ese código de infoauto.»` | Medido con Palio 2000 |
| 9 | No hay campo de 0 km, de suma asegurada ni de vigencia en el request ni en la respuesta | Revisado en la especificación y en las respuestas |
| 10 | Los planes llegan sin orden y `desglose.total.cuota` viene en `null` | Medido |
| 11 | La moto usa `aniofab` en lugar de `anio` y requiere `canal` | Documentado. `POST /moto` con `anio` devolvió `ERR0018 «Año no válido»`. No se cotizó una moto completa |
| 12 | `POST /camion` devolvió 404 con cuerpo vacío | Medido. Puede no estar habilitado |
| 13 | La especificación y la respuesta real no coinciden del todo | La respuesta real trae `suma_asegurada`, `fecha_cotizacion`, `guardar`, `advertencia` y `bonificacion_extraordinaria`, que la especificación no lista |

## 7. Catálogo de errores y qué hacer con cada uno

La API usa **cuatro formas** de respuesta de error. El cliente tiene que tolerarlas todas.

| Forma | Ejemplo | Dónde aparece |
|---|---|---|
| `{"errores":[{"id","texto"}]}` | `ERR0014`, `ERR0065`, `ERR0066`, `ERR0018`, `EMI2926`, `SEG001` | Vehículos, generales, moto |
| `{"estado","mensaje","errores":[{"mensaje","codigo","campo","datos_extra"}],"fecha"}` | `MCA003`, `MCA004`, `MCA007`, `MCA008`, `MCA204`, `C001` | Cotización de auto |
| `{"errores":[{"codigo":"MCA500"}],"fecha"}` | Cuerpo sin campos obligatorios | Cotización de auto |
| `{"statusCode","message"}` | 401 y 404 del gateway | Gateway |

| Situación | HTTP | Código y mensaje | ¿Reintentar? | Qué decirle al PAS |
|---|---|---|---|---|
| Faltan `productor`, `vehiculo`, `localidad` o el cuerpo | 400 | `MCA500` sin texto | No | Error nuestro. Registrar y mostrar «No pudimos cotizar» |
| Tipo de dato incorrecto | 400 | `C001` con el campo | No | Error nuestro |
| Código postal inexistente | 400 | `MCA004` | No | «No encontramos esa localidad» |
| Infoauto inexistente o año fuera de rango | 409 | `MCA003` | No | «Mercantil no tiene ese vehículo para ese año» |
| Sin `anio` en el vehículo | 404 | `MCA003 «No se han encontrado vehículos»` | No | Error nuestro |
| Productor sin permiso | 403 | `MCA007` | No | Error de configuración, avisar al equipo |
| Combinación comisión/bonificación | 400 | `MCA008` | No | Error de configuración |
| `uso`, período o cuotas no habilitados | 409 o 400 | `MCA204` + mensaje | No | «Esa opción no está disponible para tu cuenta» |
| «Error en Productores» o «Error de comunicación con API PREMIO» | 409 o 500 | `MCA204` | **Sí**, 1 o 2 veces con 4 s de espera | «Mercantil tardó en responder, probá de nuevo» |
| 502, 503 o 504 del gateway | 5xx | — | **Sí** | Igual que el anterior |
| Token vencido o inválido | 401 | `TokenInvalido` | Renovar el token y reintentar una vez | Nada, es transparente |

**Regla práctica:** decidir con el `mensaje`, no con el `codigo`, cuando el código es `MCA204`.

## 8. Tiempos

| Operación | Medido |
|---|---|
| Login | 2 s |
| Catálogo y localidades | 0,4 a 3 s (picos de 9,8 y 13 s) |
| Valores del vehículo | 0,7 a 0,8 s |
| `POST /auto` correcto | 10 a 16 s, máximo 20,9 s en la primera corrida |
| `POST /auto` con error de validación | 0,2 a 2,5 s (algunos 6 a 8 s) |
| `GET /cotizaciones/v2/{id}` | 3 a 4,5 s |

El hub corta a Mercantil a los 25 s y el front a los 30 s. Con estas medidas alcanza, pero el margen no es grande.

## 9. Qué hace hoy el hub y qué conviene

| Tema | Hoy en el hub (`prov_mercantil_andina.ts`) | Conviene |
|---|---|---|
| Elegir el vehículo | Texto libre `marca + modelo`, primera versión | Catálogo marca, modelo y versión. Si se mantiene el texto: sin tildes, hasta 30 caracteres, y mostrar las versiones |
| Suma asegurada | Se recibe y se valida pero no se manda | Sacar el campo del formulario o mostrarla solo lectura con `/valores` |
| Localidad | Busca por nombre y toma la primera que coincide con el CP | Listar por CP (`/localidades/cp/{cp}`) y dejar elegir. Mandar `id` y `codigo_postal` |
| Uso comercial | Mapea «comercial» a 2, que da 409 | Deshabilitarlo o avisar que no está disponible hasta confirmar con Mercantil |
| 0 km | Se recibe y se descarta | Ocultar el campo (no existe en la API) |
| IVA | Fijo en 5 (consumidor final) | Salir del cliente, si el ERP guarda su condición frente al IVA (**hay que confirmarlo**) |
| Productor, comisión, bonificación | Fijos en 83645, 10 y 10 | Salir del PAS y de su esquema (`/productores/v1/{productor}/esquemas/auto`) |
| `periodo` y `cuotas` | Fijos en 1 y 1 | Dejar en 1 hasta que Mercantil habilite otros |
| `ajuste_suma` | 0 | No se aplica. Dejar fuera |
| Errores | Todo es «proveedor no disponible» | Mapear con la tabla de la sección 7 |
| Reintentos | Ninguno | 1 o 2 ante `Error en Productores` y 5xx |
| Vigencia | Fecha de cotización más un mes | No mostrar vigencia o rotularla «estimada». Mercantil no la informa |
| Número de cotización (`id`) | Se descarta | Conservarlo para consultar o emitir después |
| Planes | Se muestran en el orden en que llegan | Ordenar y mostrar `descripcion` |

## 10. Contrato recomendado para el front

- **Antes de pedir la cotización:** el PAS elige localidad (de la lista del CP) y vehículo (marca, modelo y versión). Ninguno de los dos se escribe a mano.
- **Estados de la pantalla de resultado** (los de Figma ya cubren casi todos): cargando (hasta 30 s, sin doble clic), con planes, parcial, error de la compañía con mensaje útil y sin conexión. Falta un estado de «ese vehículo no está disponible» para `MCA003`, que no es lo mismo que una caída.
- **Cada plan:** `descripcion` como título, `premio` como importe y el aviso de que los montos son de referencia. No mostrar vigencia inventada.
- **Datos que el formulario ya no necesita:** suma asegurada y 0 km (no tienen efecto). «Uso» queda limitado a particular hasta que Mercantil confirme los códigos.
- **Datos nuevos que hay que pedir:** elección de localidad dentro del CP, versión del vehículo y, si Mercantil lo confirma, rastreador y condición frente al IVA.
- **El front no llama a Mercantil.** Todo pasa por el hub (Server Action, luego `POST /cotizar`). Estas recomendaciones se traducen en cambios del hub y de su contrato.

## 11. Preguntas para Mercantil

1. ¿Qué códigos de `uso` existen para el productor 83645 y cuáles están habilitados? ¿Cómo se cotiza un uso comercial?
2. ¿Qué códigos de `rastreo` existen? El 1 y el 2 dieron el mismo precio.
3. ¿Qué significan `periodo` y `cuotas`? ¿Cuáles están habilitados? ¿La prima es mensual?
4. ¿Cuál es la vigencia de una cotización y de una póliza? La respuesta no la trae.
5. ¿Por qué se ignoran `vehiculo.valor` y `ajuste_suma`? ¿Hay otra forma de cotizar con un valor distinto?
6. ¿Cómo se cotiza un 0 km?
7. ¿Qué códigos de `iva` existen?
8. ¿Cuál es el límite real de `q` en la búsqueda (30 caracteres) y por qué falla con tildes?
9. ¿Las tarifas de apidev son las de producción?
10. ¿Cuál es el host de producción y qué proceso pide Mercantil para pasar a producción?
11. ¿Por qué `POST /camion` devuelve 404? ¿Cuál es la definición de `api-suscribe-auto-v2`?
12. ¿`MCA204 «Error en Productores»` es un problema conocido de apidev? Ocurrió 4 veces seguidas en un minuto.

## 12. Cómo reproducir

Cada llamada de este documento se puede repetir con las credenciales de apidev en un archivo fuera del repo (`MERCANTIL_*`, ver `.env.example`). Los scripts que se usaron no se guardan en el repo. Todo lo de cotización registra una cotización de prueba en apidev, así que conviene hacer pocas.

Referencias del repo: `supabase/functions/cotizar/acl/mappers/prov_mercantil_andina.ts`, `APIS/MercantilAndina/`, `docs/specs/ERP-330-conectar-formulario-cotizar/plan.md`.
