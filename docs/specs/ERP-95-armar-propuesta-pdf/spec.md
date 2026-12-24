# Spec: Armar la propuesta y generar el PDF (ERP-95)

| | |
|---|---|
| **US** | ERP-95 · https://garridomateosys.atlassian.net/browse/ERP-95 |
| **Épica** | ERP-238 · Multicotizador |
| **CU origen** | CU-13 `docs/casos-de-uso/PAS/multicotizador/CU-13-Multicotizador_Armar_Propuesta_y_Generar_PDF.md` |
| **Tipo** | Pantalla/UI · Datos/backend |
| **Estado** | Borrador |
| **Autor** | Mateo Garrido con IA |
| **Revisor** | pendiente |
| **Fecha** | 2026-12-20 |
| **Figma** | Archivo `dqM3vmFc3i8F3FyKIqiXvD`. Los frames existen y las subtareas de diseño ERP-156 y ERP-159 siguen en Por hacer: esta spec no los da por aprobados. Wireframe móvil sección `290:2`, escritorio `293:4979`, PDF `297:2`. Alta fidelidad móvil `293:6373`, escritorio `295:3799`, PDF `297:3949`. |

## TL;DR

- Esta spec está en Borrador. No autoriza implementación, bucket, migración ni cambio de esquema.
- Mateo indicó el 2026-12-20 que los PDF generados se guardan en el Storage de Supabase. Esa decisión no está aplicada.
- Hoy el schema `storage` local existe, con 0 buckets, 0 objetos y 0 políticas. No hay tabla `propuesta` ni `cotizacion`. El front no usa Storage.
- Confirmado el 2026-12-20: el PDF es A4 y lleva los datos del resumen de CU-13 paso 2, la fecha de generación y el nombre del PAS. El logo es el de HOM Seguros, no el de una compañía particular, porque el PDF expone las alternativas elegidas, que pueden ser de distintas compañías (CU-13 RN_2). Por cada alternativa elegida lleva compañía, cobertura, precio, suma estimada y vigencia (CU-13 RN_8). Por el momento el PDF no lleva un apartado de condiciones (CU-13 RN_7). SUP-1 quedó cerrado.
- SUP-2 quedó cerrado el 2026-12-20: en ramo no masivo el PAS carga el precio antes de generar el PDF.
- SUP-3 quedó cerrado el 2026-12-21: el PAS puede escribir un comentario opcional para el cliente en el resumen, antes de "Generar PDF". Si lo escribe, el PDF lo muestra debajo de las opciones, con el título "Comentario de" y el nombre del PAS. Si lo deja vacío, el PDF se genera sin ese bloque. El resto de la plantilla no se edita. El comentario admite hasta 500 caracteres. Si se pasa, "Generar PDF" queda deshabilitado hasta acortarlo. La nota de Figma no aprueba los frames.
- SUP-4 quedó cerrado el 2026-12-21: una propuesta enviada vence a los 30 días del envío, por las fluctuaciones de precios. Desde Pendientes, si pasaron 30 días, figura como Vencida. No se puede generar el PDF sin recotizar. El sistema conserva el PDF 90 días en Storage, contados desde el envío, para que el PAS pueda recotizar desde Pendientes.
- SUP-5 quedó cerrado el 2026-12-21: reenviar usa el PDF y la propuesta ya generados. Mientras la propuesta está Generada y todavía no se envió, el PAS puede volver al resumen y generar otra vez. Cada generación exitosa crea una propuesta nueva en Generada y deja la anterior en Reemplazada. Solo la Generada vigente se puede enviar. Después de Enviada, esa propuesta no se regenera. CU-13 SUP_6 sigue abierto. Cuánto tiempo queda el PDF de una propuesta reemplazada sigue en ERP-369.
- CU-16 flujo 4a y la spec de ERP-100 todavía dicen que la propuesta no masiva se genera sin precio y que el PAS carga el importe al dar de alta. Esa contradicción no se corrigió en este cierre.
- El nombre del bucket, la ruta, el acceso público o privado y quién lee el PDF siguen abiertos. La conservación quedó en 90 días desde el envío.
- Riesgo de un cambio futuro de Storage o de esquema: nivel 3. Esta spec no lo ejecuta.

