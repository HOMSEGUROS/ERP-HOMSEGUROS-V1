## CU-13-Multicotizador_Armar_Propuesta_y_Generar_PDF
*Actor principal:* PAS
*Actor secundario:* Ninguno
*Precondiciones:* El PAS tiene una cotización con cliente y riesgo cargados, y ya eligió una o más cotizaciones para comparar (ramo masivo, REF CU 18) o ya cargó la solicitud (ramo no masivo, REF CU 21). Hay conexión.
*Disparador:* Terminar de armar la propuesta para el cliente

*Flujo principal*
1. El PAS selecciona "Armar propuesta", tras elegir una o más cotizaciones (ramo masivo, REF CU 18) o al terminar la solicitud (ramo no masivo, REF CU 21)
2. El sistema muestra el resumen de la propuesta: los datos del cliente y del tomador si son distintos, el riesgo cargado y cada combinación compañía-cobertura elegida con su precio, suma estimada y vigencia (ramo masivo), o la solicitud cargada (ramo no masivo). En ramo no masivo el PAS carga el precio antes de generar el PDF
3. El PAS revisa el resumen, puede escribir un comentario opcional para el cliente y selecciona "Generar PDF" (*ALT VOLVER A ELEGIR, *ALT CORREGIR DATOS, *ALT COMENTARIO DEMASIADO LARGO)
4. El sistema genera el PDF de la propuesta con los datos del resumen. Si el PAS escribió un comentario, el PDF lo muestra debajo de las opciones, con el título "Comentario de" y el nombre del PAS. Si lo dejó vacío, el PDF se genera sin ese bloque. Por el momento el PDF no lleva un apartado de condiciones (*ALT ERROR AL GENERAR)
5. El sistema guarda la propuesta con estado "Generada", asociada a la cotización y al cliente. Si esa cotización ya tenía una propuesta "Generada" que todavía no se envió, esa propuesta anterior pasa a "Reemplazada"
6. El sistema muestra la propuesta generada y ofrece enviarla al cliente (REF CU-14-Multicotizador_Enviar_Propuesta_por_WhatsApp) (*ALT VOLVER AL RESUMEN, *ALT PROPUESTA YA ENVIADA)

*Flujos alternativos*

`3a. El PAS vuelve a elegir otra combinación (ramo masivo)`
3a.1. El PAS vuelve a la comparación de cotizaciones (REF CU 18)
3a.2. El sistema conserva el cliente y el riesgo cargados
3a.3. **IR A (1)**

`3b. El PAS corrige un dato antes de generar`
3b.1. El PAS vuelve a la carga del riesgo (REF CU 17 o CU 21) o a los datos del cliente (REF CU-10)
3b.2. El PAS corrige lo que haga falta y vuelve al resumen
3b.3. **IR A (1)**

`3c. El comentario supera 500 caracteres`
3c.1. El sistema informa que el comentario supera el máximo y deja "Generar PDF" deshabilitado
3c.2. El PAS acorta el comentario
3c.3. **IR A (3)**

`4a. El sistema no puede generar el PDF`
4a.1. Falla la generación del PDF
4a.2. El sistema informa el error y no guarda ninguna propuesta
4a.3. El PAS puede reintentar
4a.4. **IR A (3)**

`6a. El PAS vuelve al resumen antes de enviar`
6a.1. La propuesta sigue "Generada" y todavía no se envió
6a.2. El PAS vuelve al resumen y puede tocar "Generar PDF" otra vez
6a.3. **IR A (3)**

`6b. La propuesta ya está Enviada`
6b.1. El sistema no regenera esa propuesta. El reenvío usa el mismo PDF (REF CU-14)
6b.2. Si hace falta otra oferta, el PAS inicia una cotización nueva (REF CU-09, CU-11)
6b.3. A los 30 días del envío, además, no se genera el PDF sin recotizar (REF RN_11)
6b.4. **FIN**

*Postcondiciones*
1. Queda generada una propuesta en PDF asociada a la cotización, con el cliente, el riesgo y la o las combinaciones elegidas, cada una con compañía, cobertura, precio, suma estimada y vigencia, o la solicitud con el precio que cargó el PAS, según el ramo. Si el PAS escribió un comentario, el PDF lo lleva debajo de las opciones. Si lo dejó vacío, el PDF no lleva ese bloque
2. La propuesta queda en estado "Generada", previo a enviarse (REF CU-14). Si había una propuesta "Generada" anterior de la misma cotización, todavía sin enviar, esa anterior queda "Reemplazada"
3. La cotización deja de estar "En curso" una vez generada la propuesta (REF CU-12)
4. Si el PAS no llegó a generar el PDF, la cotización sigue "En curso" con lo cargado hasta ese momento (REF CU-12)
5. No se contactó a ninguna compañía ni se emitió ninguna póliza

