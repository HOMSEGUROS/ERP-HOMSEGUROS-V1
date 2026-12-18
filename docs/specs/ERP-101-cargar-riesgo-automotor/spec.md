# Spec: Cargar el riesgo de Automotor (ERP-101)

| | |
|---|---|
| **US** | ERP-101 · https://garridomateosys.atlassian.net/browse/ERP-101 |
| **Épica** | Multicotizador (ERP-238, feature `F-multicotizador-auto`, ver `docs/specs/INDEX.md`) |
| **CU origen** | CU-17 `docs/casos-de-uso/PAS/multicotizador/masivo/automotor/CU-17-AUT-Multicotizador_Cargar_Riesgo.md` |
| **Tipo** | Pantalla/UI |
| **Estado** | Aprobada (2026-12-06) |
| **Autor** | Yaco con IA |
| **Revisor** | Yaco |
| **Fecha** | 2026-12-03 |
| **Figma** | Archivo `dqM3vmFc3i8F3FyKIqiXvD`. Wireframes en la página «Wireframes · PAS» (`17:2`) y alta fidelidad en «Alta fidelidad» (`1:5`). IDs en 4.2. |

## TL;DR

> **Actualizada por ERP-334 (2026-12-18).** La decodificación de patente, la etapa de patente y «Cambiar patente» se retiraron. Hoy el formulario es una sola pantalla con la patente como primer campo, validada solo en su formato, y no completa ningún dato del vehículo. Lo vigente está en `docs/specs/ERP-334-sacar-decodificador-patente/spec.md`. Donde este documento habla de decodificar, es historia y está marcado.

- Esta US agrega la pantalla donde el PAS carga el vehículo, entre «Datos del asegurado» (ERP-89) y la comparación (ERP-104).
- Sigue el criterio de aceptación de Jira, no el paso 7 del CU: «Calcular cotización» valida, guarda los datos en la cotización en curso y pasa a una pantalla provisoria. No se consulta a ninguna compañía (ERP-104 lo hace).
- La decodificación de patente es una interfaz con implementación de ejemplo (un vehículo fijo). Se cambia por el servicio real sin tocar las pantallas (SUP-1). *(Reemplazado por ERP-334, 2026-12-18: la decodificación se retiró y el servicio real no se hace)*
- Cambiar la patente después de decodificar pisa marca, modelo/línea y año con lo que decodifica la nueva patente, y conserva código postal, localidad, uso, GNC, 0 km y suma (SUP-2, regla cambiada el 2026-12-08). «Uso» es un solo campo (SUP-6). *(Reemplazado por ERP-334, 2026-12-18: no hay decodificación ni «Cambiar patente»; editar la patente no cambia otros datos)*
- El bloqueo por póliza vigente de otro PAS (CU-17 `2b`, RN_14) no entra acá: lo implementa ERP-306, que toca datos y seguridad (PA-3, resuelta).
- «Volver» abre «Datos del asegurado» con el cliente conservado. El CU-17 se corrigió en el mismo cambio (PA-2, resuelta).
- Los 28 frames de Figma están dibujados y Yaco los aprobó el 2026-12-04, con un cambio: un solo «Volver», el botón de abajo (PA-1, resuelta).

## 1. Contexto y objetivo

Hoy el flujo de cotizar termina en una pantalla provisoria «Cliente elegido» (ERP-87/89). Falta el paso del CU-17: cargar los datos del vehículo para poder comparar cotizaciones. La spec referencia el CU y no lo repite.

**Objetivo:** que el PAS, con un cliente ya asociado a una cotización de Automotor, cargue y valide los datos del vehículo, y que queden en la cotización en curso sin consultar a ninguna compañía.

## 2. Alcance

