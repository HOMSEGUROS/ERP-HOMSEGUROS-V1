# Guía de desarrollo Spec-Driven – ERP HOM Seguros

Cómo usamos **specs** y **planes** para diseñar antes de implementar, con la IA haciendo el borrador y nosotros revisando. Complementa la [guía de Jira](guia-jira.md).

Para redactar una spec o un plan, partí de la plantilla correspondiente en `docs/templates/` y guardá el resultado en `docs/specs/ERP-<n>-<slug>/`.
- [`templates/template-spec.md`](templates/template-spec.md)
- [`templates/template-plan.md`](templates/template-plan.md)

## Idea central

Separar el **qué**, el **cómo** y el **en qué orden**:

| Artefacto | Responde | Contenido | Lo escribe | Lo aprueba |
|---|---|---|---|---|
| **CU / US** | *Qué* y *para qué* | Valor de negocio, flujos y criterios de aceptación | Humano | Humano |
| **Spec** | *Cómo* (diseño) | Solución técnica: componentes, contratos, datos, errores | IA (borrador) | Humano |
| **Plan** | *En qué orden* | Tareas chicas, verificables, con archivos y dependencias | IA (borrador) | Humano |
| **Código + tests** | La implementación | Cumple la spec, sigue el plan | IA | Humano (PR) |

```
CU / US ──► Spec ──► Plan ──► Implementación ──► Validación
 (qué)     (cómo)   (orden)    (código)           (contra criterios)
            ▲          ▲
            └── aprobación humana del diseño y del plan ──┘
```

La spec **no** repite el CU: lo referencia. El plan **no** redefine el diseño: lo ejecuta. Si al planificar se descubre que falta una decisión de diseño, se vuelve a la spec.

## Por qué lo hacemos

- **Separa el qué del cómo.** Evita que el diseño se improvise mientras se programa.
- **Le da contexto a la IA.** Un agente con una spec aprobada genera código mucho más fiel que uno con un pedido suelto.
- **Permite revisión barata.** Corregir un párrafo de la spec cuesta mucho menos que corregir código ya escrito.
- **Hace visible el diseño.** La spec es una subtarea estimable, asignable y con estado en Jira.

## Política de uso

### Qué hace la IA y qué hacemos nosotros

| La IA | Nosotros |
|---|---|
| Lee el CU, la US y el código existente | Elegimos qué se ataca y con qué alcance |
| Redacta el borrador de spec y de plan | Decidimos las cuestiones de diseño que la IA deja abiertas |
| Marca supuestos y preguntas abiertas | Respondemos las preguntas y corregimos los supuestos |
| Completa la rebanada aprobada | Revisamos cada PR contra la spec |
| Propone actualizar la spec si el código se desvía | Aprobamos o rechazamos el cambio de diseño |

**Regla de oro:** la IA propone, un humano aprueba. La persona que aprueba la spec o el plan lee el documento entero. El código se revisa según el riesgo.

### Reglas