## 1. Contexto y objetivo

El PAS arma la propuesta con las cotizaciones elegidas y genera su PDF para presentársela al cliente. CU-13 describe ese paso. Generar el PDF no envía la propuesta: el envío es CU-14, ERP-98.

**Objetivo:** dejar escrito el diseño de armar la propuesta y generar el PDF, con la decisión de Storage ya dicha y con los huecos que impiden aprobar la spec.

## 2. Alcance

**Dentro:**

- El resumen de la propuesta y la acción Generar PDF, según CU-13.
- El guardado de la propuesta en estado Generada, asociada a la cotización y al cliente, cuando la generación sale bien. Si esa cotización ya tenía una propuesta Generada sin enviar, esa anterior pasa a Reemplazada.
- El fallo de generación: se informa el error, no se guarda propuesta y el PAS puede reintentar.
- La decisión de guardar los PDF generados en el Storage de Supabase.

**Fuera de alcance:**

- Enviar la propuesta por WhatsApp (CU-14, ERP-98).
- Marcar el resultado de la propuesta (CU-15, ERP-99).
- Registrar la póliza emitida (CU-16, ERP-100).
- Crear el bucket, las políticas, la tabla o el código. Eso espera spec Aprobada y plan Aprobado.
- Borrar propuestas huérfanas (ERP-369) y la firma de precios del hub (ERP-370).

## 3. Componentes afectados

Nada de esto está implementado. La lista describe el diseño pendiente, no un cambio hecho.

| Qué | Dónde | Cambio |
|---|---|---|
| Pantalla provisoria | `front/src/app/(app)/cotizar/propuesta/page.tsx` | Hoy muestra las cotizaciones elegidas hasta que exista ERP-95. No genera PDF. |
| Componente provisorio | `front/src/components/cotizar/propuesta-provisoria.tsx` | Pantalla provisoria de ERP-104. No es la propuesta de CU-13. |
| Storage | Supabase Storage | Destino confirmado para los PDF generados. No hay bucket. |
| Datos | esquema `public` | CU-13 pide guardar la propuesta Generada. No hay tabla `propuesta`. |

## 4. Diseño

### 4.1 Flujo

1. El PAS selecciona Armar propuesta (CU-13 paso 1).
2. El sistema muestra el resumen: cliente, tomador si es distinto, riesgo y cada combinación compañía-cobertura con precio, suma estimada y vigencia, o la solicitud del ramo no masivo. En ramo no masivo el PAS carga el precio antes de generar el PDF (CU-13 paso 2, RN_9).
3. El PAS revisa, puede escribir un comentario opcional para el cliente y selecciona Generar PDF (CU-13 paso 3, RN_10). Si el comentario supera 500 caracteres, Generar PDF queda deshabilitado hasta acortarlo (CU-13 flujo 3c).
4. El sistema genera el PDF A4 con el logo de HOM Seguros, los datos del resumen de CU-13 paso 2, la fecha de generación y el nombre del PAS (CU-13 paso 4). El PDF expone las alternativas elegidas, que pueden ser de distintas compañías (CU-13 RN_2). Por cada alternativa lleva compañía, cobertura, precio, suma estimada y vigencia (CU-13 RN_8). Si el PAS escribió un comentario, el PDF lo muestra debajo de las opciones, con el título "Comentario de" y el nombre del PAS. Si lo dejó vacío, el PDF se genera sin ese bloque (CU-13 RN_10). Por el momento el PDF no lleva un apartado de condiciones (CU-13 RN_7).
5. Si la generación sale bien, el PDF queda en el Storage de Supabase y la propuesta se guarda en estado Generada, asociada a la cotización y al cliente (CU-13 paso 5). Si esa cotización ya tenía una propuesta Generada sin enviar, esa anterior pasa a Reemplazada. Dónde se guarda esa fila sigue abierto: no hay tabla.
6. El sistema muestra la propuesta generada y ofrece enviarla (CU-13 paso 6, CU-14). El envío no forma parte de esta historia.
7. Si la generación falla, el sistema informa el error, no guarda propuesta y permite reintentar (CU-13 flujo 4a).
8. Mientras la propuesta sigue Generada y no se envió, el PAS puede volver al resumen y generar otra vez (CU-13 flujo 6a, RN_12). Después de Enviada, esa propuesta no se regenera (CU-13 flujo 6b).