**Dentro:**
- Pantalla «Cargá el vehículo» en dos etapas dentro de una misma ruta: patente, y luego el formulario del vehículo. *(Reemplazado por ERP-334, 2026-12-18: es una sola pantalla con la patente como primer campo)*
- Validación de patente argentina (vieja o Mercosur), año, código postal y suma asegurada.
- ~~Decodificación de la patente detrás de una interfaz, con implementación de ejemplo.~~ *(Reemplazado por ERP-334, 2026-12-18: retirada)*
- Guardar los datos del vehículo en el estado de la cotización en curso (solo sesión, como en ERP-89).
- «Volver» descarta los datos del vehículo y conserva el cliente.
- Cambiar el destino de «Cotizar ahora», «Confirmar cliente» y «Usar este cliente» de ERP-89: pasan a la pantalla del vehículo.
- Reemplazar el contenido de la pantalla provisoria «próximo paso»: resume el cliente y el vehículo, y avisa que la comparación viene después.

**Fuera de alcance:**
- Consultar a las compañías y comparar (CU-18, ERP-104). El botón «Calcular cotización» no dispara ninguna consulta.
- Bloqueo por póliza vigente de otro PAS (CU-17 `2b`, RN_14, y `6.a`/`6.b`): ERP-306 (PA-3).
- Precarga desde una póliza vigente (CU-11, ERP-91): esta spec solo deja el formulario capaz de recibir datos iniciales.
- Hogar, Consorcio y Comercio (CU-17b, ERP-102).
- Guardar y retomar (CU-12, ERP-93) y el volver desde la comparación (CU-17 `4b`): se pospone hasta que exista ERP-104.
- Auditoría: cargar el riesgo no se audita (CU-17 RN_10).
- Servicio real de decodificación (padrón de vehículos) y cualquier migración de base. *(Reemplazado por ERP-334, 2026-12-18: ya no corresponde; ERP-323 se cerró por descarte)*

## 3. Componentes afectados

| Qué | Dónde | Cambio |
|---|---|---|
| Pantalla | `front/src/app/(app)/cotizar/vehiculo/page.tsx` | nueva; verifica la sesión como `proximo-paso/page.tsx` |
| Componente | `front/src/components/cotizar/cargar-vehiculo.tsx` | nuevo: etapa de patente y formulario | *(Reemplazado por ERP-334, 2026-12-18: una sola pantalla, sin etapas)*
| Estado | `front/src/lib/cotizar/estado.ts` | modificado: `vehiculo` en el estado y acciones `cargarVehiculo` y `quitarVehiculo` |
| Validaciones | `front/src/lib/cotizar/vehiculo.ts` | nuevo: tipos, normalización de patente y reglas de campo |
| Decodificación | `front/src/lib/cotizar/decodificador.ts`, `decodificador.ejemplo.ts`, `index.ts` | nuevos e `index.ts` modificado: interfaz `DecodificadorPatente`, implementación de ejemplo, punto único de entrada (mismo patrón que `ClientesRepo`) | *(Reemplazado por ERP-334, 2026-12-18: los tres archivos y el export se borraron)*
| Navegación de ERP-89 | `cliente-preseleccionado.tsx`, `formulario-cliente.tsx`, `lista-clientes.tsx` | modificados: el destino pasa de `/cotizar/proximo-paso` a `/cotizar/vehiculo` |
| Pantalla provisoria | `front/src/components/cotizar/proximo-paso.tsx` | modificado: resumen de cliente y vehículo |

No hay cambios de base de datos ni de Supabase. El acceso a la decodificación pasa solo por la interfaz de `front/src/lib/cotizar/` (regla de `CLAUDE.md`). *(Reemplazado por ERP-334, 2026-12-18: la decodificación se retiró.)*

## 4. Diseño

El estado de la cotización en curso suma el vehículo. Cada ramo tiene un solo riesgo, y el riesgo depende del cliente: cambiar de cliente o de ramo lo borra.

```ts
interface VehiculoCotizacion {
  patente: string;            // normalizada: mayúsculas, sin espacios
  marca: string;
  modelo: string;             // "modelo/línea" del CU
  anio: number;
  codigoPostal: string;
  localidad: string;
  uso: "particular" | "comercial";
  gnc: boolean;
  ceroKm: boolean;
  sumaAsegurada: number;      // en pesos
}
```

La validación ocurre una sola vez, en el formulario, que es donde entra el dato. `cargarVehiculo` recibe un vehículo ya validado y el reducer no lo vuelve a validar. El resultado del decodificador se acepta solo si trae marca, modelo y año completos; si no, cuenta como `null`. *(Reemplazado por ERP-334, 2026-12-18: ya no hay decodificador.)*

