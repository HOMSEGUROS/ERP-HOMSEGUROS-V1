# Sancor Seguros, Automotor: tres cotizaciones de ejemplo

| | |
|---|---|
| **Fecha** | 2026-12-14 |
| **Entorno** | Pre-producción de Sancor y apidev de Mercantil |
| **Ticket** | ERP-341 |
| **Complementa** | `sancor-automotor-conexion-medida.md` (reglas y errores) |

Tres autos reales del catálogo de Mercantil, cotizados en Sancor. Cada ejemplo muestra cómo se armó la petición y qué devolvió. Todo es **medido** salvo lo marcado como inferido. Los códigos de productor y organizador van como `<productor>` y `<organizador>`.

## Cómo se hizo, en cuatro pasos

1. **Vehículo, en Mercantil.** `GET /vehiculos/v1/?q=<texto>&anio=<año>&tipo=AUTO&limit=5` devuelve `datos[]` con `codigo`, `nombre`, `propulsion` e `infoauto`. Se toma la primera versión.
2. **Valor, en Mercantil.** `GET /vehiculos/v1/{codigo}/valores` devuelve `datos[{anio, valor}]`. El `codigo` de la búsqueda sirve como `{id}`. Se toma el valor del año del auto y va a Sancor como `yearSuggestedValue`.
3. **Token, en Sancor.** `POST /v2/security/auth0/token` con `app_client: Ceibo`. Respondió 200 con `expires_in` 86400 (24 horas), `scope` «openid profile» y las claves `access_token` e `id_token`. Se usa el `id_token`.
4. **Cotización, en Sancor.** `POST /quotations/vehicle/automotive` con el `id_token`. El `vehicleCode` es el infoauto de Mercantil con ceros a la izquierda hasta 7 dígitos.

Los datos que no cambian entre los tres ejemplos:

- Tandil, CP 7000. La ciudad sale de `GET /localities?zipCode=7000&countryCode=AR`: `cityCode` 14857.
- Persona física con DNI ficticio, consumidor final (`conditionCode` 4), uso particular (2), sin rastreo.
- Producto 24, moneda 1, vigencia anual (1), pago mensual (5), 12 cuotas, inicio 2026-12-14.
- Sin asistencia, sin descuentos y sin kilómetros: ningún campo opcional.

Cuerpo de la petición (ejemplo 1, los otros cambian solo `vehicleCode`, `vehicleYear` y `yearSuggestedValue`):

```json
{
  "vehicleQuotation": {
    "person": { "identificationType": "D", "identificationNumber": 30123456, "isJuridicPerson": false },
    "currencyCode": 1,
    "productCode": 24,
    "policyPeriodStartEffectiveDate": "2026-12-14T00:00:00",
    "policyVigencyCode": 1,
    "policyPaymentPeriodicityCode": 5,
    "policyQuotas": 12,
    "intermediary": { "prodProducerCode": <productor>, "upperProducerCode": <organizador> },
    "zone": { "postalCode": 7000, "cityCode": 14857 },
    "vehicle": {
      "vehicleCode": "0170387",
      "vehicleYear": 2007,
      "yearSuggestedValue": 6783000,
      "vehicleUseTypeCode": 2,
      "vehicleTrackingEquipment": false
    },
    "conditionCode": 4
  }
}
```

## Forma de la respuesta

`200` con `vehicleQuotation.quotationCode`, `vehicleQuotation.plans[]`, `paging` (`offset` 1, `limit` 1, `total` 1) y `messages[]` con `GSS-200-002 «Ejecución exitosa.»`.

Cada plan trae `module` (con el nombre de la cobertura), `premium` (prima de la vigencia), `quotaPremiumMonthly` (cuota mensual), `success` y otros campos: `premiumTotals`, `additionalsCalculation`, `vehicleInsuredSum`, `taxSeal`, `product`, `pricingCode`, `details`. Los de abajo son `premium` y `quotaPremiumMonthly` de cada plan. Con vigencia anual y 12 cuotas, `premium` es 12 veces la cuota. Los demás campos no los analicé.

## Ejemplo 1. FIAT PALIO FIRE 1.3 5 PUERTAS 2007

| Dato | Valor |
|---|---|
| Búsqueda en Mercantil | `q=FIAT PALIO FIRE 1.3`, `anio=2007` |
| infoauto (Mercantil) | 170387 |
| `vehicleCode` (Sancor) | `"0170387"` |
| Valor del vehículo (Mercantil, `/valores`) | $6.783.000 |
| Resultado en Sancor | **HTTP 200** en 19.5 s, 12 planes |

| Plan | Prima anual | Cuota mensual |
|---|---|---|
| Garage | $27.647 | $2.304 |
| Auto Max 1 (RC solo) | $513.497 | $42.792 |
| Auto Max 16 (RC/IP/IT c/asistencia) | $761.848 | $63.487 |
| Auto Max 3 (RC/IP/IT/RT/RP c/Asistencia) | $876.233 | $73.020 |
| Auto Max 6 (RC/AT/IP/IT/RP/RT c/Asistencia) | $952.013 | $79.334 |
| Auto Max 13 (RC/AT/IT/RT sin granizo c/Asistencia) | $1.055.122 | $87.927 |
| Auto Premium Max (c/Asistencia) | $1.070.424 | $89.202 |
| Auto Todo Riesgo 5% (c/deduc. $875.000 c/Asistencia) | $1.400.481 | $116.707 |
| Auto Todo Riesgo 4% (c/deduc. $700.000 c/Asistencia) | $1.471.413 | $122.618 |
| Auto Todo Riesgo 3% (c/deduc. $525.000 c/Asistencia) | $1.613.278 | $134.440 |
| Auto Todo Riesgo 2% (c/deduc. $350.000 c/Asistencia) | $2.056.607 | $171.384 |
| Auto Todo Riesgo 1% (c/deduc. $175.000 c/Asistencia) | $2.606.334 | $217.195 |

