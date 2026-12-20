# Spec: Sacar el decodificador de patente del formulario de Automotor (ERP-334)

| | |
|---|---|
| **US** | ERP-334 (Tarea) · https://garridomateosys.atlassian.net/browse/ERP-334 |
| **Épica** | Multicotizador (ERP-238, feature `F-multicotizador-auto`). Relacionada con ERP-101 (carga del riesgo), ERP-333 (buscador) y ERP-306 (bloqueo por póliza vigente) |
| **CU origen** | CU-17 `docs/casos-de-uso/PAS/multicotizador/masivo/automotor/CU-17-AUT-Multicotizador_Cargar_Riesgo.md` |
| **Tipo** | Pantalla/UI |
| **Estado** | Aprobada |
| **Autor** | Yaco con IA |
| **Revisor** | Yaco (aprobó el 2026-12-18) |
| **Fecha** | 2026-12-17 |
| **Figma** | Archivo `dqM3vmFc3i8F3FyKIqiXvD`. Secciones «ERP-334 · Cargá el vehículo (una etapa)»: wireframes `269:2` (página «Wireframes · PAS») y alta fidelidad `270:3871` (página «Alta fidelidad»). IDs por frame en 4.2. Dibujados y aprobados por Yaco el 2026-12-17 |

## TL;DR

- El decodificador de patente devuelve siempre «Chevrolet Onix 1.2 LT 2021». Se quita del flujo: la patente deja de completar nada.
- **Decisión de Yaco (2026-12-17): una sola etapa.** La patente pasa a ser el primer campo del formulario. Desaparecen la etapa «solo patente», el botón «Continuar», el estado «decodificando» y el enlace «Cambiar patente».
- **Orden de campos (pedido de Yaco, 2026-12-17):** los datos del vehículo arriba (patente, año, vehículo, uso, suma, GNC, 0 km) y la ubicación abajo (código postal y localidad). Hoy el código postal y la localidad están mezclados con los del vehículo.
- La patente se sigue validando con su formato argentino (vieja o Mercosur). Se valida solo el formato, junto con los demás campos al tocar «Calcular cotización»: no se comprueba que exista ni a quién pertenece (SUP-1, confirmado).
- Va después de ERP-333, que ya está mergeado: el PAS elige la versión en el buscador, así que el formulario no queda sin ayuda de carga.
- Se borran `DecodificadorPatente`, su implementación de ejemplo, `fusionarDecodificado`, `procesarPatente` y los tests y E2E asociados. Cambian CU-17 y las specs de ERP-101 y ERP-333.
- Riesgo: nivel 2 (`front/src/lib/cotizar/**`, `front/src/components/cotizar/**`, `front/e2e/**`, `docs/**`). Toca un flujo crítico, así que lleva E2E.
- No quedan preguntas abiertas: PA-1, PA-2 y PA-3 están resueltas y los supuestos confirmados. Falta la aprobación de la spec.

## 1. Contexto y objetivo

El decodificador de ERP-101 es una simulación a propósito (ERP-101 SUP-1). Mercantil no tiene un endpoint que dé el vehículo desde la patente, y el servicio real (ERP-323) no se definió. El PAS casi siempre corrige marca, modelo y año, y el dato falso puede llegar a cotizarse sin que se note. Con ERP-333 el PAS elige la versión exacta en el catálogo, así que la patente ya no ayuda a cargar nada. La spec referencia CU-17 y no lo repite.

**Objetivo:** que, con una patente válida, el formulario no complete ningún dato del vehículo, y que no quede código, interfaz ni test del decodificador.

## 2. Alcance

**Dentro:**
- Formulario de «Cargá el vehículo» en una sola etapa, con la patente como primer campo.
- Quitar la etapa de patente, «Continuar», el estado «decodificando» y «Cambiar patente».
- Quitar la precarga de año y texto del buscador desde la patente (ERP-333 SUP-3).
- Borrar `DecodificadorPatente`, `VehiculoDecodificado`, `DecodificadorPatenteEjemplo`, `decodificarPatente`, `procesarPatente`, `fusionarDecodificado` y el export `decodificador` de `index.ts`, con sus tests.
- Actualizar los tests de validación de patente y los E2E de ERP-101, ERP-330 y ERP-333.
- Actualizar CU-17, la spec de ERP-101 y la de ERP-333 donde mencionan la decodificación.

