# Automotor · decisiones para los ACL de Mercantil, Sancor y Zurich

Relevamiento del 14–15 de diciembre de 2026. Código revisado en `99ddb1f` (PR 104, ERP-308). Relacionado con ERP-327 y ERP-341. Son hallazgos y propuestas para ADR-002 y ADR-004. El contrato vigente sigue sin cambios.

**Prioridad para el comparador.** Hoy `prima` mezcla importes de distinta duración y los dos ACL REST pueden elegir una localidad ambigua. Antes de ordenar ofertas por precio, verificar que se cotizó el mismo riesgo, con cobertura comparable y sobre la misma base de pago.

## Qué se verificó

| Compañía | Consultas nuevas | Evidencia complementaria y límite |
|---|---|---|
| Mercantil apidev | Token, localidades, vehículos, valores, esquemas y POST de cotización. Primera ronda con tres respuestas 201 y dos 400. | [Contrato previo](../../APIS/MercantilAndina/WIRE-REAL.md), ERP-327. |
| Sancor preproducción | Token 200 y localidades 200 para 7000 y 8000 con Bearer del `id_token`. | [Conexión medida](sancor-automotor-conexion-medida.md) y ejemplos locales de ERP-341 del 14/12. No se repitió el POST por faltar los códigos de productor y organizador. |
| Zurich preproducción | GET de [servicioscanales.asmx?WSDL](https://serviciostest.zurich.com.ar/preprod/wsintegracioncanales/servicioscanales.asmx?WSDL). Los 512604 bytes coinciden con el PR 104. Se cruzó el Excel local. | Sin usuarios PIC/AEC ni parámetros de plan para cotizar. El WSDL valida estructura. Quedan abiertos formato aceptado y semántica de éxito. |

Para consultar el material del PR desde una rama anterior ejecutar `git show 99ddb1f:APIS/ZURICH/WIRE-MOTOR.md` y `git show 99ddb1f:docs/specs/ERP-308-acl-zurich/spec.md`. WSDL SHA-256 `56a9b937ee3fc059f0b993f7b478dac701f8a387b63a888c27ca9487a43d5c73`.

## 1. Del riesgo HOM al pedido de cada compañía

### La localidad necesita una resolución por proveedor

Mercantil busca por nombre en `GET /generales/v1/localidades?q=...`. Sancor trae el conjunto del CP en `GET /localities?zipCode=...&countryCode=AR`. Zurich usa las columnas B a F de la hoja Generales del Excel MOTOR 12995. Los recuentos del Excel son filas, sin deduplicar.

| Riesgo | Mercantil · inder | Sancor · cityId | Zurich · provincia / localidad |
|---|---|---|---|
| Tandil, Buenos Aires, 7000 | 20512. TANDIL también devuelve EL TANDIL, CP 4198. | "14857", octava de 10. Primera Cantera Albion "14850". | 2 / 2773 entre 23 filas del CP |
| Bahía Blanca, Buenos Aires, 8000 | 10703 y 10799 con idéntico nombre y CP. También 140205 con CP 3749. | "15422". Bahía Blanca Noroeste es "15423". | 2 / 371 entre 42 filas del CP. Noroeste es 2 / 372. |

- En Sancor `paging.total=1` con diez localidades para 7000. Contar el array. El ID llega como texto y se convierte a número para `zone.cityCode` tras validar que sea una cadena decimal no vacía.
- En el Excel hay espacios finales. Conservar el nombre original y normalizar espacios, tildes y mayúsculas para comparar. Villa Galicia figura como VILLA GALICIA en Sancor y VILLA GALICIA TANDIL en Zurich. Un alias necesita validación para esa jurisdicción.
- En `prov_sancor_seguros.ts`, `coincidentes[0] ?? lista[0]` puede transformar un nombre desconocido en Cantera Albion. En `prov_mercantil_andina.ts`, filtrar por CP y tomar el primero oculta la duplicidad de Bahía Blanca. Ambos figuran activos (sección 5). Consultar qué atributo los distingue.
- **Propuesta**. Conservar provincia, CP textual y localidad elegida en HOM. Resolver por proveedor con coincidencia exacta normalizada y estado activo cuando se conozca. Si quedan cero o varios candidatos, devolver motivo y candidatos para esa compañía. Continuar con las demás. Guardar el ID resuelto con proveedor y versión del catálogo. ADR-017 propone el catálogo Zurich en Postgres.

### El código de catálogo y el InfoAuto tienen destinos distintos

En Mercantil, `GET /vehiculos/v1/?q=FIAT%20PALIO%20FIRE%201.3&anio=2007&tipo=AUTO&limit=5` devolvió dos versiones.

| Versión | codigo para /vehiculos/v1/{codigo}/valores | InfoAuto para cotizar |
|---|---|---|
| 5 puertas | 356511 | 170387 |
| 3 puertas | 368811 | 170385 |

Para 356511, el valor 2007 fue ARS 6.783.000. Coincidió con la suma devuelta al cotizar. El segundo auto de control de la sección 2 es otro Palio, 1.4, InfoAuto 170499.

| Dato HOM | Mercantil | Sancor | Zurich según ERP-308 |
|---|---|---|---|
| Versión elegida | `vehiculo.infoauto` numérico 170387 | `vehicleCode` texto "0170387" en el ejemplo de ERP-341 | `CodigoInfoauto` string "170387" propuesto. El WSDL no fija ancho. Pendiente ERP-344. |
| Valor del auto | Devuelve `suma_asegurada` | Envía `yearSuggestedValue`. Conservar aparte el valor devuelto en `vehicleInsuredSum`. | La spec omite la suma de entrada. Verificar la valuación devuelta. |
| Uso particular | `uso=1` | `vehicleUseTypeCode=2` | Resolver `IDUso` del catálogo propio |
| Identidad | El POST probado no necesitó DNI | Persona física con tipo y número de documento en el ejemplo | `FechaNacAsegurado` es dateTime obligatorio en el XSD. Sexo y estado civil se codifican según ERP-308. |

**Propuesta**. Pedir versión explícita cuando haya varias. Conservar InfoAuto y año como identidad de intercambio, con formato de salida propio de cada ACL. Registrar fuente, fecha y moneda de la valuación. No inferir nafta de la ausencia de GNC sin evaluar diésel. Si faltan datos exigidos por una compañía, identificarla y devolver los campos faltantes antes de llamar.

## 2. Mercantil · controles sobre el mismo pedido

Se usó el cuerpo de la sección 4 de WIRE-REAL, Tandil 20512, año 2007, uso 1, sin GNC ni rastreo, periodo 1, una cuota, pago C, IVA 5, desglose activo y el mismo productor de prueba. Todos los importes están en ARS. Cada 201 trajo siete planes sin error.

| InfoAuto | Comisión / bonificación | Suma | Prima A | Premio A | Premio B | Tiempo solo POST |
|---|---|---:|---:|---:|---:|---:|
| 170387 | 10 / 10 | 6.783.000 | 20.989,35 | 36.851,77 | 49.618,62 | 14,046 s |
| 170499 | 10 / 10 | 7.296.000 | 20.989,35 | 36.851,77 | 50.865,36 | 13,653 s |
| 170387 | 10 / 0 | 6.783.000 | 23.321,49 | 40.946,42 | 55.131,79 | 11,899 s |

- Cambiar de versión dejó A igual y movió B en 1.246,74. Un test que solo mira A no detectaría el vehículo equivocado.
- Quitar la bonificación aumentó A en 4.094,65. La configuración comercial debe formar parte de la clave si se cachean cotizaciones. Mantenerla por productor y compañía.
- **Formato JSON**. Para 170387, enviar ambos porcentajes como `10.0` dio 400 con mensaje de combinación inválida, tanto con ID de productor textual como numérico. Manteniendo el ID numérico y enviando ambos como `10`, se obtuvo 201. El GET de `/productores/v1/{productor}/esquemas/auto` confirmó que UOP 02 admite 10/10 y 10/0. La diferencia observada apunta a la serialización. La sección 5 aísla cada campo. En TypeScript `JSON.stringify` ya serializa 10.0 como 10. Probar los bytes del cuerpo y evitar redondear porcentajes fraccionarios o cambiar el descuento ante un 400.

## 3. De la respuesta a una oferta comparable

| Proveedor | Lectura actual o prevista | Riesgo concreto |
|---|---|---|
| Mercantil | El mapper asigna `desglose.total.premio` a `prima`. Para A, 36.851,77 coincide con costo y cuota única. La prima fue 20.989,35. | Igualdad con la cuota observada solo en el caso de pago único. El mapper recorre también planes con error y usa cero si falta premio. |
| Sancor | El mapper toma `quotaPremiumMonthly ?? premium ?? 0`. Para el mismo 170387, ERP-341 registró Auto Max 1 con cuota 42.792 y `premium` 513.497, redondeados, en 12 cuotas. | Si desaparece la cuota, se cambia de base mensual a anual sin indicarlo. Confirmar impuestos incluidos antes de equiparar `premium` a un premio final. |
| Zurich | ERP-308 propone `Desglose.Premio`. El XSD distingue `Prima`, `Premio`, `PremioAnual` como decimal y `Franquicia` como texto opcional. | El concepto 52 es premio total y 1001 es cuota. Usar un costo de orden por paquete solo si existe asociación inequívoca. |

**Contrato propuesto para discutir**. Mantener por oferta proveedor, referencia de cotización, código de plan, descripción original, cobertura normalizada si se conoce, franquicia original y estructurada si se puede interpretar, moneda, vigencia, suma asegurada, prima técnica, premio de vigencia, cantidad e importes de cuotas. Distinguir ausente de cero. Conservar el campo de origen y la base temporal de cada importe. No deducir equivalencia de cobertura por nombre, posición o precio. Garage y RC pueden coexistir en Sancor.

**Reglas para el comparador y pruebas de contrato**

1. Con cuota ausente y total presente, mostrar el total con su período y excluir del orden mensual. Si se calcula un promedio, identificarlo como estimación. No fabricar un calendario de pagos.
2. En Mercantil simular un plan con `error` y otro válido. Conservar el válido y separar el rechazo. En Sancor probar `success=false`, ausente y plan sin monto. Ninguno debe terminar en una oferta gratuita por defecto.
3. En Zurich simular SOAP Fault, HTTP 200 con `estado=Error`, Warning con desglose y OK sin paquetes. ERP-308 admite Warning con desglose. Conservar advertencia y código sin exponer mensajes sensibles. Confirmar códigos reales en ERP-343.
4. Para la vuelta al proveedor conservar la referencia y el código nativo del plan además de la clasificación HOM. Verificar que el identificador sea reutilizable antes de usarlo en propuesta. Evitar reconstruirlo desde el nombre visible.

## 4. Presupuesto del hub y siguientes mediciones

Los tres POST exitosos de la primera ronda de Mercantil excedieron por sí solos los 4 s del orquestador general. En `2aaf957`, el handler por defecto usa solo Mercantil y le asigna 25 s. Estas mediciones directas no demuestran un timeout del handler. Ver el [estado de integración](estado-aseguradoras-automotor.md). Los tokens tardaron 7,996, 7,408 y 27,568 s. En Sancor el token tardó 1,884 s, las localidades 0,282 y 0,372 s y el POST histórico del Palio 19,5 s. Son muestras aisladas de entornos de prueba con cliente externo. No estiman percentiles ni latencia de producción.

- Medir en Edge por etapa con token frío y reutilizado, separando autenticación, catálogo y cotización. Reutilizar token no resuelve por sí solo estos tiempos de POST. Verificar cancelación y resultados parciales sin modificar los 4 s ni activar el circuit breaker diferido en ADR-003.
- Sancor, con códigos de intermediación de prueba, repetir 170387 y conciliar `premiumTotals`, sellado, cuota, suma devuelta y éxito por módulo. Verificar si el valor sugerido cambia al cotizar.
- Zurich, con acceso de prueba, mantener el mismo riesgo y variar solo "170387" frente a "0170387". Registrar estado, código, versión y suma para descartar que ambos formatos coticen vehículos diferentes. Conciliar premio por paquete con costos y cuota de la misma oferta.

## 5. Segunda ronda · controles del 15 de diciembre

### Mercantil · aislar MCA008

Se repitió el Palio 170387 de Tandil con productor numérico y el mismo esquema comercial. Cada fila representa un POST independiente. Se preserva la escritura literal de los números JSON.

| comision | bonificacion | HTTP | Resultado | Segundos |
|---|---|---|---|---:|
| `10` | `10` | 201 | 7 planes, A por 36.851,77 | 10,684 |
| `10.0` | `10` | 400 | MCA008 | 1,396 |
| `10` | `10.0` | 400 | MCA008 | 1,262 |

Cada campo por separado reprodujo el rechazo. Ante MCA008 comprobar primero la representación enviada y el esquema habilitado. Comparar objetos JSON ya parseados perdería la diferencia. Se desconoce el comportamiento para porcentajes genuinamente fraccionarios.

En A, `desglose.total.cuota` fue 0 pese a que el costo fue 36.851,77. Para una cuota leer el importe en `desglose.cuotas[].premio` y conservar el total por separado. En la misma respuesta `numero` recorrió 0 a 6 y `codigo_producto` fue 800 para A, 925 para B y 922 para B0. Preservar ambos junto con la referencia de cotización. Queda pendiente validar qué clave acepta la propuesta.

### Resolución territorial

Mercantil devolvió estado A y provincia BUENOS AIRES para ambos registros de Bahía Blanca, CP 8000. Ni el estado ni la provincia desempatan. Para Mar del Plata devolvió 14703, CP 7600.

| CP consultado en Sancor | Filas | Resultado relevante |
|---|---:|---|
| 7000 | 10 | Tandil 14857, AR-B |
| 8000 | 22 | Bahía Blanca 15422, AR-B |
| 7600 | 8 | Primera Base Naval Mar del Plata 15326. Mar del Plata 15330, AR-B |
| 1000 | 1 | Ciudad Autónoma de Buenos Aires 18057, AR-C |

Probar el resolver reordenando las filas de 7600. Una coincidencia parcial con “Mar del Plata” seleccionaría también la base naval. Usar provincia normalizada y nombre completo, y confirmar el CP devuelto. El código AR-B requiere una correspondencia explícita con Buenos Aires en los otros catálogos.

### Zurich · qué pedir para desbloquear la prueba

1. Accesos PIC y AEC habilitados para `CotizarAutomovilStruct` en preproducción. Guardar fuera de Git como `ZURICH_PIC_USER`, `ZURICH_PIC_PASSWORD`, `ZURICH_AEC_USER` y `ZURICH_AEC_PASSWORD`. El endpoint ya está identificado.
2. Excel MOTOR de HOM para ese entorno. De la hoja Cond. Plan tomar juntos `ZURICH_FAMILIA_ID`, `ZURICH_SOCIEDAD_ID` y `ZURICH_PLAN_ID`. Los tres son enteros obligatorios del XSD. Confirmar también IDProducto, IDRiesgo e IDSegmento. El XSD admite omitir estos últimos, pero la validación comercial sigue abierta.
3. Pedir un ejemplo anonimizado de petición y respuesta exitosas con fecha de nacimiento, sexo y estado civil ficticios, vigencia, vía de cobro, plan de pago y cláusula. Confirmar si se omiten asistencia y rastreo. El ejemplo permitiría aislar la autenticación antes de variar InfoAuto.
4. En el Excel disponible de otro intermediario, Cond. Plan contiene un plan y Paquete - Asistencia contiene **11 IDs de plan**. Filtrar por familia, sociedad y plan antes de asociar paquetes y asistencias. Las combinaciones 4/61 de cobro y M/N de póliza y cláusula aparecen para el plan 971 de esa muestra. Su validez para HOM requiere confirmación.

Para Sancor siguen faltando `SANCOR_PROD_PRODUCER_CODE` y `SANCOR_UPPER_PRODUCER_CODE` correspondientes a la misma relación de intermediación. El token y las cuatro consultas de localidades funcionaron.

## 6. Mercantil · dos IDs de Bahía Blanca dieron precios distintos el 16/12

Se repitió el Palio 170387 de 2007, uso particular, sin GNC ni rastreo, comisión y bonificación enteras 10/10, periodo 1, una cuota y CP 8000. Solo cambió `localidad.id` en el cuerpo. Ambas respuestas conservaron el ID enviado, el mismo nombre, provincia, CP y suma de ARS 6.783.000. Las dos trajeron siete planes sin error.

| ID | HTTP | Tiempo POST | Costo A (800) | Costo B (925) |
|---|---|---:|---:|---:|
| 10703 | 201 | 11,887 s | 27.153,64 | 36.561,13 |
| 10799 | 201 | 12,371 s | 27.057,53 | 36.561,13 |

**A difirió en ARS 96,11.** Los seis costos restantes coincidieron al centavo. Se hizo una observación por ID. Para atribuir la diferencia exclusivamente al ID falta repetir en orden inverso. Hasta aclararlo, conservar ambos registros, incluir el ID nativo en la clave de caché y evitar elegir por posición o precio. Pedir a Mercantil el criterio para distinguir 10703 de 10799. Una prueba del ACL debe permutar el orden, mantener la ambigüedad y evitar enviar un POST sin resolverla.

Los GET de `/vehiculos/v1/infoauto/170387` y `/vehiculos/v1/infoauto/0170387` devolvieron HTTP 200 y listas idénticas de un elemento. La lista está en la raíz y usa `id=356511`. La búsqueda textual de la sección 1 usa `datos[].codigo=356511`. Mapear ambos al ID de catálogo de Mercantil y mantener aparte `infoauto=170387`. El campo `estado` del vehículo fue un espacio. Evitar reutilizar el filtro de estado de localidades. Esta equivalencia de formatos se verificó solo en el GET de Mercantil.
