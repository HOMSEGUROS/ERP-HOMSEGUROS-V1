# Plan: Cargar el riesgo de Automotor (ERP-101)

| | |
|---|---|
| **Spec** | [`spec.md`](spec.md) (aprobada el 2026-12-06) |
| **US** | ERP-101 |
| **Estado** | Aprobado (2026-12-06) |
| **Autor** | Yaco con IA |
| **Revisor** | Yaco |

## TL;DR

> **Actualizado por ERP-334 (2026-12-18).** La decodificación, la etapa de patente y «Cambiar patente» se retiraron; las tareas y frames de abajo que las nombran son historia. Lo vigente está en `docs/specs/ERP-334-sacar-decodificador-patente/`.

- Cinco rebanadas (PR), todas de front. No hay migración, ni Supabase, ni dependencias nuevas.
- Orden: 1) estado y validaciones, 2) decodificador y etapa de patente, 3) formulario del vehículo, 4) cambiar la patente, 5) conectar el flujo de ERP-89 y la pantalla provisoria. *(Reemplazado por ERP-334, 2026-12-18: retirado)*
- Las rebanadas 2 a 4 crean la pantalla `/cotizar/vehiculo`, pero ningún enlace llega a ella. Solo la 5 la expone al PAS. Por eso la 5 espera tu revisión antes del merge.
- Ninguna rebanada toca datos, seguridad, API pública ni CI, así que ninguna es crítica. El bloqueo por póliza vigente queda en ERP-306.
- La 5 cambia los destinos de tres componentes de ERP-89 y sus tests. Esos tests se actualizan por CA-15 y el PR lo avisa.
- El decodificador de ejemplo siempre devuelve datos, así que «no decodificó» (CA-4) se prueba con un doble en tests y no se puede ver en la app. *(Reemplazado por ERP-334, 2026-12-18: retirado)*
- Spec y plan pueden ir en el mismo PR: la spec no tiene supuestos ni preguntas abiertas y no toca arquitectura ni datos.
- Los tamaños de las rebanadas son estimaciones mías (inferido), no medidas.

## 1. Resumen del enfoque

Primero la lógica pura, porque es lo que más se prueba y lo que los componentes consumen: estado de la cotización y validaciones. Después la pantalla de adentro hacia afuera, etapa por etapa, sin enlaces que lleguen a ella. Al final se conecta el flujo existente, que es el único cambio visible para el PAS y el único que toca código de ERP-89.

## 2. Antes de empezar