**Fuera de alcance:**
- Un servicio real de decodificación (ERP-323) y corregir año, modelo y vehículo contra la patente (ERP-328). Qué pasa con esos tickets está en el plan, como acción de Jira con confirmación.
- El bloqueo por póliza vigente de otro PAS (ERP-306). Su advertencia aparece cuando la patente se completa con formato válido (PA-2); la define ERP-306.
- Cambiar las reglas de formato de la patente (`PATENTE_VIEJA`, `PATENTE_MERCOSUR`). Comprobar que la patente exista o a quién pertenece: no hay un servicio para eso.
- Cambios en el buscador, la cascada o el valor de referencia de ERP-333.
- Cualquier cambio en Supabase, el hub o la base. No hay migraciones.

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Contenedor | `front/src/components/cotizar/cargar-vehiculo.tsx` | modificado: sin etapas, sin decodificación; se borran `VistaCargarVehiculo` y `ERROR_PATENTE` si nadie más los usa |
| Formulario | `front/src/components/cotizar/formulario-vehiculo.tsx` | modificado: campo `Patente` editable con error; nuevo orden de campos (4.2); se borran `onEditarPatente`, «Cambiar patente» y el parámetro de `valoresIniciales` |
| Validaciones | `front/src/lib/cotizar/vehiculo.ts` | modificado: la patente viaja con los demás valores del formulario; se borra `fusionarDecodificado` |
| Decodificación | `front/src/lib/cotizar/decodificador.ts`, `decodificador.ejemplo.ts`, `decodificador.test.ts` | borrados |
| Punto de entrada | `front/src/lib/cotizar/index.ts` | modificado: se borra el export `decodificador` |
| Tests | `cargar-vehiculo.test.tsx`, `formulario-vehiculo.test.tsx`, `vehiculo.test.ts` | modificados |
| E2E | `front/e2e/cotizar-vehiculo.spec.ts`, `cotizar-hub.spec.ts`, `buscador-vehiculo.spec.ts` | modificados |
| Documentos | CU-17, `docs/specs/ERP-101-cargar-riesgo-automotor/spec.md`, `docs/specs/ERP-333-buscador-vehiculo/spec.md`, `docs/casos-de-uso/lista-casos-de-uso-HOM-ERP.md` | modificados |

No hay pantallas nuevas ni rutas nuevas. La pantalla sigue en `/cotizar/vehiculo`. El acceso a datos sigue solo por las interfaces de `front/src/lib/`.

## 4. Diseño

La patente es un dato más del formulario y no condiciona a ningún otro. Antes, cambiar la patente podía pisar marca, modelo y año (ERP-101 SUP-2). Sin decodificación no hay nada que pisar, así que esa regla desaparece.

`DatosFormularioVehiculo` ya incluye `patente` y `validarVehiculo` ya la valida. El cambio es que el formulario la guarde junto con el resto de los valores, en lugar de tenerla aparte como «patente confirmada».

### 4.1 Flujo

1. Desde ERP-89 el PAS llega a `/cotizar/vehiculo` con ramo y cliente. Sin cliente, la pantalla vuelve a «Datos del asegurado» (ERP-101 CA-1, sin cambios).
2. El PAS ve el formulario completo, con todos los campos vacíos y «Particular» por defecto. No hay etapa previa.
3. El PAS completa, de arriba abajo, la patente, el año, la versión en el buscador (ERP-333), el uso, GNC y 0 km, y al final el código postal y la localidad.
4. «Calcular cotización» valida todos los campos a la vez, patente incluida. Si alguno es inválido, los marca todos, conserva lo escrito y no avanza.
5. Con todo válido, `cargarVehiculo` guarda los datos con la patente normalizada y navega a `/cotizar/resultado`, como hoy.
6. «Volver» descarta los datos y vuelve a «Datos del asegurado» con el cliente conservado, como hoy.
7. Con un vehículo ya cargado («Volver» desde «Comparar primas», ERP-104), el formulario abre con todos sus datos, la patente incluida y editable.

### 4.2 Pantallas y estados