Transiciones del estado:
- `cargarVehiculo`: guarda el vehículo. Conserva ramo y cliente.
- `quitarVehiculo`: lo borra. Conserva ramo y cliente.
- `elegirCliente`, `quitarCliente` y `elegirRamo`: dejan `vehiculo` en `null`.

Decodificación (retirada por ERP-334, 2026-12-18; queda como historia):

```ts
interface VehiculoDecodificado { marca: string; modelo: string; anio: number }
interface DecodificadorPatente {
  decodificar(patente: string): Promise<VehiculoDecodificado | null>;
}
```

`null` significa que no se pudo decodificar. La implementación de ejemplo devuelve un vehículo fijo para cualquier patente válida (como el prototipo, `decodedRisk`). El servicio real se enchufa cambiando solo `index.ts`.

### 4.1 Flujo

1. Desde ERP-89 el PAS llega a `/cotizar/vehiculo` con ramo y cliente. Sin cliente, la pantalla vuelve a «Datos del asegurado» (igual que `proximo-paso`).
2. Etapa 1. Título «Cargá el vehículo». El PAS ingresa la patente y toca «Continuar». Si el formato no es válido, se marca el campo, se conserva lo escrito y no avanza (CU-17 `2a`). *(Reemplazado por ERP-334, 2026-12-18: no hay etapa 1 ni «Continuar»; la patente es el primer campo del formulario y se valida al tocar «Calcular cotización» (ERP-334 4.1))*
3. El sistema decodifica. Si devuelve datos, completa marca, modelo/línea y año; si devuelve `null` o falla, los deja vacíos y el flujo sigue igual (CU-17 `3a`). Una falla del decodificador no muestra error. *(Reemplazado por ERP-334, 2026-12-18: no se decodifica)*
4. Etapa 2. El PAS revisa y corrige marca, modelo/línea y año, y completa código postal, localidad, uso, GNC, 0 km y suma asegurada. *(Reemplazado por ERP-334, 2026-12-18: el orden vigente es Patente, Año, Vehículo, Uso y Suma, GNC y 0 km, Código postal y Localidad (ERP-334 4.2))*
5. «Calcular cotización» valida todos los campos. Si alguno es inválido, los marca todos, conserva lo escrito y no avanza (CU-17 `6a`).
6. Con todo válido, `cargarVehiculo` guarda los datos y navega a `/cotizar/proximo-paso`. No se llama a ninguna compañía.
7. «Volver» (en cualquiera de las etapas) ejecuta `quitarVehiculo`, descarta lo escrito y navega a `/cotizar/asegurado` («Datos del asegurado»), con el cliente conservado (PA-2).

Cambiar la patente en la etapa 2 (SUP-2): la etapa 2 muestra la patente con «Cambiar patente», que vuelve a la etapa 1. Al confirmar se decodifica de nuevo. La patente identifica al vehículo real, así que no se mezclan datos de dos autos: *(Reemplazado por ERP-334, 2026-12-18: no existe «Cambiar patente». La patente es un campo editable y editarla no cambia ningún otro dato; lo que sigue es historia)*

1. Si la patente cambió y la nueva decodifica, marca, modelo/línea y año se pisan siempre con lo decodificado, aunque el PAS los haya corregido.
2. Si la patente cambió y la nueva no decodifica, no se pisa ningún campo.
3. Si el PAS confirma la misma patente (tocó «Cambiar patente» y «Continuar» sin modificarla), se conservan también marca, modelo/línea y año que ya había corregido.

Código postal, localidad, uso, GNC, 0 km y suma asegurada se conservan siempre. La patente se compara normalizada (mayúsculas y sin espacios en los bordes). Al volver a la etapa 1, el campo muestra la patente actual.

### 4.2 Pantallas y estados