## Ejemplo 2. TOYOTA HILUX L/16 2.4 DC 4X4 TDI DX 2020

| Dato | Valor |
|---|---|
| Búsqueda en Mercantil | `q=TOYOTA HILUX`, `anio=2020` |
| infoauto (Mercantil) | 450255 |
| `vehicleCode` (Sancor) | `"0450255"` |
| Valor del vehículo (Mercantil, `/valores`) | $36.822.000 |
| Resultado en Sancor | **HTTP 200** en 19.1 s, 13 planes |

| Plan | Prima anual | Cuota mensual |
|---|---|---|
| Garage | $150.182 | $12.515 |
| Auto Max 1 (RC solo) | $758.065 | $63.172 |
| Auto Max 15 (RC/IT/RT c/Asistencia) | $774.272 | $64.523 |
| Auto Max 16 (RC/IP/IT c/asistencia) | $786.656 | $65.555 |
| Auto Max 3 (RC/IP/IT/RT/RP c/Asistencia) | $819.281 | $68.273 |
| Auto Max 13 (RC/AT/IT/RT sin granizo c/Asistencia) | $1.371.273 | $114.273 |
| Auto Max 6 (RC/AT/IP/IT/RP/RT c/Asistencia) | $1.490.759 | $124.230 |
| Auto Premium Max (c/Asistencia) | $1.705.727 | $142.144 |
| Auto Todo Riesgo 8% (c/deduc. $2.945.800 c/Asistencia) | $2.109.176 | $175.765 |
| Auto Todo Riesgo 5% (c/deduc. $1.841.100 c/Asistencia) | $2.148.490 | $179.041 |
| Auto Todo Riesgo 4% (c/deduc. $1.472.900 c/Asistencia) | $2.214.537 | $184.545 |
| Auto Todo Riesgo 2% (c/deduc. $736.400 c/Asistencia) | $3.480.423 | $290.035 |
| Auto Todo Riesgo 1% (c/deduc. $368.200 c/Asistencia) | $4.625.225 | $385.435 |

## Ejemplo 3. CHEVROLET ONIX 1.4 JOY BLACK 2021

| Dato | Valor |
|---|---|
| Búsqueda en Mercantil | `q=CHEVROLET ONIX`, `anio=2021` |
| infoauto (Mercantil) | 120567 |
| `vehicleCode` (Sancor) | `"0120567"` |
| Valor del vehículo (Mercantil, `/valores`) | $18.012.000 |
| Resultado en Sancor | **HTTP 200** en 18.0 s, 12 planes |

| Plan | Prima anual | Cuota mensual |
|---|---|---|
| Garage | $50.744 | $4.229 |
| Auto Max 1 (RC solo) | $513.497 | $42.792 |
| Auto Max 16 (RC/IP/IT c/asistencia) | $576.360 | $48.030 |
| Auto Max 15 (RC/IT/RT c/Asistencia) | $582.791 | $48.566 |
| Auto Max 13 (RC/AT/IT/RT sin granizo c/Asistencia) | $913.759 | $76.147 |
| Auto Premium Max (c/Asistencia) | $984.851 | $82.071 |
| Auto Todo Riesgo 8% (c/deduc. $1.441.000 c/Asistencia) | $1.274.401 | $106.200 |
| Auto Todo Riesgo 5% (c/deduc. $900.600 c/Asistencia) | $1.372.021 | $114.335 |
| Auto Todo Riesgo 4% (c/deduc. $720.500 c/Asistencia) | $1.469.641 | $122.470 |
| Auto Todo Riesgo 3% (c/deduc. $540.400 c/Asistencia) | $1.664.882 | $138.740 |
| Auto Todo Riesgo 2% (c/deduc. $360.200 c/Asistencia) | $2.275.010 | $189.584 |
| Auto Todo Riesgo 1% (c/deduc. $180.100 c/Asistencia) | $3.031.570 | $252.631 |

## Qué mirar al comparar los ejemplos

- Los tres respondieron en 18 a 20 s. El timeout del hub es 4 s.
- El **plan «Garage»** es el más barato y aparece en los autos que lo ofrecen. No aparece en todos.
- La **cantidad de planes cambia** entre autos y también entre corridas del mismo auto: el Onix devolvió 13 planes en una corrida anterior y 12 en esta. No sé por qué (no lo confirmé con Sancor).
- El «RC solo» (Auto Max 1) vale lo mismo para autos muy distintos y sube en las pick-ups. Es consistente con que depende de la clase del vehículo (inferido).
- El Palio usado acá es el FIRE 1.3 5P (infoauto 170387). No es el Palio 1.4 FIRE ELX TOP II (170502) de la nota principal, ni el «Palio WE 1.4 ELX» del portal de productores.

## Qué no se probó en estos ejemplos

Asistencia, kilómetros, garage, descuentos, otras vigencias, otras cuotas, otros códigos postales y personas jurídicas.