| Pantalla / componente | Estados | Mobile | Escritorio |
|---|---|---|---|
| Formulario, campo Patente | vacío; con valor; con error de formato | columna única | contenido de 560 px |
| Formulario completo | los de ERP-333 (sin año, listo para escribir, buscando, con resultados, sin resultados, error de búsqueda, cascada, versión elegida) más patente vacía, completa o con error | columna única | contenido de 560 px |

Se fueron de Figma el 2026-12-17, por pedido de Yaco, los frames de ERP-101 que usaban la decodificación, en wireframe y alta fidelidad, mobile y escritorio (24 frames con sus títulos y notas): «Patente», «Patente (inválida)», «Patente (decodificando)», «Datos decodificados», «Datos sin decodificar» y «Errores de validación» de ERP-101. Quedan «Próximo paso (provisoria)» (`171:525`, `172:603`, `174:2034`, `175:2391`) y los frames de ERP-333.

- Navegación: no cambia.
- Validaciones (campo → regla → mensaje). Solo cambia dónde aparece el de la patente:

| Campo | Regla | Mensaje |
|---|---|---|
| Patente | 3 letras y 3 números (vieja) o 2 letras, 3 números y 2 letras (Mercosur), sin distinguir mayúsculas; se recortan los espacios | «La patente no tiene un formato válido» |

- Textos: etiqueta «Patente», placeholder «AAA111 o AA111AA» (los de la etapa 1 de ERP-101). Sin «Continuar» ni «Cambiar patente».
- Orden de los campos (pedido de Yaco, 2026-12-17): lo del vehículo arriba y la ubicación abajo, de arriba a abajo: Patente; Año; Vehículo (buscador); Uso y Suma asegurada (referencia), en una fila; GNC y 0 km; Código postal y Localidad, en una fila; botones. La patente ocupa el lugar donde hoy se muestra como texto. Antes: Patente, Año y Código postal, Vehículo, Localidad, Uso y Suma, GNC y 0 km. No hay títulos de sección nuevos (SUP-3).
- Referencia de diseño. 56 frames nuevos (14 estados por 4 variantes), dibujados el 2026-12-17 y aprobados por Yaco el mismo día. Están en las secciones «ERP-334 · Cargá el vehículo (una etapa)»: wireframes `269:2` y alta fidelidad `270:3871`. Base: `https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/?node-id=<id con guion>`.

| Estado | WF mobile | WF escritorio | AF mobile | AF escritorio |
|---|---|---|---|---|
| Formulario, patente vacía | `269:3` | `269:216` | `270:3872` | `270:3995` |
| Formulario, patente completa | `269:73` | `269:299` | `270:3912` | `270:4068` |
| Buscando | `284:6268` | `284:6343` | `284:3736` | `284:3802` |
| Con resultados | `284:6431` | `284:6514` | `284:3901` | `284:3975` |
| Sin resultados | `284:6610` | `284:6683` | `284:4082` | `284:4146` |
| Error de búsqueda | `284:6769` | `284:6843` | `284:4243` | `284:4307` |
| Cascada, marca | `284:6930` | `284:7034` | `284:4404` | `284:4490` |
| Cascada, modelo | `284:7151` | `284:7245` | `284:4609` | `284:4685` |
| Cascada, versión | `284:7352` | `284:7444` | `284:4794` | `284:4868` |
| Cascada, sin modelos para ese año | `284:7549` | `284:7631` | `284:4975` | `284:5039` |
| Versión elegida, valor cargando | `284:7726` | `284:7796` | `284:5136` | `284:5200` |
| Versión elegida, con valor | `284:7879` | `284:7949` | `284:5297` | `284:5361` |
| Versión elegida, valor no disponible | `284:8032` | `284:8102` | `284:5458` | `284:5522` |
| Errores de validación con patente | `269:143` | `269:382` | `270:3956` | `270:4145` |

  Todos tienen la Patente editable arriba y el orden de campos de este apartado. Siete frames mobile miden más de 844 px (de 864 a 920) porque con el orden nuevo los botones no entraban. En los estados con lista desplegada (buscando, con resultados, sin resultados, error de búsqueda y los pasos de la cascada) la lista tapa parte de los campos de abajo, como cualquier desplegable.