Volver a elegir otra combinación conserva cliente y riesgo (CU-13 flujo 3a). Corregir datos vuelve a la carga del riesgo o del cliente (CU-13 flujo 3b). Generar la propuesta no modifica esos datos (CU-13 RN_3).

### 4.2 Pantallas y estados

Los frames existen. No están aprobados: ERP-156 y ERP-159 siguen en Por hacer.

| Pantalla / componente | Estados vistos en Figma | Comportamiento en mobile | Comportamiento en escritorio |
|---|---|---|---|
| Resumen de propuesta | Comentario vacío, comentario escrito, comentario con error, generando, error al generar, precios caducados, broker sin logo, precios cambiaron | Sección wireframe `290:2`, alta fidelidad `293:6373` | Sección wireframe `293:4979`, alta fidelidad `295:3799` |
| Propuesta generada | Generada | Frame wireframe `290:1137`, alta fidelidad `293:7520` | Frame wireframe `293:6233`, alta fidelidad `295:4995` |
| PDF | Completo; sin comentario y sin logo | No aplica: el PDF es A4 y el logo es el de HOM Seguros, no el de una compañía particular, confirmado el 2026-12-20 | Wireframe `297:3` y `297:59`; alta fidelidad `297:3950` y `297:4008`. Los frames siguen sin aprobación de ERP-156 y ERP-159. La variante sin logo no quedó confirmada. |

- Navegación de entrada: Armar propuesta, desde la comparación (CU-18) o desde la solicitud del ramo no masivo (CU-21). La ruta definitiva no está confirmada. Hoy `/cotizar/propuesta` es la pantalla provisoria de ERP-104.
- Navegación de salida: ofrecer el envío de CU-14. Esta spec no implementa ese envío.
- Validaciones de formulario: el comentario es opcional y admite hasta 500 caracteres (CU-13 RN_10). Si se pasa, el frame de error muestra el contador y Generar PDF queda deshabilitado. El texto visible en esos frames es «Superaste el máximo de 500 caracteres. Acortá el comentario para generar el PDF.» y el contador llega a 512/500. Ese texto no quedó fijado aparte de la confirmación de SUP-3. Los frames siguen sin aprobación.
- Referencia de diseño: archivo `dqM3vmFc3i8F3FyKIqiXvD`, secciones citadas arriba. Falta la aprobación humana de wireframe y de alta fidelidad.

### 4.3 Modelo de datos

| Entidad | Campos (tipo) | Relaciones | Notas |
|---|---|---|---|
| PDF generado | archivo PDF | asociado a la propuesta Generada | Se guarda en el Storage de Supabase. Bucket, ruta y acceso siguen abiertos. |
| Propuesta | estado Generada o Reemplazada | cotización y cliente (CU-13 paso 5) | La tabla no existe. Esta spec no define columnas. Reemplazada es la propuesta Generada anterior de la misma cotización, todavía sin enviar, cuando una generación nueva la deja atrás (CU-13 RN_12). |
| Cotización | identificador de la cotización | la propuesta se asocia a ella | La tabla `cotizacion` tampoco existe. Su alta quedó dicha en la spec de ERP-100 y no está aplicada. |

- Migraciones / datos iniciales: ninguna. No se crea bucket ni tabla desde esta spec.
- Datos mock vs. datos reales: la pantalla actual de `/cotizar/propuesta` usa la selección en memoria de la cotización. No hay PDF persistido.