| Pantalla / componente | Estados | Mobile | Escritorio |
|---|---|---|---|
| Etapa 1, patente | inicial; patente inválida; decodificando (botón deshabilitado) | columna única | contenido de ancho fijo, como las pantallas de ERP-89 | *(Reemplazado por ERP-334, 2026-12-18: etapa eliminada)*
| Etapa 2, formulario | inicial con datos decodificados; inicial con campos vacíos (no decodificó); con errores de campo | columna única | contenido de ancho fijo | *(Reemplazado por ERP-334, 2026-12-18: estados vigentes en ERP-334 4.2)*
| Próximo paso (provisoria) | cliente y vehículo cargados | columna única | contenido de ancho fijo |

- Navegación de entrada: `/cotizar/asegurado` y sus pantallas hijas. De salida: `/cotizar/proximo-paso` y `/cotizar/asegurado` para «Volver».
- Validaciones (campo → regla → mensaje). Los mensajes coinciden con los frames de Figma:

| Campo | Regla | Mensaje |
|---|---|---|
| Patente | 3 letras y 3 números (vieja) o 2 letras, 3 números y 2 letras (Mercosur), sin distinguir mayúsculas; se recortan los espacios | "La patente no tiene un formato válido" |
| Marca | obligatoria | "Campo obligatorio" |
| Modelo/línea | obligatorio | "Campo obligatorio" |
| Año | 4 números entre 1980 y el año siguiente al actual | "Ingresá un año de 4 números entre 1980 y {año siguiente}" |
| Código postal | 4 números | "El código postal debe tener 4 números" |
| Localidad | obligatoria, texto libre, hasta 100 caracteres; se recortan los espacios (ERP-329) | "Campo obligatorio" |
| Suma asegurada | número mayor o igual a 100000 | "La suma asegurada mínima es $100.000" |
| Uso | desplegable con «Particular» y «Comercial»; «Particular» por defecto | sin mensaje |
| GNC, 0 km | interruptores, apagados por defecto | sin mensaje |

- Textos fijos: títulos «Cargá el vehículo» y «Cliente elegido», botones «Continuar», «Calcular cotización», «Volver» y «Cambiar patente». «Calcular cotización» es el texto del CU aunque en este corte no calcula; la pantalla provisoria lo aclara. *(Reemplazado por ERP-334, 2026-12-18: ya no existen «Continuar» ni «Cambiar patente»)*
- Placeholders de Figma: Patente «AAA111 o AA111AA»; Año y Código postal «4 números»; Localidad «Ej: Tandil»; Suma asegurada «Mínimo $100.000»; Marca «Ej: Fiat»; Modelo/línea «Ej: Cronos 1.3».
- Un solo «Volver», el botón de abajo. No hay enlace «‹ Volver» arriba del título (decisión de Yaco, 2026-12-04; el resto del flujo sí lo tiene).
- Pantalla provisoria, texto de Figma: título «Cliente elegido», nombre del cliente, resumen con Patente, Vehículo, Código postal, Localidad, Uso, GNC, 0 km y Suma asegurada, y la leyenda «Los datos del vehículo quedaron cargados. La comparación de cotizaciones viene en el próximo paso, que todavía no está disponible.»
- Referencia de diseño, archivo `dqM3vmFc3i8F3FyKIqiXvD`, base `https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/`, se agrega `?node-id=<id con guion>`. Secciones nuevas: wireframes mobile `171:2` y escritorio `172:2` (página `17:2`); alta fidelidad mobile `174:1460` y escritorio `175:1793` (página `1:5`). Frames, en el orden wireframe mobile, wireframe escritorio, alta fidelidad mobile y alta fidelidad escritorio:
  - Patente (inicial): `171:3`, `172:3`, `174:1461`, `175:1794` *(Reemplazado por ERP-334, 2026-12-18: frame borrado de Figma el 2026-12-17)*
  - Patente (inválida): `171:70`, `172:83`, `174:1535`, `175:1872` *(Reemplazado por ERP-334, 2026-12-18: frame borrado de Figma el 2026-12-17; lo reemplazan los frames de ERP-334 (`269:2` y `270:3871`))*
  - Patente (decodificando): `171:138`, `172:164`, `174:1609`, `175:1950` *(Reemplazado por ERP-334, 2026-12-18: frame borrado de Figma el 2026-12-17; lo reemplazan los frames de ERP-334 (`269:2` y `270:3871`))*
  - Datos decodificados: `171:205`, `172:244`, `174:1683`, `175:2028` *(Reemplazado por ERP-334, 2026-12-18: frame borrado de Figma el 2026-12-17; lo reemplazan los frames de ERP-334 (`269:2` y `270:3871`))*
  - Datos sin decodificar: `171:310`, `172:362`, `174:1800`, `175:2149` *(Reemplazado por ERP-334, 2026-12-18: frame borrado de Figma el 2026-12-17; lo reemplazan los frames de ERP-334 (`269:2` y `270:3871`))*
  - Errores de validación: `171:415`, `172:480`, `174:1917`, `175:2270` *(Reemplazado por ERP-334, 2026-12-18: frame borrado de Figma el 2026-12-17; lo reemplazan los frames de ERP-334 (`269:2` y `270:3871`))*
  - Próximo paso (provisoria): `171:525`, `172:603`, `174:2034`, `175:2391`