- Los 56 frames de ERP-333 que mostraban «Cambiar patente» y el orden viejo (secciones `234:2`, `234:1298`, `231:2419` y `233:3348`) se borraron de Figma el 2026-12-17, por pedido de Yaco. Los reemplazan los de arriba. Los IDs que citan el plan y la spec de ERP-333 ya no existen y se corrigen en T-4.

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | La patente debe tener formato argentino (vieja o Mercosur). Se valida al calcular, junto con los demás campos. Solo se valida el formato: no se comprueba que exista ni a quién pertenece, porque no hay un servicio que lo permita. | CU-17 RN_2 (cambia: ya no es «antes de decodificar») |
| RN-2 | El sistema no completa marca, modelo, año ni versión a partir de la patente. El PAS los carga con el buscador. | ERP-334 (reemplaza CU-17 RN_3 y RN_4) |
| RN-3 | La patente no condiciona ningún otro campo: editarla no cambia nada más. | ERP-334 (reemplaza ERP-101 SUP-2) |
| RN-4 | La patente se normaliza (mayúsculas, sin espacios en los bordes) al guardarla. | ERP-101 SUP-7, sin cambios |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Patente vacía | Se marca con el mensaje de formato junto con los demás campos inválidos y no se avanza. |
| Patente inválida | Igual: se marca, se conserva lo escrito y no se avanza. |
| Patente con minúsculas o espacios al borde | Se acepta y se guarda normalizada. |
| Editar la patente con una versión ya elegida | No cambia la versión, el valor ni ningún campo. |
| Volver desde «Comparar primas» | El formulario abre con la patente y el resto cargados, todo editable. |
| Doble toque en «Calcular cotización» | La segunda pulsación no repite la navegación (sin cambios). |
| Falla de servicio externo | No aplica: ya no hay llamada por la patente. |

## 7. Criterios de aceptación verificables

- [x] CA-1: Con una patente válida y el resto vacío, el formulario no completa año, vehículo, versión ni ningún otro campo.
- [x] CA-2: La patente es el primer campo del formulario y se edita ahí. Al abrir `/cotizar/vehiculo` con cliente se ve el formulario completo, sin etapa previa.
- [x] CA-3: La pantalla no tiene «Continuar», «Cambiar patente» ni estado «decodificando».
- [x] CA-4: Una patente inválida o vacía se marca con «La patente no tiene un formato válido» al tocar «Calcular cotización», junto con los demás campos inválidos, conserva lo escrito y no avanza. Se aceptan `AAA111` y `AA111AA`, con o sin minúsculas.
- [x] CA-5: Editar la patente no modifica ningún otro campo, incluida la versión elegida y el valor de referencia.
- [x] CA-6: Con todo válido, la patente normalizada queda en el estado de la cotización junto con el resto y se navega a `/cotizar/resultado`.
- [x] CA-7: Con un vehículo ya cargado, el formulario abre con la patente y los demás datos, editables.
- [x] CA-8: `grep -ri decodific front/src front/e2e` no devuelve resultados, y `index.ts` no exporta `decodificador`.
- [x] CA-9: Los tests unitarios, `typecheck`, `lint` y `build` pasan, y los E2E de cotizar pasan en escritorio y mobile. Los tests existentes que cambian se listan en el PR.
- [x] CA-10: A 390, 768, 1024 y 1440 px la pantalla no scrollea en horizontal (ERP-101 CA-16 sigue valiendo).
- [ ] CA-11: CU-17, la spec de ERP-101 y la de ERP-333 ya no describen la decodificación como vigente, y cada cambio queda anotado en su historial.
- [x] CA-12: El orden de los campos es: Patente, Año, Vehículo, Uso y Suma asegurada (referencia), GNC y 0 km, Código postal y Localidad, botones, y coincide con los frames de Figma. El código postal y la localidad quedan después de GNC y 0 km.