### 4.4 Contratos

- Autenticación y permisos: solo el PAS opera esta pantalla. El aislamiento entre PAS del archivo en Storage sigue abierto.
- Servicios externos: ninguno en la generación. No se contacta a ninguna compañía ni se emite póliza (CU-13 postcondición 5).
- Formato de archivo: PDF A4. Lleva el logo de HOM Seguros, no el de una compañía particular, los datos del resumen de CU-13 paso 2, la fecha de generación y el nombre del PAS. Expone las alternativas elegidas, que pueden ser de distintas compañías. Por cada alternativa lleva compañía, cobertura, precio, suma estimada y vigencia. En ramo no masivo lleva la solicitud y el precio que cargó el PAS. Si el PAS escribió un comentario, el PDF lo muestra debajo de las opciones, con el título "Comentario de" y el nombre del PAS. Si lo dejó vacío, el PDF no lleva ese bloque. Por el momento no lleva un apartado de condiciones.
- Storage: el destino es Supabase Storage. `supabase/config.toml` tiene Storage habilitado y ningún bucket de propuestas configurado.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | Solo se puede generar la propuesta si el ramo es masivo y hay al menos una combinación elegida, o si es no masivo, la solicitud está completa y el PAS cargó el precio. | CU-13 RN_1 |
| RN-2 | La propuesta puede incluir más de una combinación compañía-cobertura. | CU-13 RN_2 |
| RN-3 | Generar la propuesta no modifica el riesgo ni el cliente. | CU-13 RN_3 |
| RN-4 | La acción se audita: cotización, PAS y fecha de generación. | CU-13 RN_4 |
| RN-5 | Generar la propuesta no la envía al cliente. | CU-13 RN_5 |
| RN-6 | El descuento aplicado queda reflejado en el precio de cada combinación. La comisión no figura en la propuesta. | CU-13 RN_6 |
| RN-7 | Si falla la generación, no se guarda ninguna propuesta y el PAS puede reintentar. | CU-13 flujo 4a |
| RN-8 | Los PDF generados se guardan en el Storage de Supabase. | Decisión de Mateo, 2026-12-20. No aplicada. |
| RN-9 | El PDF es A4 y lleva los datos del resumen de CU-13 paso 2, la fecha de generación y el nombre del PAS. | Confirmado por Mateo, 2026-12-20. |
| RN-10 | El logo del PDF es el de HOM Seguros, no el de una compañía particular. El PDF expone las alternativas elegidas, que pueden ser de distintas compañías. | Mateo, 2026-12-20. CU-13 RN_2. |
| RN-11 | Por el momento el PDF de la propuesta no lleva un apartado de condiciones. | Mateo, 2026-12-20. CU-13 RN_7. |
| RN-12 | Por cada alternativa elegida, los datos de la aseguradora en el PDF son la compañía, la cobertura y la suma estimada. | Mateo, 2026-12-20. CU-13 RN_8. |
| RN-13 | En ramo no masivo el PAS carga el precio antes de generar el PDF. Sin ese precio no se genera la propuesta. | Mateo, 2026-12-20. CU-13 RN_9. |
| RN-14 | El PAS puede escribir un comentario opcional para el cliente antes de Generar PDF. Admite hasta 500 caracteres. Si se pasa, Generar PDF queda deshabilitado hasta acortarlo. Si lo escribe, el PDF lo muestra debajo de las opciones, con el título "Comentario de" y el nombre del PAS. Si lo deja vacío, el PDF se genera sin ese bloque. El resto de la plantilla no se edita. | Mateo, 2026-12-21. CU-13 RN_10. |
| RN-15 | Una propuesta enviada vence a los 30 días del envío. Desde Pendientes, si pasaron 30 días, figura como Vencida. No se puede generar el PDF sin recotizar. El PDF se conserva 90 días en Storage desde el envío. | Mateo, 2026-12-21. CU-13 RN_11. |
| RN-16 | Reenviar usa el PDF y la propuesta ya generados. Mientras la propuesta está Generada y todavía no se envió, el PAS puede volver al resumen y generar otra vez. Cada generación exitosa crea una propuesta nueva en Generada y deja la anterior en Reemplazada. Solo la Generada vigente se puede enviar. La Reemplazada no se envía y no tiene resultado. Después de Enviada, esa propuesta no se regenera. | Mateo, 2026-12-21. CU-13 RN_12. |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Ramo masivo sin combinación elegida, o ramo no masivo con solicitud incompleta o sin el precio cargado por el PAS | No se genera la propuesta (CU-13 RN_1, RN_9). |
| Falla la generación del PDF | Se informa el error, no se guarda propuesta y el PAS puede reintentar (CU-13 flujo 4a). |
| El PAS vuelve a elegir o corrige datos | Se conserva cliente y riesgo; generar no los modifica (CU-13 flujos 3a y 3b, RN_3). |
| Usuario que no es PAS | No opera esta pantalla. El control concreto queda para el plan. |
| Falla el guardado en Storage después de generar el PDF | No está decidido. Queda en PA-2. CU-13 flujo 4a cubre el fallo de generación, no un fallo posterior de guardado. |
| El comentario supera 500 caracteres | Generar PDF queda deshabilitado hasta acortarlo (CU-13 flujo 3c, RN_10). |
| Volver a generar antes del envío | Si la propuesta sigue Generada y no se envió, el PAS puede volver al resumen y generar otra vez. La generación nueva queda Generada y la anterior pasa a Reemplazada (CU-13 RN_12). |
| Propuesta ya Enviada | No se regenera. El reenvío usa el mismo PDF. Si hace falta otra oferta, el PAS inicia una cotización nueva (CU-13 flujo 6b, CU-14 RN_6). |
| Pasaron 30 días desde el envío | Desde Pendientes figura como Vencida. No se genera el PDF sin recotizar. El PDF sigue en Storage hasta los 90 días desde el envío (RN-15). |