- [x] Spec en estado `Aprobada`, sin supuestos ni preguntas abiertas (aprobada por Yaco el 2026-12-06, PR #40).
- [x] ERP-101 en curso en Jira (2026-12-03).
- [x] ERP-89 mergeado en `main` (PR #37). Su código es la base: `estado.ts`, `ClientesRepo`, `proximo-paso`.
- [x] Consistencia con Figma: los 28 frames existen y los aprobaste (2026-12-04). Ver 3.1.
- [ ] Antes de cada rebanada con rutas (2, 3, 5): leer la guía de Next en `front/node_modules/next/dist/docs/` (regla de `CLAUDE.md`).
- [ ] Una rama y un worktree por rebanada, desde `origin/main` (ver sección 3). La rama `erp-101-cargar-riesgo-automotor` es solo de spec y plan.

### 2.1 Figma por tarea de front

Archivo `dqM3vmFc3i8F3FyKIqiXvD`, base `https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/`, con `?node-id=<id con guion>`. Orden de IDs: wireframe mobile, wireframe escritorio, alta fidelidad mobile, alta fidelidad escritorio. Se implementa la alta fidelidad.

| Tarea | Frames |
|---|---|
| T-4 Etapa de patente | Patente (inicial) `171:3`, `172:3`, `174:1461`, `175:1794`. Patente (inválida) `171:70`, `172:83`, `174:1535`, `175:1872`. Patente (decodificando) `171:138`, `172:164`, `174:1609`, `175:1950` | *(Reemplazado por ERP-334, 2026-12-18: frames borrados de Figma el 2026-12-17; los reemplazan los de ERP-334 (`269:2` y `270:3871`))*
| T-5 Formulario del vehículo | Datos decodificados `171:205`, `172:244`, `174:1683`, `175:2028`. Datos sin decodificar `171:310`, `172:362`, `174:1800`, `175:2149`. Errores de validación `171:415`, `172:480`, `174:1917`, `175:2270` | *(Reemplazado por ERP-334, 2026-12-18: frames «Datos decodificados» y «Datos sin decodificar» borrados de Figma el 2026-12-17)*
| T-6 Cambiar patente | Los frames de la etapa 2 (enlace «Cambiar patente») y los de la etapa 1 |
| T-7 Pantalla provisoria | Próximo paso (provisoria) `171:525`, `172:603`, `174:2034`, `175:2391` |

Estados sin frame, y qué se hace:
- Falla o timeout del decodificador. Usa el frame «Datos sin decodificar». *(Reemplazado por ERP-334, 2026-12-18: ya no existe)*
- Redirección sin cliente o sin ramo. No es una pantalla.
- Doble toque en «Calcular cotización». No cambia lo visible.

Antes de ejecutar cada rebanada de front se repite la confirmación contra Figma, por si el diseño cambió después de 2026-12-04.

## 3. Rebanadas (PRs)

> Cada rebanada es un PR, un slice vertical verificable y mergeable por sí solo, con su verificación. Una rama y un worktree por rebanada, desde `origin/main`.

| # | Rama | Tareas | Líneas (inferido) | Depende de | Crítica (ítem) | Espera tu revisión |
|---|---|---|---|---|---|---|
| 1 | `erp-101-vehiculo-estado` | T-1, T-2 | ~300 | n/a | no | no |
| 2 | `erp-101-vehiculo-patente` | T-3, T-4 | ~330 | 1 | no | no |
| 3 | `erp-101-vehiculo-formulario` | T-5 | ~380 | 2 | no | no |
| 4 | `erp-101-vehiculo-cambiar-patente` | T-6 | ~200 | 3 | no | no |
| 5 | `erp-101-vehiculo-conectar-flujo` | T-7 | ~220 | 3 y 4 | no | sí |

Grafo. 1 → 2 → 3 → 4 → 5, y 5 también depende de 3. No hay rebanadas independientes en paralelo: todas tocan el mismo componente o su estado. Las 1 a 4 se pueden mergear sin cambiar nada para el PAS, porque ningún enlace llega a `/cotizar/vehiculo`. La regla de fusión de la patente (T-6) está en la rebanada 4 para que la 3 quede con un solo objetivo verificable.

Verificación común a las cinco, antes de abrir el PR (`docs/politica-de-merges.md`): `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build`, todos en `front/`. No hay verificación de rendimiento (n/a): ninguna rebanada carga datos ni listas largas.

## 4. Tareas

### Fase 1 – Lógica

- [ ] **T-1 – Definir el vehículo y sus validaciones** (rebanada 1)
  - **Qué:** tipo `VehiculoCotizacion`, `normalizarPatente` (recorte y mayúsculas), validación de patente vieja y Mercosur, y `validarVehiculo` que devuelve un mensaje por campo inválido. Recibe el año actual por parámetro para que el test no dependa del reloj.
  - **Archivos:** `front/src/lib/cotizar/vehiculo.ts` (nuevo), `front/src/lib/cotizar/vehiculo.test.ts` (nuevo)
  - **Depende de:** n/a
  - **Cubre:** CA-2, CA-5, CA-6, CA-7, CA-8, SUP-7, SUP-8
  - **Verificación:** unit. `AAA111`, `AA111AA` y `aa111aa` son válidas. `AA 111 AA`, `AAA-111` y `AB12C` son inválidas. Año 1979 y 2028 inválidos con año actual 2026, 1980 y 2027 válidos. Código postal `123` y `12345` inválidos. Suma 99999 inválida, 100000 válida y `1.500.000` inválida. Con todos los campos inválidos devuelve un mensaje por campo.

- [ ] **T-2 – Sumar el vehículo al estado de la cotización** (rebanada 1)
  - **Qué:** campo `vehiculo` en `EstadoCotizacion`, acciones `cargarVehiculo` y `quitarVehiculo`, y que `elegirCliente`, `quitarCliente` y `elegirRamo` dejen `vehiculo` en `null`.
  - **Archivos:** `front/src/lib/cotizar/estado.ts` (modificar), `front/src/lib/cotizar/estado.test.ts` (modificar: se agregan casos, no se cambian los existentes)
  - **Depende de:** T-1
  - **Cubre:** CA-9 (parte del estado), CA-11, CA-14, CA-17
  - **Verificación:** unit. `cargarVehiculo` conserva ramo y cliente. `quitarVehiculo` deja el cliente. `elegirCliente`, `quitarCliente` y `elegirRamo` limpian el vehículo. Los tests existentes de ERP-89 pasan sin cambios. Un grep confirma que `estado.ts` no importa nada de almacenamiento ni de Supabase.

### Fase 2 – Pantalla

- [x] **T-3 – Crear la interfaz del decodificador de patente** (rebanada 2) *(Reemplazado por ERP-334, 2026-12-18: el módulo se borró)*
  - **Qué:** interfaz `DecodificadorPatente`, implementación de ejemplo con un vehículo fijo y punto único de entrada. Acepta el resultado solo si trae marca, modelo y año completos; si no, devuelve `null`.
  - **Archivos:** `front/src/lib/cotizar/decodificador.ts` (nuevo), `front/src/lib/cotizar/decodificador.ejemplo.ts` (nuevo), `front/src/lib/cotizar/decodificador.test.ts` (nuevo), `front/src/lib/cotizar/index.ts` (modificar: se agrega la exportación)
  - **Depende de:** T-1
  - **Cubre:** CA-3, CA-4 (lado de la lógica), SUP-1
  - **Verificación:** unit. El ejemplo devuelve el vehículo fijo para una patente válida. Un resultado incompleto cuenta como `null`. `clientesRepo` sigue exportándose igual.

- [x] **T-4 – Armar la ruta y la etapa de patente** (rebanada 2) *(Reemplazado por ERP-334, 2026-12-18: la etapa de patente se eliminó.)*
  - **Qué:** `/cotizar/vehiculo` con verificación de sesión como `proximo-paso/page.tsx`, redirección a `/cotizar/asegurado` si no hay cliente, campo Patente, validación de formato, «Continuar» deshabilitado mientras decodifica, y «Volver» que ejecuta `quitarVehiculo` y navega a `/cotizar/asegurado`. Al decodificar, pasa a la etapa 2 con los datos o vacíos; la etapa 2 queda como marcador hasta la rebanada 3.
  - **Archivos:** `front/src/app/(app)/cotizar/vehiculo/page.tsx` (nuevo), `front/src/components/cotizar/cargar-vehiculo.tsx` (nuevo), `front/src/components/cotizar/cargar-vehiculo.test.tsx` (nuevo)
  - **Depende de:** T-2, T-3
  - **Cubre:** CA-1, CA-2, CA-3 (paso de etapa), CA-4 (paso de etapa), CA-11
  - **Verificación:** unit con un doble del decodificador para los casos `null` y falla. Live: con el servidor de desarrollo y un usuario PAS de prueba del seed, entrar a `/cotizar/vehiculo` sin cliente lleva a `/cotizar/asegurado`. Con cliente cargado, `ab12c` muestra «La patente no tiene un formato válido» y conserva lo escrito, y `aa111aa` pasa a la etapa 2. «Continuar» queda deshabilitado mientras la promesa del doble está pendiente.

- [x] **T-5 – Armar el formulario del vehículo** (rebanada 3)
  - **Qué:** etapa 2 con Marca, Modelo/línea, Año, Código postal, Uso (desplegable, «Particular» por defecto), GNC, 0 km y Suma asegurada. Precarga lo decodificado o deja vacío, valida con `validarVehiculo`, marca todos los errores a la vez, y «Calcular cotización» ejecuta `cargarVehiculo` y navega a `/cotizar/proximo-paso` una sola vez. No llama a compañías ni a Supabase.
  - **Archivos:** `front/src/components/cotizar/cargar-vehiculo.tsx` (modificar), `front/src/components/cotizar/cargar-vehiculo.test.tsx` (modificar)
  - **Depende de:** T-4
  - **Cubre:** CA-3, CA-4, CA-5, CA-6, CA-7, CA-8, CA-9, CA-10, CA-13, CA-16, CA-17
  - **Verificación:** unit. Con datos válidos el estado queda con la patente normalizada y todos los campos, y la navegación ocurre una vez aun con doble clic. Con el decodificador en `null` los tres campos aparecen vacíos y sin error. `fetch` no se llama. Live a 390, 768, 1024 y 1440 px: sin scroll horizontal, y la pantalla coincide con los frames de 2.1. Las capturas se comparan con la alta fidelidad.

- [x] **T-6 – Cambiar la patente sin perder lo corregido** (rebanada 4) *(Reemplazado por ERP-334, 2026-12-18: «Cambiar patente» se eliminó.)*
  - **Qué:** enlace «Cambiar patente» que vuelve a la etapa 1. Al confirmar: si la patente cambió y la nueva decodifica, marca, modelo/línea y año se pisan con lo decodificado; si no decodifica, o es la misma patente, no se pisa nada. Código postal, uso, GNC, 0 km y suma se conservan siempre. La regla es una función pura que recibe si la patente cambió (se compara la normalizada con la ya confirmada).
  - **Archivos:** `front/src/lib/cotizar/vehiculo.ts` (modificar: función de fusión), `front/src/lib/cotizar/vehiculo.test.ts` (modificar), `front/src/components/cotizar/cargar-vehiculo.tsx` (modificar), `front/src/components/cotizar/cargar-vehiculo.test.tsx` (modificar)
  - **Depende de:** T-5
  - **Cubre:** CA-12, SUP-2
  - **Verificación:** unit de la función de fusión: patente que cambió y decodifica pisa los tres campos aunque estén corregidos; sin decodificar no pisa nada; misma patente conserva lo corregido; el resto se conserva siempre. E2E: corregir marca, modelo y año, cambiar la patente y confirmar que vuelven a lo decodificado y que el código postal, la suma, el uso y los interruptores siguen; confirmar la misma patente y ver que lo corregido sigue.

### Fase 3 – Conexión con el flujo

- [x] **T-7 – Conectar ERP-89 y completar la pantalla provisoria** (rebanada 5)
  - **Qué:** «Cotizar ahora», «Confirmar cliente» y «Usar este cliente» navegan a `/cotizar/vehiculo`. La pantalla `proximo-paso` muestra título «Cliente elegido», el cliente, el resumen del vehículo y la leyenda de Figma. Se actualizan los tests de ERP-89 que esperaban `/cotizar/proximo-paso`.
  - **Archivos:** `front/src/components/cotizar/cliente-preseleccionado.tsx`, `front/src/components/cotizar/formulario-cliente.tsx`, `front/src/components/cotizar/lista-clientes.tsx`, `front/src/components/cotizar/proximo-paso.tsx` (modificar) y sus tests (modificar)
  - **Depende de:** T-5, T-6
  - **Cubre:** CA-9, CA-14, CA-15, CA-16
  - **Verificación:** unit. Los tres componentes navegan a `/cotizar/vehiculo`. La provisoria muestra los 7 datos del vehículo con cliente y vehículo cargados. Live, recorrido completo con un usuario PAS: ramo → cliente nuevo → vehículo → provisoria, y el mismo recorrido con cliente existente y con cliente preseleccionado. «Volver» desde el vehículo deja el cliente, y elegir otro cliente borra el vehículo. A 390, 768, 1024 y 1440 px sin scroll horizontal. El PR avisa los tests de ERP-89 que cambiaron y por qué.

## 5. Trazabilidad con la spec

| Criterio de la spec | Tareas |
|---|---|
| CA-1 | T-4 |
| CA-2 | T-1, T-4 |
| CA-3 | T-3, T-4, T-5 |
| CA-4 | T-3, T-4, T-5 |
| CA-5 | T-1, T-5 |
| CA-6 | T-1, T-5 |
| CA-7 | T-1, T-5 |
| CA-8 | T-1, T-5 |
| CA-9 | T-2, T-5, T-7 |
| CA-10 | T-5 |
| CA-11 | T-2, T-4 |
| CA-12 | T-6 |
| CA-13 | T-5 |
| CA-14 | T-2, T-7 |
| CA-15 | T-7 |
| CA-16 | T-5, T-7 |
| CA-17 | T-2, T-5 |

## 6. Riesgos y puntos de atención

| Riesgo | Mitigación / cómo detectarlo |
|---|---|
| `estado.ts` y `cotizacion-provider.tsx` los usan las pantallas de ERP-89. | T-2 solo agrega. Los tests existentes deben pasar sin editarse. Un cambio en ellos se avisa en el PR. |
| La rebanada 5 cambia tests de ERP-89. | El cambio viene de CA-15. El PR lista cada test y su motivo. No se debilita ninguna aserción. |
| El decodificador de ejemplo siempre devuelve datos. | El camino «no decodifica» se prueba con un doble. La rebanada 2 lo dice en su PR para que nadie lo busque en la app. | *(Reemplazado por ERP-334, 2026-12-18: ya no existe)*
| El año válido depende del reloj. | `validarVehiculo` recibe el año actual por parámetro. Los tests fijan 2026. |
| Las rebanadas 2 a 4 crean una pantalla alcanzable por URL aunque esté incompleta. | Ningún enlace llega hasta la rebanada 5. Es un riesgo bajo y se anota en cada PR. |
| La versión de Next cambia respecto de lo conocido (`middleware` es `proxy`). | Leer la guía antes de escribir la ruta. Copiar la verificación de sesión de `proximo-paso/page.tsx`. |
| La spec dice «Calcular cotización» aunque no calcula. | El texto sale del CU. La provisoria lo aclara. ERP-104 conecta la consulta. |

## 7. Validación final

- [ ] `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores en cada rebanada
- [ ] Los 17 criterios de aceptación de la spec recorridos y marcados
- [ ] El recorrido completo de la rebanada 5 hecho con un usuario PAS
- [ ] Spec actualizada si el diseño cambió durante la implementación
- [ ] PR de cada rebanada abierto con la plantilla `.github/pull_request_template.md`, que enlaza ERP-101, la spec y este plan
- [ ] Jira: ERP-101 pasa a En revisión al abrir el primer PR y a Finalizado con los criterios verificados; la subtarea `[Diseño] Spec` pasa a Finalizado al mergear la spec
- [ ] Tras el merge de cada rebanada: aviso para eliminar el worktree y la rama (con confirmación)

## 8. Bitácora de ejecución

| Fecha | Tarea | Nota |
|---|---|---|
| 2026-12-04 | Plan | Versión inicial, escrita sobre la spec sin pendientes |
| 2026-12-06 | Aprobación | Spec y plan aprobados por Yaco al mergear el PR #40 |
| 2026-12-06 | T-2 | Desvío. El plan decía que los tests de ERP-89 pasarían sin cambios. No fue así: con `vehiculo` obligatorio en `EstadoCotizacion`, 4 aserciones de `estado.test.ts` y 8 fixtures de 4 archivos de test dejaron de compilar o de pasar. Se les agregó `vehiculo: null`, sin cambiar lo que verifican. Archivos extra tocados: `cliente-preseleccionado.test.tsx`, `datos-asegurado.test.tsx`, `proximo-paso.test.tsx` |
| 2026-12-06 | T-3 | Se agregó `procesarPatente` en `decodificador.ts`, que no figuraba en el plan: reúne la validación de formato, la normalización y la decodificación en una función pura que se prueba con un doble |
| 2026-12-06 | Rebanada 2 | Se parte en dos PR apilados porque T-3 y T-4 son objetivos verificables distintos (el límite de ~400 líneas que regía entonces ya no existe): `erp-101-vehiculo-decodificador` (T-3) y `erp-101-vehiculo-patente` (T-4, apilada sobre la primera) |
| 2026-12-06 | T-4 | El repo no tiene testing-library ni jsdom, así que las pruebas del componente son de vista pura (`VistaCargarVehiculo`, `renderToStaticMarkup`) y la lógica de «Continuar» está en `procesarPatente` (T-3). El comportamiento en el navegador se probó en vivo con Playwright contra el servidor de desarrollo, mobile y escritorio |
| 2026-12-06 | T-5 | Se agregó `resolverFormularioVehiculo` en `vehiculo.ts` (valida todo a la vez y arma el `VehiculoCotizacion`), el componente `Interruptor` en `components/ui/` para GNC y 0 km, y el archivo `formulario-vehiculo.tsx`, que no figuraban en la lista de archivos del plan. La etapa 2 salió de `cargar-vehiculo.tsx` para no pasar de ~250 líneas por archivo |
| 2026-12-06 | T-5 | La suma asegurada se muestra tal como se escribe, sin separador de miles (Figma muestra «50.000»). La spec define el campo como solo dígitos; el formato con puntos queda como mejora aparte |
| 2026-12-06 | T-5 | Se agregó `front/e2e/cotizar-vehiculo.spec.ts` (primer test E2E del repo): CA-1, 2, 3, 5 a 10, en escritorio y mobile. El plan no pedía E2E porque este flujo no figuraba como crítico; se agrega a pedido de Yaco |
| 2026-12-07 | T-6 | Los valores del formulario pasaron de `FormularioVehiculo` al contenedor `CargarVehiculo`, porque el formulario se desmonta al volver a la etapa 1 y perdería lo corregido. `FormularioVehiculo` quedó controlado y `EtapaVehiculo` dejó de exportarse |
| 2026-12-07 | T-6 | Al tocar «Cambiar patente», la etapa 1 abre con la patente actual escrita. Figma no dibuja ese estado (reutiliza el de patente inicial); se tomó por simplicidad y queda para confirmar con Yaco |
| 2026-12-08 | T-5 y T-7 | ERP-329 agrega el campo «Localidad» al formulario (`vehiculo.ts`, `formulario-vehiculo.tsx`) y su fila al resumen provisorio (`proximo-paso.tsx`). Se ejecutó en el PR de ERP-329, no en una rebanada de este plan |
| 2026-12-08 | T-6 | Cambió la regla por decisión de Yaco (SUP-2 y CA-12 de la spec): al cambiar la patente y decodificar la nueva, marca, modelo/línea y año se pisan siempre; sin decodificar o con la misma patente no se pisa nada. `fusionarDecodificado` quedó más simple (recibe si la patente cambió) y se eliminó el estado `decodificado` del contenedor, que solo servía de referencia a la regla anterior |
| 2026-12-08 | T-6 | El E2E ahora sí observa el pisado, porque el decodificador de ejemplo devuelve Chevrolet Onix 1.2 LT 2021 para cualquier patente. Se agregó la variable `E2E_SLOWMO` a `playwright.config.ts` para grabar los videos más lentos; sin la variable no hay demora y el CI no cambia |
| 2026-12-08 | T-7 | El plan decía que se actualizaban los tests de ERP-89 que esperaban `/cotizar/proximo-paso`. Ninguno lo hacía: los tres componentes se prueban con `push: vi.fn()` y sin DOM, así que no verifican el destino. Solo se reescribió `proximo-paso.test.tsx`. El destino de los 4 botones se cubre con E2E por clics reales |
| 2026-12-08 | T-7 | El E2E dejó de llegar a `/cotizar/vehiculo` con el router del cliente: ahora llega por el camino del PAS (ramo, cliente, vehículo). Se agregaron pruebas de CA-9, 11, 14, 15, 16 y 17 |
| 2026-12-08 | T-7 | Caso no previsto en la spec: provisoria con cliente y sin vehículo. Se redirige a `/cotizar/vehiculo` y se anota como SUP-10 (confirmado por Yaco el 2026-12-08) |
| 2026-12-08 | T-7 | `Dato` de `cliente-preseleccionado.tsx` pasó a exportarse para reusarlo en el resumen del vehículo; `NOMBRE_USO` y `formatearSumaAsegurada` van en `vehiculo.ts`. La suma se muestra con puntos de miles solo en el resumen (`$ 18.400.000`, como Figma); el formulario sigue pidiendo solo dígitos |
| 2026-12-18 | ERP-334 | Se retiran el decodificador, la etapa de patente y «Cambiar patente». Se anotan las tareas y los frames de Figma afectados. Los frames viejos se borraron de Figma el 2026-12-17. |