> Los criterios de ERP-101 que cambian (CA-2, CA-3, CA-4 y CA-12) se actualizan en su spec en la rebanada que cambia el código. Sus criterios en Jira ya se reescribieron (PA-3).

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Dos etapas, con «Continuar» que pasa a un formulario vacío | La etapa quedaría con un solo campo y sin función propia. «Cambiar patente» no tendría qué conservar. Decisión de Yaco, 2026-12-17. |
| Dejar la interfaz `DecodificadorPatente` por si llega ERP-323 | El ticket pide quitarla. Una interfaz sin uso se desactualiza; si aparece un servicio real se vuelve a crear. |
| Validar la patente al salir del campo | El formulario valida todo junto al calcular (ERP-101 CA-8). Una excepción para un campo cambiaría el comportamiento sin que el ticket lo pida. |
| Dejar el orden viejo de los campos | El código postal y la localidad quedaban entre los datos del vehículo. Pedido de Yaco, 2026-12-17. |
| Agregar títulos de sección («Vehículo», «Ubicación») para separar los grupos | El pedido es solo reordenar. Un texto nuevo es una decisión de diseño que nadie pidió (SUP-3). |
| Hacer este ticket antes de ERP-333 | Ya no aplica: ERP-333 está mergeado y aporta el buscador. |

## 9. Supuestos

- [x] SUP-1: La patente se valida al tocar «Calcular cotización», junto con los demás campos, y no al salir del campo ni al escribir. Se valida solo el formato, no que exista ni a quién pertenece → *confirmado por: Yaco, 2026-12-17*
- [x] SUP-2: El campo Patente ocupa el primer lugar del formulario, con la etiqueta y el placeholder de la etapa 1 de ERP-101 → *confirmado por: Yaco, 2026-12-17*
- [x] SUP-3: Los dos grupos se separan solo por su posición, sin títulos de sección ni línea divisoria → *confirmado por: Yaco, 2026-12-17*

## 10. Preguntas abiertas

- [x] PA-1: Los frames de ERP-333 mostraban la patente como texto con «Cambiar patente». Se redibujan los 44 estados restantes con la patente editable, junto con el reordenamiento de campos → *decidió: Yaco, 2026-12-17, siguiendo la recomendación*
- [x] PA-2: ERP-306. Decidió Yaco (2026-12-17): cuando el campo de patente se completa con un formato válido, se hace una consulta y, si corresponde, se muestra una advertencia. No bloquea. ERP-334 no implementa la consulta ni el texto de la advertencia: los define ERP-306, que consulta la base propia de pólizas. Esta spec solo deja dicho que el formulario es el lugar donde esa advertencia aparece y que el momento es «al completarse una patente válida», no «al tocar Continuar». CU-17 `2b` y RN_14 hablan de bloqueo: queda para ERP-306 decidir si la advertencia reemplaza al bloqueo o lo complementa al calcular.
- [x] PA-3: Los criterios de ERP-101 en Jira se reescribieron el 2026-12-17, a pedido de Yaco. Quedan: patente primer campo con validación solo de formato, y «la patente no completa ningún dato del vehículo». Se quitó el criterio de «no logra decodificar» y se actualizaron «Decisiones tomadas» y «Verificado». La historia sigue Finalizada.

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-17 | Versión inicial | Arranque de ERP-334. Decisión de Yaco: una sola etapa | |
| 2026-12-17 | Frames de ERP-334 dibujados y aprobados. Se borran de Figma los 24 frames de ERP-101 con decodificación. Se enlazan los IDs | Pedido de Yaco, para que Figma quede coherente con la spec | |
| 2026-12-17 | Orden de campos: lo del vehículo arriba, código postal y localidad abajo (4.1, 4.2, CA-12, SUP-3). PA-1 resuelta: se redibujan los 56 frames | Pedido de Yaco: el formulario estaba mezclado | |
| 2026-12-17 | Se enlazan los 56 frames de Figma y se marcan como obsoletos los 56 de ERP-333 | Conformidad de Yaco con los frames | |
| 2026-12-17 | Se borran de Figma los 56 frames de ERP-333 con «Cambiar patente». SUP-1 a SUP-3 confirmados; RN-1 aclara que solo se valida el formato | Pedido y confirmación de Yaco | |
| 2026-12-17 | PA-2: advertencia no bloqueante al completar una patente válida, a definir en ERP-306. PA-3: criterios de ERP-101 reescritos en Jira | Decisión de Yaco | |
| 2026-12-18 | Spec aprobada. El plan queda en una sola rebanada: se quita el límite de ~400 líneas, que ya no rige | Aprobación de Yaco | |