- Diferencias menores respecto del diseño: en el wireframe de escritorio el error del año ocupa dos líneas; en la alta fidelidad de escritorio el ícono de «Pendientes» sale en verde porque viene así del frame vecino `123:1591`. Los frames usan datos de ejemplo (vehículo del prototipo y cliente Andrés Molina).

## 5. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| RN-1 | Solo se carga el riesgo de una cotización de Automotor que ya tiene cliente asociado. | CU-17 RN_1, ERP-101 |
| RN-2 | La patente debe tener formato argentino (vieja o Mercosur). *(Actualizado por ERP-334: se valida al tocar «Calcular cotización», solo el formato, sin decodificar.)* | CU-17 RN_2 |
| RN-3 | La decodificación completa marca, modelo/línea y año; el PAS puede corregirlos. Si no decodifica, los completa a mano. *(Reemplazado por ERP-334: la patente no completa ningún dato; el vehículo se elige en el catálogo.)* *(Actualizado por ERP-333, historia: la decodificación precarga año y texto del buscador; el PAS elige la versión exacta desde el catálogo.)* | CU-17 RN_3, RN_4 |
| RN-4 | Año válido: 4 números, entre 1980 y el año siguiente al actual. | CU-17 RN_5 |
| RN-5 | Código postal válido: 4 números. | CU-17 RN_6 |
| RN-6 | Suma asegurada válida: mayor o igual a $100.000. *(Reemplazado por ERP-333: la suma asegurada es de solo lectura como referencia del catálogo y no la ingresa ni valida el PAS.)* | CU-17 RN_7 |
| RN-7 | No se consulta a ninguna compañía en este paso y el cliente no se modifica. | ERP-101, CU-17 postcondición 5 |
| RN-8 | Cargar el riesgo no se audita. | CU-17 RN_10 |
| RN-9 | «Volver» descarta patente y datos del vehículo y conserva el cliente. | ERP-101 |

## 6. Casos borde y manejo de errores

| Situación | Comportamiento esperado |
|---|---|
| Datos vacíos | Se marca cada campo obligatorio vacío y no se avanza. |
| Datos inválidos | Se marca cada campo inválido, se conserva lo escrito y no se avanza. |
| Usuario sin permiso | El rol de red no entra a `/cotizar` (ya lo resuelve el layout de ERP-87). |
| Sin cliente (acceso directo o recarga) | La pantalla vuelve a «Datos del asegurado». |
| Sin ramo (recarga a mitad del flujo) | Redirige a «Elegí la cobertura» (ya lo resuelve el layout). |
| Falla o timeout del decodificador | Igual que «no decodifica»: campos vacíos, flujo normal y sin mensaje de error. | *(Reemplazado por ERP-334, 2026-12-18: ya no existe)*
| Decodificación lenta | El botón «Continuar» queda deshabilitado mientras decodifica, para evitar el doble envío. | *(Reemplazado por ERP-334, 2026-12-18: ya no existe)*
| Doble toque en «Calcular cotización» | La segunda pulsación no repite la navegación. |
| Patente con minúsculas o espacios al borde | Se normaliza antes de validar y de decodificar. | *(ERP-334: se normaliza antes de validar.)*
| Cambiar la patente tras decodificar | Ver SUP-2 en 4.1. | *(Reemplazado por ERP-334, 2026-12-18: ya no existe)*

