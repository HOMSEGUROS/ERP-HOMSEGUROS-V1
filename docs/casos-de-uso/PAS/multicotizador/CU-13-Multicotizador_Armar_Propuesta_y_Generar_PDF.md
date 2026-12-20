## CU-13-Multicotizador_Armar_Propuesta_y_Generar_PDF
*Actor principal:* PAS
*Actor secundario:* Ninguno
*Precondiciones:* El PAS tiene una cotización con cliente y riesgo cargados, y ya eligió una o más cotizaciones para comparar (ramo masivo, REF CU 18) o ya cargó la solicitud (ramo no masivo, REF CU 21). Hay conexión.
*Disparador:* Terminar de armar la propuesta para el cliente

*Flujo principal*
1. El PAS selecciona "Armar propuesta", tras elegir una o más cotizaciones (ramo masivo, REF CU 18) o al terminar la solicitud (ramo no masivo, REF CU 21)
2. El sistema muestra el resumen de la propuesta: los datos del cliente (en la iteración 1 el asegurado es el tomador, REF CU-10 SUP_4), el riesgo cargado y cada combinación compañía-cobertura elegida con su precio y la hora en que se cotizó (ramo masivo), o la solicitud cargada a la espera de que la compañía cotice (ramo no masivo)
3. El PAS revisa el resumen y selecciona "Generar PDF" (*ALT VOLVER A ELEGIR, *ALT CORREGIR DATOS)
4. El sistema genera el PDF de la propuesta con los datos del resumen (*ALT ERROR AL GENERAR)
5. El sistema guarda la propuesta con estado "Generada", con el cliente, el riesgo y las combinaciones tal como estaban al generarla. Si el cliente es nuevo, no se persiste todavía (REF CU-14 RN_7)
6. El sistema muestra la propuesta generada y ofrece enviarla al cliente (REF CU-14-Multicotizador_Enviar_Propuesta_por_WhatsApp)

*Flujos alternativos*

`3a. El PAS vuelve a elegir otra combinación (ramo masivo)`
3a.1. El PAS vuelve a la comparación de cotizaciones (REF CU 18)
3a.2. El sistema conserva el cliente y el riesgo cargados
3a.3. **IR A (1)**

`3b. El PAS corrige un dato antes de generar`
3b.1. El PAS vuelve a la carga del riesgo (REF CU 17 o CU 21) o a los datos del cliente (REF CU-10)
3b.2. El PAS corrige lo que haga falta
3b.3. Cambiar el cliente o los datos del riesgo invalida las cotizaciones obtenidas (REF CU 18 RN_10). El sistema vuelve a la comparación de cotizaciones y consulta de nuevo a las compañías
3b.4. El PAS elige de nuevo las combinaciones
3b.5. **IR A (1)**

`4a. El sistema no puede generar el PDF`
4a.1. Falla la generación del PDF
4a.2. El sistema informa el error y no guarda ninguna propuesta
4a.3. El PAS puede reintentar
4a.4. **IR A (3)**

*Postcondiciones*
1. Queda generada una propuesta en PDF con el cliente, el riesgo y la o las combinaciones compañía-cobertura elegidas, o la solicitud, según el ramo
2. La propuesta queda en estado "Generada", previo a enviarse (REF CU-14)
3. En la iteración 1 "En curso" es estado de sesión y no se persiste (REF CU-12 RN_1). Generar la propuesta no deja ningún registro de cotización que cambiar. Si ya había otra propuesta "Generada" de la misma cotización sin enviar, pasa a "Reemplazada" (RN_7)
4. Si el PAS no llegó a generar el PDF, la cotización sigue "En curso" con lo cargado hasta ese momento (REF CU-12)
5. No se contactó a ninguna compañía ni se emitió ninguna póliza

*Reglas de negocio asociadas*
RN_1: Solo se puede generar la propuesta si el ramo es masivo y el PAS eligió al menos una combinación compañía-cobertura (REF CU 18), o si es no masivo y la solicitud está completa (REF CU 21).
RN_2: La propuesta puede incluir más de una combinación compañía-cobertura, para que el cliente elija entre ellas.
RN_3: El riesgo y el cliente son datos de la cotización, no de la propuesta; generar la propuesta no los modifica (*ALT CORREGIR DATOS, 3b).
RN_4: Esta acción se audita: cotización, PAS y fecha de generación (REF CU 51).
RN_5: Generar la propuesta no la envía al cliente; el envío es un paso aparte (REF CU-14).
RN_6: El descuento aplicado, si lo hubo, queda reflejado en el precio de cada combinación de la propuesta (REF CU 20). La comisión no forma parte del precio ni figura en la propuesta (REF CU 19).
RN_7: Cada "Generar PDF" crea una propuesta nueva con su propio PDF, que no se modifica. Si había otra propuesta "Generada" de la misma cotización sin enviar, pasa a "Reemplazada". Una propuesta "Enviada" no se toca; reenviarla es de CU-14.
RN_8: Solo se genera la propuesta con precios vigentes. Si caducaron, el PAS vuelve a la comparación de cotizaciones (REF CU 18).
RN_9: El PAS puede agregar un comentario opcional que aparece en el PDF. El PDF usa una plantilla fija con el logo de HOM.

*Supuestos a confirmar*
SUP_1: Resuelto el 2026-12-17 (Yaco). Plantilla fija A4 con el logo de HOM, fecha de generación, nombre del PAS, cliente, riesgo, una fila por combinación con precio por mes y hora de cotización, comentario del PAS y la leyenda «HOM intermedia. La póliza la emite la compañía. Los precios están sujetos a su confirmación.». Sin comisión ni descuento. El logo es el de HOM, fijo, y no hay carga de logo por broker (decisión de Yaco, 2026-12-18). El comentario admite hasta 500 caracteres (confirmado el 2026-12-18).
SUP_2: Resuelto el 2026-12-17 (Yaco). Fuera de la iteración 1: el ramo no masivo no se cotiza (REF CU 21).
SUP_3: Resuelto el 2026-12-17 (Yaco). El PAS puede agregar un comentario opcional que aparece en el PDF. El resto es plantilla fija.
SUP_4: Abierto. No se define en este caso. Se decide junto con CU-15 SUP_1 y CU-14 SUP_5, porque corre desde "Enviada". Acá solo se guarda la fecha de generación y la hora de cada cotización.
SUP_5: Resuelto el 2026-12-17 (Yaco). Cada "Generar PDF" crea una propuesta nueva. La anterior sin enviar pasa a "Reemplazada" (RN_7).
SUP_6: Resuelto el 2026-11-26 (Yaco). En la iteración 1 el asegurado es el tomador (REF CU-10 SUP_4). Un solo bloque de cliente.