## 7. Criterios de aceptación verificables

Estos criterios salen de Jira ERP-95 y de CU-13. No están verificados: no hay implementación.

- [ ] CA-1: Al seleccionar Armar propuesta, el sistema muestra el resumen de CU-13 paso 2.
- [ ] CA-2: No se genera la propuesta si el ramo masivo no tiene combinación elegida, o si el ramo no masivo no tiene la solicitud completa o el PAS no cargó el precio.
- [ ] CA-3: La propuesta puede incluir más de una combinación compañía-cobertura.
- [ ] CA-4: Al seleccionar Generar PDF, el sistema genera el PDF y guarda la propuesta en estado Generada, asociada a la cotización y al cliente.
- [ ] CA-5: Si falla la generación, el sistema informa el error, no guarda ninguna propuesta y permite reintentar.
- [ ] CA-6: Desde el resumen el PAS puede volver a elegir otra combinación o corregir datos, y generar no modifica esos datos.
- [ ] CA-7: El descuento queda reflejado en el precio. La comisión no figura en la propuesta.
- [ ] CA-8: Generar la propuesta no la envía. Después de generarla, el sistema ofrece enviarla (CU-14).
- [ ] CA-9: La acción se audita con cotización, PAS y fecha de generación. No se contacta a ninguna compañía ni se emite póliza.
- [ ] CA-10: El PDF generado queda guardado en el Storage de Supabase y se conserva 90 días desde el envío. El bucket, la ruta y el permiso de lectura siguen abiertos, así que este criterio todavía no se puede dar por cerrado.
- [ ] CA-11: El PDF es A4 y muestra el logo de HOM Seguros, no el de una compañía particular, los datos del resumen de CU-13 paso 2, la fecha de generación y el nombre del PAS. Si hay varias combinaciones elegidas, de distintas compañías, el PDF las expone. Por cada alternativa muestra compañía, cobertura, precio, suma estimada y vigencia. Por el momento el PDF no muestra un apartado de condiciones.
- [ ] CA-12: El PAS puede escribir un comentario opcional de hasta 500 caracteres antes de Generar PDF. Si lo escribe, el PDF lo muestra debajo de las opciones, con el título "Comentario de" y el nombre del PAS. Si lo deja vacío, el PDF se genera sin ese bloque. Si supera 500 caracteres, Generar PDF queda deshabilitado hasta acortarlo.
- [ ] CA-13: A los 30 días del envío, si no hubo Dar de alta ni Lead, desde Pendientes la propuesta figura como Vencida y no se genera el PDF sin recotizar. El PDF se conserva 90 días en Storage desde el envío.
- [ ] CA-14: Si la propuesta sigue Generada y no se envió, volver a generar crea una propuesta nueva en Generada y deja la anterior en Reemplazada. Solo la Generada vigente se puede enviar. Después de Enviada, esa propuesta no se regenera y el reenvío usa el mismo PDF.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Dejar el PDF solo en el navegador o en la pantalla provisoria | Mateo indicó que los PDF generados se guardan en el Storage de Supabase. |
| Tomar la nota de Figma como cierre de SUP_1 y SUP_3 | La nota del frame no aprueba el diseño. SUP-1 y SUP-3 se cerraron por confirmación de Mateo, no por esa nota. |
| Dejar el PDF como plantilla fija, sin comentario | Mateo confirmó el 2026-12-21 el comentario opcional de CU-13 SUP_3. |
| Usar el logo de una compañía particular en el PDF de la propuesta | Mateo decidió el 2026-12-20 que el logo es el de HOM Seguros, porque el PDF expone alternativas de distintas compañías. |
| Regenerar el PDF de una propuesta ya Enviada | Mateo confirmó el 2026-12-21 que después de Enviada esa propuesta no se regenera. El reenvío usa el mismo PDF. |

