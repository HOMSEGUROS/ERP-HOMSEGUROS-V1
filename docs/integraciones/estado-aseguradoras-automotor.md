# Automotor · avance de las integraciones con aseguradoras

Corte del 17 de diciembre de 2026. Código revisado en la referencia local `origin/main` (`2aaf957`, incluye los PR 99 y 104). Mediciones del 14 al 16 en desarrollo y preproducción. El estado desplegado en producción queda fuera de este relevamiento.

**Próximo objetivo recomendado** — obtener dos ofertas comparables del mismo riesgo con Mercantil y Sancor en un entorno de prueba. En paralelo, solicitar el acceso y los parámetros de Zurich. Antes de habilitar el orden por precio hay que resolver la identidad de la localidad y el período del importe.

## Dónde estamos

| Aseguradora | Evidencia disponible | Estado en el código | Qué falta para avanzar |
|---|---|---|---|
| Mercantil Andina · ERP-327 y ERP-333 | Seis cotizaciones 201 y cuatro rechazos 400 en estas rondas. Catálogo, valores y localidades consultados. | Único ACL que carga por defecto el handler de Automotor. | Resolver localidades ambiguas y verificar el tratamiento de errores por plan. |
| Sancor Seguros · ERP-341 | Tres cotizaciones previas de 12, 13 y 12 planes. En estas rondas se verificaron token y localidades. | ACL real y prueba conjunta con Mercantil fuera de producción, PR 99. Pendiente de alta por defecto. | Recuperar la pareja productor/organizador y repetir el mismo riesgo para conciliar cuota, total y suma. |
| Zurich · ERP-308 | WSDL de preproducción idéntico al PR 104 y Excel revisado. Pendiente la primera cotización SOAP autenticada. | El PR 104 documenta el contrato y agrega la estructura de localidades. El mapper sigue simulado. | Conseguir parámetros de HOM, validar el SOAP, cargar el catálogo y completar el ACL antes del alta ERP-309. |
| Allianz | Sin mediciones en estas rondas. | Mapper simulado. | Relevar contrato, acceso de prueba y ejemplo de Automotor. |
| La Segunda | Sin mediciones en estas rondas. | Sin mapper propio en el directorio revisado. | Confirmar servicio disponible, contrato y acceso de prueba. |

### Qué pedir ahora

- **Sancor.** En el Portal de Intermediarios, verificar la relación del productor con su organizador superior. Faltan localmente `SANCOR_PROD_PRODUCER_CODE` y `SANCOR_UPPER_PRODUCER_CODE`. La autenticación ya funciona. Un organizador incorrecto puede dar un rechazo comercial aunque el token sea válido.
- **Zurich.** Pedir usuarios y claves PIC y AEC habilitados para `CotizarAutomovilStruct` en preproducción, el Excel MOTOR de HOM con familia, sociedad y plan, y una petición y respuesta exitosas anonimizadas. Confirmar producto, riesgo, segmento, cláusula, asistencia y rastreo. El Excel disponible pertenece a otro intermediario. La sección 5 de la [comparativa](automotor-comparativa-acl.md) detalla las variables y las hojas necesarias.
- Guardar credenciales fuera de Git. Para los ejemplos usar datos ficticios y excluir tokens, identificadores privados y datos personales.

## Orden de trabajo y criterios de cierre

1. **Resolver la localidad antes de cotizar.** En Bahía Blanca dos registros activos de Mercantil comparten CP 8000, nombre y provincia. Para el mismo Palio, el costo A fue $27.153,64 con 10703 y $27.057,53 con 10799. Los otros seis costos coincidieron. Repetir en orden inverso y pedir a Mercantil el criterio de selección. En Sancor, Tandil ocupa el octavo lugar para 7000. La prueba debe permutar las filas sin cambiar la selección y detener solo al proveedor ambiguo si no hay coincidencia única.
2. **Fijar un riesgo común.** Usar Tandil 7000, Fiat Palio Fire 1.3 cinco puertas 2007, particular y sin GNC. InfoAuto 170387, código de catálogo Mercantil 356511 y valuación observada de $6.783.000. Volver a consultar el valor para la fecha de prueba. Verificar en cada respuesta versión, localidad y suma. Mercantil acepta ambos formatos en el GET de InfoAuto, Sancor cotizó con `0170387` y Zurich sigue pendiente de ERP-344.
3. **Separar los importes de cada oferta.** Mercantil guarda el premio en el campo canónico `prima`. Sancor prioriza la cuota mensual y usa el total como alternativa. Registrar prima técnica, premio, moneda, vigencia, cuotas, franquicia, cobertura y código de plan por separado. Verificar que un monto ausente nunca se convierta en cero y que dos bases temporales distintas queden fuera del mismo orden de precios.
4. **Probar las dos compañías desde Edge.** En `supabase/functions/cotizar/handler.ts`, `orquestadorMercantil` usa 25 s para Mercantil sola. En `orquestador.ts` el presupuesto general es 4 s. Los POST directos exitosos de Mercantil tardaron 10,684–14,046 s y los ejemplos previos de Sancor 18–19,5 s. Medir autenticación, búsquedas y POST con token frío y reutilizado. Probar que la respuesta válida sobreviva al timeout de la otra compañía. Registrar resultados antes de decidir el presupuesto conjunto. El circuit breaker sigue diferido según ADR-003.
5. **Validar Zurich en paralelo cuando haya acceso.** Partir del ejemplo aceptado, con fecha de nacimiento, sexo y estado civil de prueba. Cambiar solo el formato de InfoAuto y revisar versión y suma. Registrar estado, código y desglose por paquete incluso con HTTP 200 (ERP-343). Probar errores y advertencias en ERP-311 antes de sumar el proveedor al orquestador.

## Evidencia para retomar

- [Comparativa y controles de los ACL](automotor-comparativa-acl.md). Incluye los casos de Bahía Blanca y el error MCA008 reproducido al enviar cualquiera de los porcentajes como `10.0` en lugar de `10`.
- [Contrato medido de Mercantil](../../APIS/MercantilAndina/WIRE-REAL.md) y [pruebas de Automotor](mercantil-andina-automotor-byclaude.md).
- [Conexión de Sancor](sancor-automotor-conexion-medida.md) y [ejemplos de Palio, Hilux y Onix](sancor-ejemplos-de-consulta.md).
- Zurich en el PR 104, commit `99ddb1f`. Consultar `APIS/ZURICH/WIRE-MOTOR.md`, `docs/specs/ERP-308-acl-zurich/spec.md` y la propuesta `docs/ADRs/ADR-017.md` en esa revisión si la rama local todavía no los incluye.
- [Checklist de incorporación al hub](../integracion-proveedores-api.md). Actualizar este resumen cuando se verifique una nueva llamada, se resuelva un bloqueo o cambie la lista de proveedores activos.