*Reglas de negocio asociadas*
RN_1: Solo se puede generar la propuesta si el ramo es masivo y el PAS eligió al menos una combinación compañía-cobertura (REF CU 18), o si es no masivo, la solicitud está completa (REF CU 21) y el PAS cargó el precio.
RN_2: La propuesta puede incluir más de una combinación compañía-cobertura, para que el cliente elija entre ellas.
RN_3: El riesgo y el cliente son datos de la cotización, no de la propuesta; generar la propuesta no los modifica (*ALT CORREGIR DATOS, 3b).
RN_4: Esta acción se audita: cotización, PAS y fecha de generación (REF CU 51).
RN_5: Generar la propuesta no la envía al cliente; el envío es un paso aparte (REF CU-14).
RN_6: El descuento aplicado, si lo hubo, queda reflejado en el precio de cada combinación de la propuesta (REF CU 20). La comisión no forma parte del precio ni figura en la propuesta (REF CU 19).
RN_7: Por el momento el PDF de la propuesta no lleva un apartado de condiciones.
RN_8: Por cada alternativa elegida, los datos de la aseguradora en el PDF son la compañía, la cobertura y la suma estimada.
RN_9: En ramo no masivo el PAS carga el precio antes de generar el PDF. Sin ese precio no se genera la propuesta.
RN_10: El PAS puede escribir un comentario opcional para el cliente en el resumen, antes de "Generar PDF". El comentario admite hasta 500 caracteres. Si se pasa, "Generar PDF" queda deshabilitado hasta acortarlo. Si el PAS lo escribe, el PDF lo muestra debajo de las opciones, con el título "Comentario de" y el nombre del PAS. Si lo deja vacío, el PDF se genera sin ese bloque. El resto de la plantilla no se edita: cliente, riesgo, combinaciones, precio, suma estimada y vigencia salen del resumen.
RN_11: Una propuesta enviada vence a los 30 días del envío, por las fluctuaciones de precios. Desde Pendientes, si pasaron 30 días, figura como Vencida. No se puede generar el PDF sin recotizar. El sistema conserva el PDF 90 días en Storage, contados desde el envío, para que el PAS pueda recotizar desde Pendientes (REF CU-14, CU-15, CU-05d).
RN_12: Reenviar usa el PDF y la propuesta ya generados. No vuelve a generar (REF CU-14 RN_6). Mientras la propuesta está "Generada" y todavía no se envió, el PAS puede volver al resumen y tocar "Generar PDF" otra vez. Cada generación exitosa crea una propuesta nueva en "Generada" y deja la anterior en "Reemplazada". Solo la "Generada" vigente se puede enviar. La "Reemplazada" no se envía y no tiene resultado (REF CU-14, CU-15). Si la generación falla, no se guarda nada. Después de "Enviada", esa propuesta no se regenera. Si hace falta otra oferta, el PAS inicia una cotización nueva (REF CU-09, CU-11).

*Supuestos a confirmar*
SUP_1: Resuelto. El PDF es A4 y lleva el logo de HOM Seguros, no el de una compañía particular; los datos del resumen del paso 2; la fecha de generación; y el nombre del PAS. Por cada alternativa elegida lleva compañía, cobertura, precio, suma estimada y vigencia. Por el momento no lleva un apartado de condiciones.
SUP_2: Resuelto. En ramo no masivo el PAS carga el precio antes de generar el PDF.
SUP_3: Resuelto. El PAS puede escribir un comentario opcional para el cliente en el resumen, antes de "Generar PDF". Si lo escribe, el PDF lo muestra debajo de las opciones, con el título "Comentario de" y el nombre del PAS. Si lo deja vacío, el PDF se genera sin ese bloque. El resto de la plantilla no se edita: cliente, riesgo, combinaciones, precio, suma estimada y vigencia salen del resumen. El comentario admite hasta 500 caracteres. Si se pasa, "Generar PDF" queda deshabilitado hasta acortarlo.
SUP_4: Resuelto. Una propuesta enviada vence a los 30 días del envío, por las fluctuaciones de precios. Desde Pendientes, si pasaron 30 días, figura como Vencida. No se puede generar el PDF sin recotizar. El sistema conserva el PDF 90 días en Storage, contados desde el envío, para que el PAS pueda recotizar desde Pendientes (REF CU-15, CU-05d).
SUP_5: Resuelto. Reenviar usa el PDF y la propuesta ya generados. No vuelve a generar. Mientras la propuesta está "Generada" y todavía no se envió, el PAS puede volver al resumen y tocar "Generar PDF" otra vez. Cada generación exitosa crea una propuesta nueva en "Generada" y deja la anterior en "Reemplazada". Solo la "Generada" vigente se puede enviar. La "Reemplazada" no se envía y no tiene resultado. Si la generación falla, no se guarda nada. Después de "Enviada", esa propuesta no se regenera. El reenvío usa el mismo PDF. Si hace falta otra oferta, el PAS inicia una cotización nueva. A los 30 días del envío, además, no se genera el PDF sin recotizar (REF RN_12, CU-14, CU-15).
SUP_6: Qué datos del tomador se piden cuando es distinto del asegurado, y en qué paso se cargan (REF CU-10-Multicotizador_Seleccionar_o_Crear_Cliente).