## 7. Criterios de aceptación verificables

- [ ] CA-1: Sin cliente asociado, `/cotizar/vehiculo` redirige a «Datos del asegurado» y no muestra el formulario.
- [ ] CA-2: Una patente con formato inválido marca el campo, conserva lo escrito y no pasa a la etapa 2. Acepta `AAA111` y `AA111AA`, con o sin minúsculas. *(Reemplazado por ERP-334, 2026-12-18: se marca al tocar «Calcular cotización», junto con los demás campos, y no avanza)*
- [ ] CA-3: Con patente válida, la etapa 2 muestra marca, modelo/línea y año decodificados, y el PAS puede cambiarlos. *(Actualizado por ERP-333: precarga año y texto del buscador; el PAS elige la versión exacta del catálogo.)* *(Reemplazado por ERP-334, 2026-12-18: la patente no completa ningún dato del vehículo)*
- [ ] CA-4: Si el decodificador devuelve `null` o falla, la etapa 2 muestra marca, modelo/línea y año vacíos, sin mensaje de error, y el flujo sigue. *(Actualizado por ERP-333: año y texto del buscador quedan vacíos para buscar en el catálogo.)* *(Reemplazado por ERP-334, 2026-12-18: criterio eliminado)*
- [ ] CA-5: Año fuera de 1980 al año siguiente al actual, o con menos o más de 4 números, se marca inválido y no avanza.
- [ ] CA-6: Código postal que no tiene 4 números se marca inválido y no avanza.
- [ ] CA-6b: Localidad vacía se marca «Campo obligatorio» y no avanza (ERP-329).
- [ ] CA-7: Suma asegurada menor a $100.000 se marca inválida y no avanza. $100.000 exactos es válida. *(Reemplazado por ERP-333: la suma asegurada se muestra de solo lectura como referencia del catálogo, sin ingreso ni mínimo obligatorio.)*
- [ ] CA-8: Con varios campos inválidos, «Calcular cotización» los marca a todos a la vez.
- [ ] CA-9: Con todo válido, los datos quedan en el estado de la cotización (patente normalizada, marca, modelo/línea, año, código postal, localidad, uso, GNC, 0 km y suma) y se navega a la pantalla provisoria, que muestra cliente y vehículo. *(Actualizado por ERP-333: en lugar de marca/modelo libres y suma obligatoria, se guardan `infoauto`, nombre de la versión y suma de referencia si está disponible.)*
- [ ] CA-10: No se llama a ninguna compañía ni a ninguna función de Supabase al cargar el riesgo, y el cliente de la cotización no cambia. *(Actualizado por ERP-333: el buscador consulta la Edge Function `vehiculos` para el catálogo; siguen sin lanzarse cotizaciones a las compañías antes de «Calcular cotización».)*
- [ ] CA-11: «Volver» deja `vehiculo` en `null`, conserva el cliente y navega a `/cotizar/asegurado`.
- [ ] CA-12: Cambiar la patente después de decodificar pisa marca, modelo/línea y año con lo que decodifica la nueva patente, y conserva código postal, localidad, uso, GNC, 0 km y suma. Si la nueva patente no decodifica, o es la misma, no se pisa ningún campo. *(Actualizado por ERP-333: al decodificar una patente nueva se pisan año y texto del buscador y se limpia la versión elegida, conservando el resto de los campos.)* *(Reemplazado por ERP-334, 2026-12-18: criterio eliminado; ahora editar la patente no cambia ningún otro dato (ERP-334 CA-5))*
- [ ] CA-13: «Uso» es un solo campo, con «Particular» por defecto.
- [ ] CA-14: Elegir otro cliente o cambiar de ramo borra el vehículo cargado.
- [ ] CA-15: «Cotizar ahora», «Confirmar cliente» y «Usar este cliente» llevan a `/cotizar/vehiculo`.
- [ ] CA-16: A 390, 768, 1024 y 1440 px la pantalla no scrollea en horizontal, y desde 1024 px se ve con el menú lateral.
- [ ] CA-17: Los datos del vehículo no se escriben en base ni en almacenamiento del navegador; recargar la pantalla los pierde.