## 9. Supuestos

- [x] SUP-1: Qué formato y datos exactos lleva el PDF (logo de HOM Seguros, datos de la aseguradora, condiciones, vigencia de la cotización). Confirmado el 2026-12-20: PDF A4 con el logo de HOM Seguros, no el de una compañía particular, los datos del resumen de CU-13 paso 2, la fecha de generación y el nombre del PAS. Por cada alternativa elegida lleva compañía, cobertura, precio, suma estimada y vigencia. Por el momento el PDF no lleva un apartado de condiciones. → *confirmado por: Mateo, 2026-12-20*
- [x] SUP-2: Si la propuesta de un ramo no masivo se genera sin precio, a la espera de que la compañía cotice, o si el PAS carga un precio a mano antes de generarla. Confirmado el 2026-12-20: en ramo no masivo el PAS carga el precio antes de generar el PDF. → *confirmado por: Mateo, 2026-12-20*
- [x] SUP-3: Si el PAS puede agregar un comentario al PDF o si es una plantilla fija sin edición. Confirmado el 2026-12-21: el PAS puede escribir un comentario opcional para el cliente en el resumen, antes de "Generar PDF". Si lo escribe, el PDF lo muestra debajo de las opciones, con el título "Comentario de" y el nombre del PAS. Si lo deja vacío, el PDF se genera sin ese bloque. El resto de la plantilla no se edita: cliente, riesgo, combinaciones, precio, suma estimada y vigencia salen del resumen. El comentario admite hasta 500 caracteres. Si se pasa, "Generar PDF" queda deshabilitado hasta acortarlo. → *confirmado por: Mateo, 2026-12-21*
- [x] SUP-4: Cuánto tiempo queda vigente una propuesta generada antes de vencer. Confirmado el 2026-12-21: una propuesta enviada vence a los 30 días del envío, por las fluctuaciones de precios. Desde Pendientes, si pasaron 30 días, figura como Vencida. No se puede generar el PDF sin recotizar. El sistema conserva el PDF 90 días en Storage, contados desde el envío, para que el PAS pueda recotizar desde Pendientes. → *confirmado por: Mateo, 2026-12-21*
- [x] SUP-5: Si se puede volver a generar el PDF de una propuesta ya generada o si cada Generar crea una propuesta nueva. Confirmado el 2026-12-21: reenviar usa el PDF y la propuesta ya generados. Mientras la propuesta está Generada y todavía no se envió, el PAS puede volver al resumen y tocar Generar PDF otra vez. Cada generación exitosa crea una propuesta nueva en Generada y deja la anterior en Reemplazada. Solo la Generada vigente se puede enviar. La Reemplazada no se envía y no tiene resultado. Si la generación falla, no se guarda nada. Después de Enviada, esa propuesta no se regenera. Si hace falta otra oferta, el PAS inicia una cotización nueva. A los 30 días del envío, además, no se genera el PDF sin recotizar. → *confirmado por: Mateo, 2026-12-21*
- [ ] SUP-6: Qué datos del tomador se piden cuando es distinto del asegurado, y en qué paso se cargan. → *confirmado por: ___*

