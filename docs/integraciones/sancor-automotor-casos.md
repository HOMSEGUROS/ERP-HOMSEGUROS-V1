# Casos de referencia: cotizar Automotor en Sancor

Tabla para probar `POST /quotations/vehicle/automotive` (pre). No es una spec. Complementa `sancor-automotor-conexion-medida.md`. El orden de abajo es el de la sonda manual: el catálogo y el valor salen de Mercantil. El ACL (`prov_sancor_seguros.ts`) no hace esos lookups: exige `vehiculo.infoauto` y `sumaAsegurada` ya resueltos, padea el InfoAuto a 7 dígitos y **no** está en `aclsAutomotorPorDefecto`.

Cada afirmación: **Medido** (respuesta de API), **Catálogo** (Mercantil apidev, 2026-12-14), **Pendiente** (no se llamó a Sancor).

## Quick path (una consulta)

Fijo en env: `SANCOR_CLIENT_ID`, intermediario Auth0, `SANCOR_APP_CLIENT=Ceibo`, `SANCOR_PROD_PRODUCER_CODE` (**6 dígitos de Sancor**, no el `MERCANTIL_PRODUCTOR_ID` de 5) + `SANCOR_UPPER_PRODUCER_CODE` (organizador, otro código de Sancor), `SANCOR_PRODUCT_CODE=24`. Timeout ≥ 25 s. El usuario `MXXXXX` de Mercantil no sirve acá.

1. Token: `POST /v2/security/auth0/token` → usar **`id_token`**. Reutilizar hasta `expires_in` (medido: 86400 s).
2. Localidad: `GET /localities?zipCode=<CP>&countryCode=AR` → `cityCode` = `cityId` cuyo `cityName` coincide. No usar el `inder` de Mercantil.
3. Vehículo: `GET` Mercantil `/vehiculos/v1/?q=<marca modelo>&anio=<año>&tipo=AUTO` → **elegir** una versión (`infoauto`). `vehicleCode = String(infoauto).padStart(7, "0")`.
4. Valor: Mercantil `/vehiculos/v1/{id}/valores` filtrado por año → `yearSuggestedValue`.
5. Cotizar: `POST /quotations/vehicle/automotive` con cuerpo `{ "vehicleQuotation": { … } }`. Uso particular = **2**. IVA consumidor final = **4**. Vigencia 1, periodicidad 5, 12 cuotas.
6. Leer `plans[]` con `success !== false`. Prima canónica = `quotaPremiumMonthly`.

Si el `vehicleCode` va sin ceros → 400 esquema (medido). Si `cityCode` no cierra con el CP → `CityID doesnt match with PostalCode` (medido).

## Casos

Zona por defecto: Tandil, CP 7000, `cityCode` **14857** (medido). `productCode` 24. Persona de prueba: DNI `30123456`, no es un asegurado real.

Sonda del repo (args: localidad, CP, infoauto, suma):

```bash
set -a && source .env && source env && set +a
deno run --allow-net --allow-env --no-lock supabase/functions/cotizar/e2e_fanout.ts Tandil 7000 <infoauto> <suma>
```

Corrida 2026-12-14: Mercantil `/valores` y Sancor token + `/localities` **sí**. POST de cotización **no**: faltan `SANCOR_PROD_PRODUCER_CODE` y `SANCOR_UPPER_PRODUCER_CODE`. Token Sancor HTTP 200, `expires_in=86400`. Tandil 7000 → `cityId` 14857 (10 localidades).