## 8. Decisiones descartadas

| Alternativa | Por qué no |
|---|---|
| Que «Calcular cotización» consulte a las compañías, como dice el paso 7 del CU | El criterio de aceptación de Jira dice que no se consulta a ninguna en este paso. La consulta y la comparación son ERP-104. |
| Incluir el bloqueo por póliza vigente de otro PAS | Toca datos y seguridad (una función con permisos elevados) y tiene su propio ticket, ERP-306, con revisión independiente. |
| Dos pantallas con rutas separadas para patente y formulario | La etapa de patente es un solo campo y el flujo necesita conservar lo cargado al volver. Una ruta con dos etapas evita estado compartido entre páginas. |
| Reiniciar el formulario al cambiar la patente | Haría perder código postal, localidad, uso, GNC, 0 km y suma, que no dependen de la patente (SUP-2). |
| Conservar la marca, el modelo y el año que el PAS corrigió al cambiar de patente (primera decisión, 2026-12-03) | Mezclaría datos de dos vehículos distintos: la patente identifica al vehículo real (SUP-2, 2026-12-08). |
| Copiar el interruptor «Comercial» y el campo «Uso» del prototipo | Son el mismo dato. Se deja un solo campo (SUP-6). |
| Persistir el vehículo en base | Guardar y retomar (CU-12) está diferido; ERP-89 también deja la cotización solo en sesión. |
| Catálogo de marcas y modelos | No existe fuente de datos; marca y modelo/línea son texto. |

## 9. Supuestos

- [x] SUP-1: La decodificación queda simulada con un vehículo fijo, detrás de la interfaz `DecodificadorPatente` (CU-17 SUP_1) → *confirmado por: Yaco, 2026-12-03* *(Reemplazado por ERP-334, 2026-12-18: la decodificación se retiró)*
- [x] SUP-2: Cambiar la patente tras decodificar pisa marca, modelo/línea y año con lo decodificado (si la nueva decodifica y la patente cambió) y conserva código postal, uso, GNC, 0 km y suma (CU-17 SUP_2) → *confirmado por: Yaco, 2026-12-03; regla cambiada por Yaco el 2026-12-08 (antes conservaba lo corregido en marca, modelo y año)* *(Reemplazado por ERP-334, 2026-12-18: se retiró junto con la decodificación)*
- [x] SUP-3: Este corte pide solo los campos que lista el CU. Si una compañía exige más datos (por ejemplo la antigüedad de la licencia), se agrega cuando se conecte la consulta (CU-17 SUP_3) → *confirmado por: Yaco, 2026-12-03*
- [x] SUP-4: El código postal queda como dato del vehículo; no se usa para tarifa regional en este corte (CU-17 SUP_5) → *confirmado por: Yaco, 2026-12-03*. Desde ERP-329 el formulario pide además la localidad, y Mercantil sí tarifa por localidad (WIRE-REAL.md): en este corte solo se captura y se guarda en el estado, todavía no se envía a ninguna compañía.
- [x] SUP-5: «Uso» es un solo campo (CU-17 SUP_6) → *confirmado por: Yaco, 2026-12-03*
- [x] SUP-6: Los datos del vehículo viven solo en la sesión, como el cliente en ERP-89; no se persisten → *confirmado por: Yaco, 2026-12-03*
- [x] SUP-7: La patente se normaliza solo con recorte de espacios y mayúsculas. No se aceptan guiones ni espacios internos → *confirmado por: Yaco, 2026-12-03*
- [x] SUP-8: La suma asegurada se carga en pesos, como número entero de solo dígitos → *confirmado por: Yaco, 2026-12-03*
- [x] SUP-9: Marca y modelo/línea son texto libre porque no hay catálogo → *confirmado por: Yaco, 2026-12-03*
- [x] SUP-10: Si alguien abre la pantalla provisoria con cliente pero sin vehículo cargado (por ejemplo, tras elegir otro cliente), la pantalla lleva a `/cotizar/vehiculo`, igual que sin cliente lleva a «Datos del asegurado». El flujo normal no llega a ese caso → *confirmado por: Yaco, 2026-12-08*