## 10. Preguntas abiertas

- [ ] PA-1: Nombre del bucket, ruta del objeto, si el bucket es público o privado y qué PAS puede leer el PDF. La conservación quedó decidida el 2026-12-21: 90 días desde el envío. → *respuesta / quién decide: retención, Mateo, 2026-12-21; el resto sigue abierto*
- [ ] PA-2: Si el PDF se genera y el guardado en Storage falla, ¿se trata igual que CU-13 flujo 4a (no se guarda la propuesta y se puede reintentar)? → *respuesta / quién decide: ___*
- [ ] PA-3: En qué tabla queda la propuesta Generada, y con qué identificador, dado que hoy no existen `propuesta` ni `cotizacion`. → *respuesta / quién decide: ___*
- [ ] PA-4: ¿Mateo aprueba los frames de ERP-95 ya dibujados, o hay que corregirlos antes de cerrar ERP-156 y ERP-159? → *respuesta / quién decide: ___*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-20 | Versión inicial en Borrador | Registrar que los PDF generados van al Storage de Supabase, sin implementar | |
| 2026-12-20 | SUP-1 parcial | Mateo confirmó el PDF A4 con los datos del resumen, la fecha de generación y el nombre del PAS. El logo sigue abierto. | |
| 2026-12-20 | Logo del broker | Registro anterior de esa decisión. Quedó reemplazado por la fila siguiente: el logo es el de HOM Seguros. | |
| 2026-12-20 | Logo de HOM Seguros | Mateo pidió dejar la documentación consistente: en ese PDF va el logo de HOM Seguros, no el de las compañías particulares. | |
| 2026-12-20 | Sin apartado de condiciones | Mateo indicó que en CU-13 no habrá un apartado de condiciones por el momento. SUP-1 sigue abierto por los datos de la aseguradora. | |
| 2026-12-20 | SUP-1 cerrado | Mateo confirmó que los datos de la aseguradora son compañía, cobertura y suma por cada alternativa. | |
| 2026-12-20 | SUP-2 cerrado | Mateo confirmó que en ramo no masivo el PAS carga el precio antes de generar el PDF. CU-16 flujo 4a sigue diciendo lo contrario y no se editó. | |
| 2026-12-20 | Suma estimada | Mateo confirmó que en el PDF la suma figura como suma estimada. | |
| 2026-12-21 | SUP-3 cerrado | Mateo confirmó el comentario opcional del PAS, de hasta 500 caracteres, visible en el PDF debajo de las opciones. La spec sigue en Borrador. | |
| 2026-12-21 | SUP-4 cerrado | Mateo confirmó 30 días de vigencia desde el envío, Vencida en Pendientes, sin generar PDF sin recotizar, y 90 días de conservación del PDF en Storage. La spec sigue en Borrador. | |
| 2026-12-21 | SUP-5 cerrado | Mateo confirmó que reenviar no regenera, que un Generar nuevo antes del envío deja la propuesta anterior en Reemplazada, y que una propuesta Enviada no se regenera. La spec sigue en Borrador. | |