1. **No se implementa sin spec aprobada** cuando la spec es obligatoria (ver [¿Cuándo hace falta?](#cuándo-hace-falta-una-spec)).
2. **No se implementa sin plan aprobado** si lo exige la tabla o el trabajo tiene más de ~3 tareas. En los demás casos rige la tabla.
3. **La IA no inventa lo que no sabe.** Todo dato que no esté en el CU, la US, el código o la conversación va en *Supuestos* o *Preguntas abiertas*, nunca redactado como hecho. Si hay un supuesto sin resolver, la spec no pasa a Aprobada.
4. **El revisor no es el autor del prompt.** Si lo generó una persona, lo revisa la otra. Con dos personas, esto es un cruce simple y vale la pena respetarlo.
5. **Aprobar = leer, no hojear.** Quien aprueba confirma que entiende cada decisión de la spec y que los criterios de aceptación son testeables.
6. **La spec manda sobre el código.** Si el código y la spec discrepan, o se corrige el código o se actualiza la spec en el mismo PR. Nunca se deja la discrepancia.
7. **Spec y plan no tienen PR propio.** Se aprueban antes de implementar y viajan en el PR de la primera rebanada, junto con el código. Si la spec o el plan cambian mientras se implementa, se actualizan en ese mismo PR.
8. **La spec y el plan se aprueban antes de implementar.** La persona que decide los marca `Aprobada` en la spec, con quién y cuándo. No se aprueban dentro del PR de código: no vale implementar con la spec en `Borrador`. El revisor del PR lee la spec y el plan primero y el código después. Un error de diseño cuesta mucho más que uno de código, por eso la aprobación va antes.
9. **Spec y plan empiezan con un TL;DR** de máximo 10 líneas: decisiones tomadas, supuestos, riesgos y preguntas abiertas.
10. En UI aplicá la [cobertura de Figma](#cobertura-de-figma).
11. **Nada de datos sensibles en specs ni prompts:** credenciales, datos reales de clientes o pólizas. Usar datos de ejemplo.

Para cada decisión técnica relevante, presentá la opción recomendada y su justificación. Resumí las alternativas consideradas, qué se gana y qué se sacrifica con cada una y por qué se descartan. Resolvé directamente los detalles triviales de nombres, estilo y organización interna.

### Cobertura de Figma

Consultá el [diseño de Figma](https://www.figma.com/design/dqM3vmFc3i8F3FyKIqiXvD/) antes de especificar, planificar o implementar UI, incluso si el cambio no requiere spec o plan.

- Enlazá el diseño desde la spec. En el plan, mapeá cada tarea de frontend a los IDs de alta fidelidad y wireframes en escritorio y móvil. Listá los estados sin frame.
- Antes de ejecutar el plan y de cada rebanada de frontend, contrastá pantallas, textos, variantes y estados (vacío, cargando, error y enviando) en ambas vistas. Implementá la alta fidelidad vigente. Descartá frames obsoletos.
- Si falta cobertura, completá el diseño en Figma y obtené aprobación, o pedí una excepción explícita del usuario. No implementes por tu cuenta el estado afectado.

### Qué NO se le delega a la IA sin revisión

- Decisiones de arquitectura, modelo de datos o seguridad.
- Reglas de negocio de seguros (comisiones, descuentos, coberturas, SSN): se validan contra el CU o con quien conoce el dominio.
- Cualquier cosa marcada como *Supuesto*.

## ¿Cuándo hace falta una spec?

| Situación | Spec | Plan |
|---|---|---|
| Toca arquitectura, modelo de datos, APIs o integraciones | **Obligatoria** | **Obligatorio** |
| Pantalla o flujo nuevo con varias piezas (formularios, estados, navegación) | **Obligatoria** | Recomendado |
| Cambio acotado en una pantalla existente | Opcional | No hace falta |
| Trivial según el usuario (texto, un campo más, ajuste visual) | No | No |

Ante la duda, preguntarse: *¿alguien necesitaría revisar el diseño antes de codear?* Si la respuesta es sí, hay spec.

### ¿Una spec por US o por épica?

- **Por defecto: una spec por US.**
- Si **varias US comparten decisiones técnicas** (mismo modelo de datos, mismo servicio, mismo endpoint), una spec a nivel épica/feature y las US la referencian.
- Evita specs repetidas o contradictorias.

## Tipos de spec

El template tiene un núcleo común y **módulos opcionales** según el tema. Se borran los que no aplican.

| Tipo | Ejemplo | Módulos que importan |
|---|---|---|
| **Pantalla / UI** | Ficha de cliente, listado de siniestros | Pantallas y estados, componentes, navegación, validaciones de formulario |
| **Datos / backend** | Modelo de pólizas, endpoints de cartera | Modelo de datos, contratos, migraciones, permisos |
| **Integración** | Extracción de archivos de compañías, envío por WhatsApp | Contratos externos, errores y reintentos, datos de prueba |
| **Spike / investigación** | Definir la base de datos | En vez de diseño: preguntas, opciones, criterio de decisión, recomendación |

Un spike **no** lleva plan de implementación: su salida es una decisión (que después se vuelve spec).

## Dónde vive todo

Cada trabajo con spec tiene su carpeta en el repo. Spec y plan juntos:

```
docs/specs/
  ERP-5-iniciar-sesion/
    spec.md
    plan.md
  EPICA-multicotizador/        ← specs de épica
    spec.md
```

- Nombre de carpeta: `ERP-<n>-<slug-corto>` (clave de Jira + descripción en minúscula con guiones).
- **No** se escribe la spec en Jira. En Jira queda solo el **link al archivo** en la subtarea `[Diseño] Spec`.
- La spec se revisa por **Pull Request**; el historial de git es el historial de decisiones.

## Formato y convenciones

- **Formato:** Markdown (`.md`), tanto la spec como el plan.
- **Idioma:** español, igual que los CU y la guía de Jira. Los nombres de código (archivos, funciones, endpoints, campos) siguen la convención del código existente.
- **Estructura:** se parte siempre del template. Los módulos opcionales que no aplican se **borran**, pero las secciones que quedan **no se renombran ni se reordenan**, para que cualquiera (y la IA) encuentre cada cosa en el mismo lugar.
- **Encabezado:** tabla con US, CU origen, tipo, estado, autor, revisor y fecha.
- **IDs:** abreviaturas en español, en mayúscula, con guion y número correlativo dentro de cada archivo. Se usan para referenciar desde el plan, los PR y los comentarios.

| ID | Significa | Ejemplo | Dónde |
|---|---|---|---|
| `CA-n` | Criterio de aceptación | `CA-3` | spec, plan (trazabilidad) |
| `RN-n` | Regla de negocio | `RN-2` | spec |
| `SUP-n` | Supuesto sin confirmar | `SUP-1` | spec |
| `PA-n` | Pregunta abierta | `PA-1` | spec |
| `T-n` | Tarea del plan | `T-4` | plan |

Los IDs no se reutilizan: si se elimina `CA-2`, el siguiente criterio nuevo es `CA-5`, no `CA-2`. Los códigos `CU-XX` y `ERP-n` son los que ya existen en el repo y en Jira.

## Estados

Va en el encabezado de cada archivo.

| Artefacto | Estados |
|---|---|
| Spec | `Borrador` → `En revisión` → `Aprobada` → (`Reemplazada`) |
| Plan | `Borrador` → `En revisión` → `Aprobado` → `En ejecución` → `Completado` |

Solo una spec `Aprobada` habilita la implementación. Si más adelante cambia el diseño, se edita la spec y se anota el cambio en su historial.

## El proceso paso a paso

### 1. Preparar el contexto (humano)
- La US existe en Jira con criterios de aceptación y el CU está en `docs/casos-de-uso/`.
- Decidir si requiere spec y plan (tabla de arriba) y si es por US o por épica.
- Identificar qué código existente es relevante (pantallas en `src/app`, componentes en `src/components`, mocks en `src/lib`).

### 2. Generar el borrador de spec (IA)
Pedirle a la IA que redacte `spec.md` desde el template, pasándole como mínimo: la US, el CU y los archivos de código relacionados.

Ejemplo de pedido:
> Redactá la spec de ERP-XX usando `docs/templates/template-spec.md`. Contexto: el CU `<ruta>`, y el código en `<rutas>`. Borrá los módulos que no apliquen. No inventes reglas de negocio: lo que no esté en el CU va en *Supuestos* o *Preguntas abiertas*.

### 3. Revisar la spec (humano)
Usar el [checklist de revisión](#checklist-de-revisión-de-una-spec). Resolver las *Preguntas abiertas* y confirmar o corregir los *Supuestos*. Se itera con la IA hasta que no queden pendientes.

### 4. Aprobar la spec (humano)
- No se abre un PR documental. La spec queda en la rama de la primera rebanada.
- La persona que decide la revisa y la aprueba; el estado pasa a `Aprobada`, con quién y cuándo.
- Se entrega en el PR de la primera rebanada. En Jira, `[Diseño] Spec` y `[Diseño] Revisión de diseño y spec` pasan a Finalizado cuando la spec está aprobada.

### 5. Generar el plan (IA)
Con el diseño resuelto, preparar `plan.md` desde el template. El plan debe descomponer el trabajo en tareas chicas, con archivos concretos y cómo se verifica cada una, y agruparlas en **rebanadas verticales**: un objetivo funcional verificable por PR, que atraviesa las capas necesarias y es integrable por sí mismo, con su orden y dependencias. Separá objetivos independientes o despliegues incompatibles. Mantené juntos el comportamiento, sus tests y contratos. El tamaño orienta la lectura y no obliga a dividir.

El plan no tiene PR propio: va en el PR de la primera rebanada, igual que la spec. Si la spec toca arquitectura, datos o integraciones, se aprueba la spec antes de generar el plan, porque el plan depende de decisiones que todavía pueden cambiar.

#### Cómo cortar rebanadas

Cortá por lo que el usuario puede hacer o comprobar, no por capa. Cada rebanada incluye los datos, permisos, lógica, pantalla y tests que ese resultado necesita, y nada más. La primera resuelve el recorrido más chico que sirve de punta a punta. Las siguientes lo amplían.

Ejemplo ilustrativo con «armar la propuesta y generar el PDF»:

| Corte | Rebanadas | Por qué |
|---|---|---|
| **Vertical (bien)** | 1. El PAS genera el PDF de una cotización de ramo masivo y la propuesta queda guardada. 2. El PAS carga el precio y genera la propuesta de un ramo no masivo. | Cada PR se prueba recorriendo la pantalla. La 1 ya incluye tabla, permisos, PDF, pantalla y el caso de error. |
| **Horizontal (mal)** | 1. Tablas y permisos. 2. Modelo. 3. Documento PDF. 4. Guardado. 5. Pantalla. | El PAS no puede usar nada hasta la 5, y los errores de integración aparecen al final. |

El orden datos → lógica → UI vale para las tareas **dentro** de una rebanada, no para separar rebanadas.

Una rebanada solo técnica se acepta como excepción, por ejemplo una migración que debe desplegarse antes que el código que la usa o una pieza que comparten varias rebanadas. El plan indica por qué no puede ir con el comportamiento que la necesita, qué rebanada la usa y cómo se verifica sola. El tamaño del diff no es motivo suficiente.

### 6. Revisar y aprobar el plan (humano)
Ver el [checklist del plan](#checklist-de-revisión-de-un-plan). Es una revisión más rápida que la de la spec: lo que importa es el orden, el tamaño de las tareas y que cada una sea verificable.

### 7. Implementar (IA, con supervisión)
- La IA completa las tareas de la rebanada aprobada sin pedir aprobación por tarea. Marca el avance en el plan. Consulta por cambios de alcance, decisiones relevantes sin resolver o acciones irreversibles.
- Cada tarea (o grupo chico de tareas) termina en un commit; el PR completo se revisa contra la spec.
- **Una rama y un worktree por rebanada**, desde `origin/main`, con el nombre `erp-<n>-<slug>`.
- Cada PR hace solo lo que pide su rebanada: sin cambios en archivos no relacionados ni refactores no pedidos. Para hallazgos ajenos aplicá la [política de Jira](politica-jira.md#qué-hace-el-agente-y-qué-no).
- Antes de abrir el PR: chequeos de [`politica-de-merges.md`](politica-de-merges.md) y repaso de los criterios de aceptación de la rebanada. Aplicá la política de cambios de tests, incluida su regla de transición.
- Si se aprueba una desviación de la spec, se actualiza la spec en el mismo PR y se avisa; si se desvía del plan, se anota en su bitácora (ver [Mantenerla viva](#mantenerla-viva)).
- El PR enlaza el ticket, la spec y el plan, y explica qué se verificó (lo guía la plantilla de PR).
- Tras el merge, se avisa para eliminar el worktree y la rama de la rebanada; se borran solo con confirmación.
- Ante una inconsistencia relevante en la spec o una decisión de negocio pendiente, frená el comportamiento afectado y consultá antes de implementarlo. Retomalo cuando la decisión esté resuelta y reflejada en la spec.

### 8. Validar (humano + tests)
Se recorren los criterios de aceptación de la spec uno por uno. Cada criterio queda marcado como cumplido o con una nota de por qué no.

## Checklist de revisión de una spec

- [ ] ¿Referencia la US y el CU correctos, sin copiarlos?
- [ ] ¿El objetivo se entiende en dos líneas?
- [ ] ¿Está claro qué entra y qué **no** entra (fuera de alcance)?
- [ ] ¿Las reglas de negocio coinciden con el CU?
- [ ] ¿Cada criterio de aceptación es **verificable** (se puede decir "pasa" o "no pasa")?
- [ ] ¿Están los casos borde y errores (vacío, inválido, permisos, falla externa)?
- [ ] ¿Las decisiones tomadas tienen su justificación y las descartadas su motivo?
- [ ] ¿Todo lo que la IA no sabía figura como supuesto o pregunta, y no quedó ninguno sin resolver?
- [ ] ¿Es consistente con el código existente y con otras specs?
- [ ] ¿Se puede implementar sin tener que adivinar nada?

## Checklist de revisión de un plan

- [ ] ¿Cada rebanada tiene un solo objetivo integrable y verificable?
- [ ] ¿Qué puede hacer o comprobar el usuario al terminar cada rebanada? Si la respuesta es «nada», ¿el plan justifica la [excepción técnica](#cómo-cortar-rebanadas)?
- [ ] ¿Cada tarea dice **qué archivos** toca y **cómo se verifica**?
- [ ] ¿El orden entre rebanadas y el de las tareas dentro de cada una respetan las dependencias?
- [ ] ¿Cubre todos los criterios de aceptación de la spec? (hay una tabla de trazabilidad)
- [ ] ¿No agrega nada que la spec no pida?
- [ ] ¿Los riesgos y cosas que podrían romperse están identificados?

## Mantenerla viva

Si durante la implementación cambia algo del diseño, **se actualiza la spec en el mismo PR** que cambia el código y se anota en el historial de cambios. Si no, deja de ser fuente de verdad y pierde su valor. El plan, en cambio, es descartable: una vez `Completado` sirve de registro, pero no se mantiene.

## Relación con Jira

| Subtarea Jira | Qué la cierra |
|---|---|
| `[Diseño] Spec` | `spec.md` con estado `Aprobada`, entregada en el PR de la primera rebanada |
| `[Diseño] Revisión de diseño y spec` | Aprobación registrada en la spec (quién y cuándo), antes de implementar |
| `[Dev] ...` (cuando se creen) | Tareas del `plan.md` completadas |
| `[QA] ...` (cuando se creen) | Criterios de aceptación validados |

La subtarea `[Dev]` queda **bloqueada por** `[Diseño] Spec` hasta que la spec esté aprobada.

## Resumen en una línea

**US/CU → spec (IA propone, humano aprueba, merge) → plan (IA propone, humano aprueba) → código (IA ejecuta, humano revisa PR) → validación contra criterios → spec actualizada si algo cambió.**