## 10. Preguntas abiertas

- [x] PA-1: Faltaba el diseño de «Cargá el vehículo» en Figma. Un subagente dibujó los 28 frames (7 pantallas, wireframe y alta fidelidad, mobile y escritorio) con el sistema de diseño y los frames vecinos. Yaco los revisó y los aprobó con un cambio: se quita el enlace «‹ Volver» de arriba y queda solo el botón «Volver» de abajo → *decidió: Yaco, 2026-12-04*
- [x] PA-2: Destino de «Volver». El CU-17 `4a.2` mandaba a la pantalla 1 de `/cotizar` (todos los ramos), pero el criterio de Jira dice que se conserva el cliente, y elegir un ramo borra el cliente (ERP-87 RN-3). Se vuelve a «Datos del asegurado», que es la pantalla anterior y conserva el cliente. El CU-17 se corrigió en el mismo cambio (4a.2, postcondición 3 y RN_13) → *decidió: Yaco, 2026-12-03, siguiendo la recomendación*
- [x] PA-3: El bloqueo por póliza vigente de otro PAS (CU-17 `2b`, RN_14) queda en ERP-306 y ERP-101 no lo incluye. ERP-306 lo implementa sobre el paso de la patente de esta pantalla → *decidió: Yaco, 2026-12-03* *(ERP-334: el aviso aparece al completarse una patente válida; la consulta y si bloquea el cálculo los define ERP-306.)*

## 11. Historial de cambios

| Fecha | Cambio | Motivo | PR |
|---|---|---|---|
| 2026-12-03 | Versión inicial | Arranque de ERP-101 | |
| 2026-12-03 | Resueltas PA-2 y PA-3. CU-17 corregido (4a.2, postcondición 3, RN_13) | Decisión de Yaco | |
| 2026-12-04 | Resueltos SUP-6 a SUP-9 y PA-1. Se enlazan los 28 frames de Figma | Decisión de Yaco | |
| 2026-12-08 | SUP-2 y CA-12: al cambiar la patente y decodificar la nueva, marca, modelo/línea y año se pisan con lo decodificado; con la misma patente o sin decodificar no se pisa nada. Se actualizan el TL;DR, 4.1, CA-12, las alternativas descartadas y SUP-2 | Decisión de Yaco: la patente identifica al vehículo real y no se quieren mezclar datos de dos autos | |
| 2026-12-08 | ERP-329: el formulario pide «Localidad» (obligatoria, texto libre, hasta 100 caracteres) después de «Código postal». Se actualizan 4.1, tabla de validaciones, placeholders, resumen, CA-6b, CA-9, CA-12 y SUP-4. Los 16 frames de Figma ya la incluyen | Decisión de Yaco: la necesita Mercantil para cotizar (ERP-327) | |
| 2026-12-08 | Se agrega SUP-10 (supuesto): la pantalla provisoria sin vehículo cargado lleva a `/cotizar/vehiculo` | Caso no cubierto por la spec que apareció al implementar T-7; confirmado por Yaco el mismo día | |
| 2026-12-14 | ERP-333 (PA-3): anotaciones en RN-3, RN-6, CA-3, CA-4, CA-7, CA-9, CA-10 y CA-12 sobre el buscador conectado al catálogo (`vehiculos`, `infoauto` + nombre y suma asegurada de referencia de solo lectura, sin cotizaciones a compañías antes de «Calcular cotización») | Decisión de Yaco al aprobar PA-3 de ERP-333 | |
| 2026-12-18 | ERP-334: se retiran la decodificación, la etapa de patente y «Cambiar patente». Anotaciones en TL;DR, alcance, componentes, 4, 4.1, 4.2, Figma, RN-2, RN-3, casos borde, CA-2, CA-3, CA-4, CA-12, SUP-1, SUP-2 y PA-3. Los frames viejos se borraron de Figma | Decisión de Yaco: no hay servicio de decodificación y la patente pasa a ser un campo más | |