| # | Origen | Búsqueda Mercantil | Elegir (no el 1.º a ciegas) | infoauto | vehicleCode | yearSuggestedValue | Zona | Qué prueba | Sancor |
|---|---|---|---|---|---|---|---|---|---|
| 1 | ERP-341 | `FIAT PALIO 1.4 FIRE ELX` 2007 | FIAT PALIO 1.4 **5P** FIRE ELX TOP II | 170502 | `0170502` | **7524000** (`/valores` id 386311, 415 ms) | Tandil 7000 / 14857 | Golden: 12 planes, ~19 s | POST skip (sin productor). Valor coincide con el 200 medido el 2026-12-14 |
| 2 | Catálogo (2.ª fila del mismo search) | igual que #1 | FIAT PALIO 1.4 **3P** FIRE ELX | 170499 | `0170499` | **7296000** (id 386711) | igual | Ambigüedad 3P/5P | POST skip |
| 3 | `SUBSCRIPCIONES.md` | `GOL GL 1.6 MI` 1998 | GOL GL 1.6 MI **5 PUERTAS** (3.ª fila; el 1.º es 460147) | 460145 | `0460145` | **5038800** (id 2315111) | igual | Auto viejo, pad a 7 | POST skip |
| 4 | Nota Sancor (6 dígitos) | `HILUX` 2020 | HILUX L/16 2.4 DC 4X4 TDI DX (1.º de 20; hay que elegir) | 450255 | `0450255` | **36822000** (id 2031512) | igual | Padding 6→7 | Ya medido en [`sancor-ejemplos-de-consulta.md`](sancor-ejemplos-de-consulta.md): HTTP 200 en 19,1 s, 13 planes. Esta corrida no rehízo el POST |
| 5 | byclaude | `RANGER RAPTOR 3.0` 2023 | FORD RANGER RAPTOR 3.0… (3 filas, mismo infoauto) | 180781 | `0180781` | **91200000** (id 24921012) | igual | Auto nuevo | POST skip |
| 6 | byclaude | `RANGER RAPTOR 2.0` 2023 | FORD RANGER RAPTOR 2.0L BIT 4X4 10 | 180723 | `0180723` | **68400000** (id 24921612) | igual | Misma familia, otro código | POST skip |
| 7 | Variante de #1 | — | igual #1 | 170502 | `0170502` | 7524000 | CP **2400** (OpenAPI): 4 localidades; 1.ª = **LA MILKA 1599** (San Francisco es 1600) | Localidad distinta / mismatch | POST skip. Hay que elegir ciudad; no tomar la 1.ª |
| 8 | Variante de #1 | — | igual #1 | 170502 | **`170502`** (sin pad) | 7524000 | Tandil | Error de esquema | **400 medido** (ERP-341). Esta corrida no re-POST (mismo bloqueo de productor) |
| 9 | ERP-333 CA-1 | `palio 1.4` 2007 | **No cotizar.** 14 versiones; el 1.º es 170527, no el Palio de #1 | — | — | — | — | Obliga a elegir versión | Catálogo HTTP 200, 410 ms, cantidad=14, 1.º=`170527` FIAT PALIO FIRE 1.4 5 PTAS |

No usar: `HONDA CR-V` 2018 (0 filas en catálogo). Motomel 2015 con `infoauto=0` (`vehicleCode` `0000000`).

## Cómo completar una fila nueva

1. Catálogo Mercantil → anotar `infoauto`, `nombre`, `codigo` (id interno).
2. `/valores` de ese id + año → `yearSuggestedValue`.
3. `GET /localities` de ese CP → `cityId` del nombre.
4. POST Sancor con el Quick path.
5. Anotar HTTP, ms, cantidad de planes, 2–3 primas. Eso cierra la columna «Sancor».

No lanzar los nueve POST seguidos (19 s, límite de sesiones, riesgo de bloqueo). Orden: **#1** (regresión) → **#4** (padding) → **#8** (esquema) → el resto.

## Checklist

- [ ] Productor y organizador en env (sin esto el e2e no arranca). **Sigue faltando** (corrida 2026-12-14).
- [ ] `#1` vuelve a dar 200 y planes. Token y localidad OK; POST no.
- [x] `#4` acepta `0450255`. Publicado en ejemplos: HTTP 200 en 19,1 s, 13 planes.
- [ ] `#8` sigue en 400 si se manda sin pad (no es el ACL: el ACL siempre padea).
- [x] `#2`–`#6` tienen `/valores`. De esas filas, solo `#4` tiene un 200 de Sancor ya publicado; `#2`, `#3`, `#5` y `#6` siguen sin POST en esta tabla.

## Next step

Cargar `SANCOR_PROD_PRODUCER_CODE` y `SANCOR_UPPER_PRODUCER_CODE`, correr `#1` con `e2e_fanout.ts` y después las filas que todavía no tienen resultado de Sancor. `#4` ya tiene el 200 publicado en los ejemplos.
